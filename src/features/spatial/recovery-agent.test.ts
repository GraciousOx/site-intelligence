// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { MockBackend } from '../../services/mock/mock-backend';
import { consultModel } from './local-planner';
import { reviewPlan } from './recovery-agent';

async function fixture() {
  const service = new MockBackend();
  await service.whenReady();
  const pending = (await service.listApprovals({ status: 'pending' }, { plants: [], products: [] })).data[0]!;
  const set = (await service.getScenarioSet(pending.exceptionId)).data;
  const saved = set.scenarios.find(s => s.id === set.recommendedId)!.levers;
  const request = { input: set.replayCase!, goal: 'cost', depth: 'full', saved,
    signal: new AbortController().signal } as const;
  return { service, request };
}

describe('Recovery agent', () => {
  it('checks the grid and replays the winner without recording approvals or audit events', async () => {
    const { request, service } = await fixture();
    const before = (await service.listAuditEvents({})).data;
    const report = await reviewPlan(request);
    expect(report).toMatchObject({ checked: 130, feasible: 12, exhaustive: true, source: 'unavailable',
      saved: { addedCostEur: 21300, lineIdleDays: 10 },
      best: { levers: { airSets: 350, transferSets: 900 }, addedCostEur: 13550, lineIdleDays: 10.83,
        ordersOnTime: 2, unitsLate: 0, sideEffects: [{ valueDeferredEur: 108000, daysDeferred: 10 }] } });
    expect((await service.listAuditEvents({})).data).toEqual(before);
    const transfers = await reviewPlan({ ...request, goal: 'transfers' });
    expect(transfers.best?.levers).toEqual({ airSets: 550, transferSets: 700 });
    expect((await reviewPlan({ ...request, goal: 'idle' })).best?.levers).toEqual(request.saved);
  });

  it('improves a later quick check by replaying a lesson, but rejects it after constraints change', async () => {
    const { request } = await fixture();
    const quick = { ...request, depth: 'quick' as const };
    const first = await reviewPlan(quick);
    const lesson = { goal: quick.goal, levers: first.best!.levers };
    const second = await reviewPlan({ ...quick, lesson });
    expect(second.recall).toBe('replayed');
    expect(second.exhaustive).toBe(false);
    expect(second.improvedLesson).toBe(true);
    expect(second.best!.addedCostEur).toBeLessThan(first.best!.addedCostEur);
    const input = { ...request.input, orders: request.input.orders.map(o => ({ ...o, quantity: 720 })) };
    const changed = await reviewPlan({ ...quick, lesson, input });
    expect(changed.recall).toBe('outdated');
    expect(changed.improvedLesson).toBe(false);
    expect(changed.best?.unitsLate).toBe(0);
  });

  it('repairs rejected proposals, passes numerical evidence only, and disposes the session', async () => {
    const { request } = await fixture();
    const prompt = vi.fn().mockResolvedValueOnce('oops')
      .mockResolvedValueOnce('{"airSets":650,"transferSets":900}')
      .mockResolvedValueOnce('{"airSets":350,"transferSets":900}');
    const destroy = vi.fn();
    const model = { availability: async () => 'available', create: async () => ({ prompt, destroy }) };
    const report = await reviewPlan(request, run => consultModel(run, model));
    expect(report).toMatchObject({ source: 'used', proposals: 3, rejected: 2, best: { addedCostEur: 13550 } });
    expect(prompt.mock.calls[1]![0]).toContain('Rejected');
    expect(JSON.stringify(prompt.mock.calls)).not.toContain(request.input.delayedPurchaseOrderId);
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('never triggers a download and recovers when the local model fails', async () => {
    const { request } = await fixture();
    const create = vi.fn().mockRejectedValue(new Error('not ready'));
    const runWith = (availability: string) => reviewPlan(request,
      run => consultModel(run, { availability: async () => availability, create }));
    expect((await runWith('downloadable')).source).toBe('unavailable');
    expect(create).not.toHaveBeenCalled();
    expect(await runWith('available')).toMatchObject({ source: 'interrupted', best: { addedCostEur: 13550 } });
  });

  it('aborts a stalled model on timeout and honors cancellation without an execution path', async () => {
    const { request } = await fixture();
    const controller = new AbortController();
    const model = { availability: () => new Promise<string>(() => {}), create: vi.fn() };
    vi.useFakeTimers();
    try {
      const result = reviewPlan(request, run => consultModel(run, model));
      await vi.advanceTimersByTimeAsync(8100);
      expect(await result).toMatchObject({ source: 'interrupted', exhaustive: true });
      const cancelled = reviewPlan({ ...request, signal: controller.signal }, run => consultModel(run, model));
      controller.abort();
      await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('escalates when the quick check fails and refuses unsafe search sizes', async () => {
    const { request } = await fixture();
    const impossible = { ...request.input, orders: request.input.orders.map(o => ({ ...o, quantity: 9999 })) };
    const result = await reviewPlan({ ...request, input: impossible, depth: 'quick' });
    expect(result).toMatchObject({ feasible: 0, best: undefined, exhaustive: true });
    for (const step of [0, Number.NaN, 1]) {
      const input = { ...request.input, airSets: { max: 99999, step } };
      await expect(reviewPlan({ ...request, input })).rejects.toThrow('limits');
    }
  });
});

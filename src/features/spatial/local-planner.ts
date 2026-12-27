import type { Levers, SolverCase, SolverResult } from '../../types';

// The model has one tool: propose quantities to the simulator. No record text,
// credentials, service instance, approval or write-back capabilities cross here.
interface Session {
  prompt(text: string, options: { signal: AbortSignal; responseConstraint: object }): Promise<string>;
  destroy(): void;
}
interface Model {
  availability(): Promise<string>;
  create(options: { signal: AbortSignal }): Promise<Session>;
}

const quantities = {
  type: 'object', additionalProperties: false, required: ['airSets', 'transferSets'],
  properties: { airSets: { type: 'integer' }, transferSets: { type: 'integer' } },
};

export type Goal = 'cost' | 'transfers' | 'idle';
export const goals: Record<Goal, string> = {
  cost: 'Lowest direct cost',
  transfers: 'Fewest deferred kits',
  idle: 'Least idle time',
};

function measures(plan: SolverResult) {
  return {
    airSets: plan.levers.airSets, transferSets: plan.levers.transferSets,
    cost: plan.addedCostEur, idleDays: plan.lineIdleDays, unitsLate: plan.unitsLate,
    deferredKits: plan.sideEffects.reduce((sum, item) => sum + item.kitsDelayed, 0),
  };
}

export type Proposal = (value: unknown) => SolverResult | undefined;
export interface ModelRun {
  input: SolverCase;
  goal: Goal;
  saved: SolverResult;
  recalled: SolverResult | undefined;
  rounds: number;
  evaluate: Proposal;
  signal: AbortSignal;
}
export type ModelStatus = 'unavailable' | 'used' | 'interrupted';

// Fail over even when the browser implementation ignores AbortSignal.
export async function consultModel(run: ModelRun,
  model = (globalThis as { LanguageModel?: Model }).LanguageModel,
): Promise<ModelStatus> {
  if (!model) return 'unavailable';
  const { input, goal, saved, recalled, rounds, evaluate, signal } = run;
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, 8000);
  const local = controller.signal;
  const interrupted = new Promise<'interrupted'>(resolve => {
    local.addEventListener('abort', () => resolve('interrupted'), { once: true });
  });
  let session: Session | undefined;
  async function propose(): Promise<ModelStatus> {
    if (await model!.availability() !== 'available' || local.aborted) return 'unavailable';
    const created = await model!.create({ signal: local });
    if (local.aborted) { created.destroy(); return 'interrupted'; }
    session = created;
    const context = {
      priority: goals[goal], air: input.airSets, transfer: input.transferSets,
      airCost: input.airFreightCostPerSetEur, transferCost: input.transferCostPerSetEur,
      openingInventory: input.openingStock + input.finishedGoods, capacityPerDay: input.ratePerDay,
      demand: input.orders.reduce((sum, order) => sum + order.quantity, 0),
      saved: measures(saved), priorExample: recalled && measures(recalled),
    };
    let message = 'Propose airSets and transferSets to simulate. Keep every order on time, then optimize the priority. ' +
      'Break ties by lower cost. Each transferred set defers one kit. Respect nonnegative step multiples and maxima. ' +
      JSON.stringify(context);
    for (let i = 0; i < rounds; i++) {
      const raw = await created.prompt(message, { signal: local, responseConstraint: quantities });
      if (local.aborted) return 'interrupted';
      let candidate: unknown;
      try { candidate = JSON.parse(raw); } catch { candidate = null; }
      const result = evaluate(candidate);
      message = result
        ? 'Simulator returned ' + JSON.stringify(measures(result)) +
          '. Correct any shortage or try a different combination to improve the priority.'
        : 'Rejected. Retry with only integer airSets and transferSets within the stated bounds and steps.';
    }
    return 'used';
  }
  try {
    if (signal.aborted) return 'interrupted';
    return await Promise.race([propose(), interrupted]);
  } catch {
    return 'interrupted';
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    try { session?.destroy(); } catch { /* Some browsers destroy the session on abort. */ }
    stop();
  }
}

export function readLevers(value: unknown): Levers | undefined {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2) return;
  const { airSets, transferSets } = value as Partial<Levers>;
  if (typeof airSets === 'number' && Number.isSafeInteger(airSets) &&
      typeof transferSets === 'number' && Number.isSafeInteger(transferSets)) {
    return { airSets, transferSets };
  }
}

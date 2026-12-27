import { solveSupplyDelay } from '../../domain/solver/solve-supply-delay';
import type { Levers, SolverCase, SolverResult } from '../../types';
import { readLevers } from './local-planner';
import type { Goal, ModelRun, ModelStatus } from './local-planner';

export type Lesson = { goal: Goal; levers: Levers };
export type Review = {
  saved: SolverResult;
  best: SolverResult | undefined;
  checked: number;
  feasible: number;
  exhaustive: boolean;
  source: ModelStatus;
  improvedLesson: boolean;
  proposals: number;
  rejected: number;
  recall: 'none' | 'replayed' | 'outdated';
};

type Request = {
  input: SolverCase;
  saved: Levers;
  lesson?: Lesson | undefined;
  goal: Goal;
  depth: 'quick' | 'full';
  signal: AbortSignal;
};

function validLimit({ max, step }: SolverCase['airSets']) {
  return Number.isSafeInteger(max) && max >= 0 && Number.isSafeInteger(step) && step > 0;
}

export function searchSize(input: SolverCase) {
  const { airSets: air, transferSets: transfer } = input;
  if (!validLimit(air) || !validLimit(transfer)) return 0;
  return (1 + Math.floor(air.max / air.step)) * (1 + Math.floor(transfer.max / transfer.step));
}

// Refuse an unexpectedly large synchronous sweep rather than freezing the twin.
export const MAX_COMBINATIONS = 2000;

export function* combinations(input: SolverCase): Generator<Levers> {
  const size = searchSize(input);
  if (!size || size > MAX_COMBINATIONS) return;
  for (let a = 0; a <= input.airSets.max; a += input.airSets.step) {
    for (let t = 0; t <= input.transferSets.max; t += input.transferSets.step) {
      yield { airSets: a, transferSets: t };
    }
  }
}

function eligible(result: SolverResult, input: SolverCase) {
  return result.constraintCheck === 'pass' && result.unitsLate === 0 &&
    result.ordersOnTime === input.orders.length && result.ordersTotal === input.orders.length &&
    input.orders.length > 0 && result.orders.length === input.orders.length &&
    result.orders.every((order, i) => order.orderId === input.orders[i]?.orderId && order.unitsLate === 0) &&
    result.revenueDelayedEur === 0 && Number.isFinite(result.addedCostEur) && Number.isFinite(result.lineIdleDays);
}

function compare(a: SolverResult, b: SolverResult, goal: Goal) {
  const transfers = a.levers.transferSets - b.levers.transferSets;
  const idle = a.lineIdleDays - b.lineIdleDays;
  const primary = goal === 'transfers' ? transfers : goal === 'idle' ? idle : 0;
  return primary || a.addedCostEur - b.addedCostEur || transfers || idle ||
    a.levers.airSets - b.levers.airSets;
}

// Proposals, including remembered ones, are untrusted. The same solver scores
// every proposal and an independent replay must agree before showing a result.
export async function reviewPlan(request: Request,
  consult: (run: ModelRun) => Promise<ModelStatus> = async () => 'unavailable' as const,
): Promise<Review> {
  const { input, goal, signal, lesson, depth } = request;
  const size = searchSize(input);
  signal.throwIfAborted();
  if (!size || size > MAX_COMBINATIONS) throw new Error('Cannot safely search this case. Check the lever limits.');
  const measured = new Map<string, SolverResult>();
  let best: SolverResult | undefined;
  let feasible = 0;
  function evaluate(value: unknown) {
    signal.throwIfAborted();
    const pair = readLevers(value);
    if (!pair) return;
    const key = pair.airSets + '/' + pair.transferSets;
    const existing = measured.get(key);
    if (existing) return existing;
    const result = solveSupplyDelay(input, pair);
    if (result.constraintCheck !== 'pass') return;
    measured.set(key, result);
    if (eligible(result, input)) {
      feasible++;
      if (!best || compare(result, best, goal) < 0) best = result;
    }
    return result;
  }

  const saved = evaluate(request.saved);
  if (!saved) throw new Error('The saved plan no longer passes the case constraints. Refresh the case.');
  const recalled = lesson ? evaluate(lesson.levers) : undefined;
  const recall = !lesson ? 'none' : recalled && eligible(recalled, input) ? 'replayed' : 'outdated';
  let proposals = 0, rejected = 0;
  const source = await consult({
    input, goal, saved, recalled: recall === 'replayed' ? recalled : undefined,
    rounds: depth === 'full' ? 3 : 1, signal,
    evaluate(value) {
      proposals++;
      const result = evaluate(value);
      if (!result || !eligible(result, input)) rejected++;
      return result;
    },
  });
  signal.throwIfAborted();

  // A fast pass starts at the best known feasible point and trims the more
  // expensive lever first. A missed date escalates to the exhaustive fallback
  // if no feasible plan was available, even on browsers without a local model.
  if (depth === 'quick' && best) {
    const trimAirFirst = goal !== 'transfers' && input.airFreightCostPerSetEur >= input.transferCostPerSetEur;
    const order = trimAirFirst ? ['airSets', 'transferSets'] as const : ['transferSets', 'airSets'] as const;
    for (const lever of order) {
      for (let i = 0; i < 2; i++) {
        const current: SolverResult = best;
        const next = current.levers[lever] - input[lever].step;
        if (next < 0) break;
        evaluate({ ...current.levers, [lever]: next });
        if (best === current) break;
      }
    }
  }
  if (depth === 'full' || !best) {
    for (const candidate of combinations(input)) evaluate(candidate);
  }
  if (best) {
    const replay = solveSupplyDelay(input, best.levers);
    if (!eligible(replay, input) || JSON.stringify(best) !== JSON.stringify(replay)) {
      throw new Error('The selected forecast could not be reproduced. Refresh the case.');
    }
    best = replay;
  }
  const improvedLesson = !!best && !!recalled && lesson?.goal === goal &&
    recall === 'replayed' && compare(best, recalled, goal) < 0;
  return { saved, best, improvedLesson, checked: measured.size, feasible, exhaustive: measured.size === size,
    source, proposals, rejected, recall };
}

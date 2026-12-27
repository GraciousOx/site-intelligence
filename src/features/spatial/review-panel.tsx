import { useEffect, useRef, useState } from 'react';
import { Sparkle } from '@phosphor-icons/react';
import type { Levers, SolverCase } from '../../types';
import { money, num } from './format';
import { goals, readLevers } from './local-planner';
import type { Goal } from './local-planner';
import { reviewPlan } from './recovery-agent';
import type { Lesson, Review } from './recovery-agent';

interface Props {
  input: SolverCase;
  saved: Levers;
  memoryKey: string;
  missing: readonly string[];
  adjust: (levers: Levers) => void;
}

export function lessonKey(persona: string, plant: string, material: string) {
  return 'si.recovery.v1.' + JSON.stringify([persona, plant, material]);
}

function loadLesson(key: string): Lesson | undefined {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    const levers = readLevers(value?.levers);
    if (levers && (value.goal === 'idle' || value.goal === 'transfers' || value.goal === 'cost')) {
      return { goal: value.goal, levers };
    }
  } catch { /* Storage is optional. Never block the simulator. */ }
}

function Outcome({ review, adjust, missing }: Pick<Props, 'adjust' | 'missing'> & { review: Review }) {
  const { best, saved, feasible, checked, exhaustive, source, proposals, rejected, recall } = review;
  const delta = best ? saved.addedCostEur - best.addedCostEur : 0;
  const same = best && best.levers.airSets === saved.levers.airSets &&
    best.levers.transferSets === saved.levers.transferSets;
  return <>
    <div role="status">
      <b className={feasible ? 'healthy' : 'caution'}>{num(feasible)} of {num(checked)} combinations meet every date</b>
      <p>{exhaustive ? 'All combinations checked.' : 'Sample only. Run a full check to verify the best option.'}</p>
    </div>
    {best ? <>
      <h3>{same ? 'Keep the saved plan' : delta === 0 ? 'Same direct cost' :
        money(Math.abs(delta)) + (delta > 0 ? ' lower direct cost' : ' higher direct cost')}</h3>
      <dl className="si-ledger">
        <dt>Saved → forecast</dt><dd>{money(saved.addedCostEur)} → {money(best.addedCostEur)}</dd>
        <dt>Sets by air</dt><dd>{num(saved.levers.airSets)} → {num(best.levers.airSets)}</dd>
        <dt>Sets transferred</dt><dd>{num(saved.levers.transferSets)} → {num(best.levers.transferSets)}</dd>
        <dt>Idle days</dt><dd className={best.lineIdleDays > saved.lineIdleDays ? 'caution' : ''}>
          {num(saved.lineIdleDays)} → {num(best.lineIdleDays)}</dd>
        <dt>Orders on time</dt><dd>{best.ordersOnTime} / {best.ordersTotal}</dd>
      </dl>
      {best.sideEffects.map(s => <p key={s.productId} className="caution">
        {num(s.kitsDelayed)} kits worth {money(s.valueDeferredEur)} deferred by {s.daysDeferred} working days.
      </p>)}
      <small>Direct cost excludes idle time and the impact of kit delays. The simulation assumes recovered sets are available on day one.</small>
      {missing.map(field => <p className="caution" key={field}>Unconfirmed · {field}</p>)}
      <button className="ghost" onClick={() => adjust(best.levers)}>Preview on twin</button>
    </> : <p className="caution">No plan meets every date. Check available capacity and supply before escalating to the planner.</p>}
    <details>
      <summary>How the agent checked the plan</summary>
      <p>{recall === 'replayed' ? 'Rechecked a remembered plan with current inputs.' :
        recall === 'outdated' ? 'Discarded an outdated plan that failed the current checks.' : 'Started from the saved recommendation.'}</p>
      <p>{source === 'unavailable' ? 'No ready local model. Used the simulator alone.' :
        source === 'interrupted' ? 'Local model interrupted. Continued with the simulator.' : 'Used the on-device model and simulator.'}
        {proposals > 0 && ' Checked ' + proposals + ' model proposals and rejected ' + rejected + '.'}</p>
      <p>Excluded missed dates and invalid quantities. Ranked by your priority, then direct cost.
        {best && ' Replayed the result to verify it.'}</p>
    </details>
  </>;
}

// Remount when scope or input changes so a stale run cannot populate another review.
export function ReviewPanel(props: Props) {
  const { memoryKey, input, saved } = props;
  return <Agent key={JSON.stringify([memoryKey, input, saved])} {...props}/>;
}

function Agent({ input, saved, adjust, memoryKey, missing }: Props) {
  const [lesson, setLesson] = useState(() => loadLesson(memoryKey));
  const [goal, setGoal] = useState<Goal>(lesson?.goal ?? 'cost');
  const [review, setReview] = useState<Review>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function remember(value: Lesson | undefined) {
    try {
      if (value) window.localStorage.setItem(memoryKey, JSON.stringify(value));
      else window.localStorage.removeItem(memoryKey);
      setLesson(value);
      setMessage(value ? 'Updated this browser’s starting plan for future checks.' : 'Forgot this preference.');
    } catch {
      setMessage('Browser storage is unavailable. Your saved preference has not changed.');
    }
  }

  async function run(depth: 'quick' | 'full') {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setReview(undefined);
    setMessage('');
    try {
      const result = await reviewPlan({ input, saved, lesson, goal, depth, signal: controller.signal });
      if (controller.signal.aborted) return;
      setReview(result);
      // Only improve a previously opted-in strategy. Do not overwrite a
      // planner's revised/removed preference from another tab.
      if (result.best && result.improvedLesson && JSON.stringify(loadLesson(memoryKey)) === JSON.stringify(lesson)) {
        remember({ goal, levers: result.best.levers });
      }
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Unable to verify this forecast.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  return <section className="si-box stack" aria-label="Recovery agent">
    <div className="row between"><b className="row ai"><Sparkle size={17} weight="duotone"/>Recovery agent</b>
      <small>Preview only</small></div>
    <p>Challenge the saved recommendation while keeping every order on time.</p>
    <div className="row wrap" role="group" aria-label="Recovery priority">
      {(Object.keys(goals) as Goal[]).map(key => <button key={key} className={goal === key ? 'chip intent' : 'chip'}
        aria-pressed={goal === key} disabled={busy} onClick={() => { setGoal(key); setReview(undefined); setMessage(''); }}>
        {goals[key]}</button>)}
    </div>
    {busy ? <div className="row between"><span role="status">Checking alternatives…</span>
      <button className="chip" onClick={() => { active.current?.abort(); active.current = null; setBusy(false); }}>Cancel</button>
    </div> : <div className="row wrap">
      <button className="ghost intent" onClick={() => void run('full')}>Run full check</button>
      <button className="chip" onClick={() => void run('quick')}>Quick check</button>
    </div>}
    {review && <Outcome review={review} adjust={adjust} missing={missing}/>}
    {review?.best && <div>
      <button className="chip" onClick={() => remember({ goal, levers: review.best!.levers })}>Remember this plan</button>
      <p><small>Save this priority and quantities in this browser for this planner, plant and material. Future checks keep verified improvements automatically.</small></p>
    </div>}
    {lesson && <div className="row between wrap"><small>Remembered · {goals[lesson.goal]} · {num(lesson.levers.airSets)} by air, {num(lesson.levers.transferSets)} transferred</small>
      <button className="chip" disabled={busy} onClick={() => { remember(undefined); setReview(undefined); setGoal('cost'); }}>Forget plan</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}

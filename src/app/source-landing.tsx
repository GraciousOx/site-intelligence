import {
  CalendarDots, Database, Factory, GlobeHemisphereWest, Moon, Pause, Play, ShieldCheck, Sun, Truck,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { FreshnessPill } from '../components/freshness-pill';
import { useService } from '../services/service-provider';
import { useTheme } from '../theme/theme-provider';
import { SOURCE_IDS } from '../types/primitives';
import type { SourceId } from '../types/primitives';
import { SOURCE_LABELS } from '../types/sources';
import { entryRouteFor } from './nav-items';
import { useActiveRole } from './providers';

import './source-landing.css';

const SYSTEMS = {
  erp: { x: 25, y: 16, Icon: Database, context: 'Purchase orders, inventory and supplier records' },
  mes: { x: 76, y: 24, Icon: Factory, context: 'Production orders, work centers and plant operations' },
  scheduling: { x: 39, y: 43, Icon: CalendarDots, context: 'Planned production and available capacity' },
  'plm-qms': { x: 78, y: 57, Icon: ShieldCheck, context: 'Product definitions, parts and quality records' },
  transport: { x: 23, y: 68, Icon: Truck, context: 'Shipments, transport lanes and deliveries' },
  'market-pack': { x: 58, y: 84, Icon: GlobeHemisphereWest, context: 'Simulated market intelligence about products and competitors' },
} satisfies Record<SourceId, { x: number; y: number; Icon: typeof Database; context: string }>;

const LINKS: readonly (readonly [SourceId, SourceId])[] = [
  ['erp', 'mes'], ['erp', 'scheduling'], ['erp', 'transport'],
  ['mes', 'scheduling'], ['mes', 'plm-qms'], ['scheduling', 'plm-qms'],
  ['scheduling', 'transport'], ['transport', 'plm-qms'],
  ['transport', 'market-pack'], ['plm-qms', 'market-pack'],
];

function SourceNetwork({ selected, onSelect }: {
  selected: SourceId;
  onSelect: (source: SourceId) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const elapsed = useRef(0);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    preference.addEventListener('change', onChange);
    return () => preference.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (paused || reduced || stage.current === null) return;
    const nodes = stage.current.querySelectorAll<HTMLButtonElement>('.source-landing-node');
    const edges = stage.current.querySelectorAll<SVGLineElement>('.source-landing-edge');
    let frame = 0;
    let previous: number | undefined;

    function animate(now: number) {
      elapsed.current += Math.min(now - (previous ?? now), 64);
      previous = now;
      const time = elapsed.current / 1000;
      const positions = new Map<SourceId, readonly [number, number]>();
      SOURCE_IDS.forEach((source, index) => {
        const { x, y } = SYSTEMS[source];
        const left = x + Math.sin(time * 0.58 + index * 1.73) * 2.3;
        const top = y + Math.sin(time * 0.75 + index * 2.12) * 2.8;
        positions.set(source, [left, top]);
        nodes[index]?.style.setProperty('--node-x', `${left}%`);
        nodes[index]?.style.setProperty('--node-y', `${top}%`);
      });
      LINKS.forEach(([from, to], index) => {
        const start = positions.get(from);
        const end = positions.get(to);
        const edge = edges[index];
        if (!edge || !start || !end) return;
        edge.setAttribute('x1', String(start[0]));
        edge.setAttribute('y1', String(start[1]));
        edge.setAttribute('x2', String(end[0]));
        edge.setAttribute('y2', String(end[1]));
      });
      frame = requestAnimationFrame(animate);
    }

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [paused, reduced]);

  return (
    <figure className="source-landing-network" aria-label="System ontology map">
      <div ref={stage} className="source-landing-stage">
        <svg className="source-landing-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {LINKS.map(([from, to]) => (
            <line
              key={`${from}-${to}`}
              className="source-landing-edge"
              data-highlight={from === selected || to === selected}
              data-market={from === 'market-pack' || to === 'market-pack'}
              x1={SYSTEMS[from].x} y1={SYSTEMS[from].y}
              x2={SYSTEMS[to].x} y2={SYSTEMS[to].y}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {SOURCE_IDS.map((source) => {
          const { x, y, Icon } = SYSTEMS[source];
          return (
            <button
              key={source}
              className="source-landing-node"
              style={{ left: `var(--node-x, ${x}%)`, top: `var(--node-y, ${y}%)` }}
              type="button"
              aria-pressed={source === selected}
              onClick={() => onSelect(source)}
            >
              <Icon aria-hidden size={18} />
              {SOURCE_LABELS[source]}
            </button>
          );
        })}
      </div>
      <figcaption className="source-landing-caption">
        <span>Illustrative system relationships</span>
        <button
          type="button"
          className="source-landing-control"
          onClick={() => setPaused(!paused)}
          disabled={reduced}
        >
          {paused || reduced ? <Play aria-hidden size={14} /> : <Pause aria-hidden size={14} />}
          {reduced ? 'Motion off' : paused ? 'Resume motion' : 'Pause motion'}
        </button>
      </figcaption>
    </figure>
  );
}

export function SourceLanding() {
  const service = useService();
  const activeRole = useActiveRole();
  const { theme, setTheme } = useTheme();
  const [selected, setSelected] = useState<SourceId>('erp');
  const catalogue = useQuery({
    queryKey: ['getSourceCatalogue'],
    queryFn: () => service.getSourceCatalogue(),
  });
  const health = catalogue.data?.data.health.find((source) => source.source === selected);

  return (
    <section className="source-landing" aria-labelledby="source-landing-title">
      <div className="source-landing-toolbar">
        <button
          type="button"
          className="source-landing-control"
          onClick={() => setTheme(theme === 'paper' ? 'command' : 'paper')}
        >
          {theme === 'paper' ? <Moon aria-hidden size={16} /> : <Sun aria-hidden size={16} />}
          {theme === 'paper' ? 'Dark mode' : 'Light mode'}
        </button>
      </div>
      <div className="source-landing-layout">
        <div className="source-landing-intro">
          <h1 id="source-landing-title">Your operations,<br /> connected.</h1>
          <p>See how six digital systems connect the records behind your site decisions.</p>
          <div className="source-landing-actions">
            <Link to={entryRouteFor(activeRole)}>Open workspace</Link>
            {entryRouteFor(activeRole) !== '/canvas' && <Link to="/canvas">Explore canvas</Link>}
          </div>
        </div>
        <div className="source-landing-visual">
          <SourceNetwork selected={selected} onSelect={setSelected} />
          <div className="source-landing-details" aria-live="polite">
            <div>
              <h2>{SOURCE_LABELS[selected]}</h2>
              <p>{SYSTEMS[selected].context}</p>
            </div>
            {health && <FreshnessPill health={health} />}
          </div>
        </div>
      </div>
    </section>
  );
}

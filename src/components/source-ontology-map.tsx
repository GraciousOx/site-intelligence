import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';

import { useService } from '../services/service-provider';
import type { SourceId } from '../types/primitives';
import type { SourceHealth } from '../types/sources';

import './source-ontology-map.css';

type SourcePresentation = {
  x: number;
  y: number;
  path: string;
  domain: string;
  entities: readonly string[];
  relationship: string;
  description: string;
};

// Positions and relationships describe the illustration, never measured data or live traffic.
const SOURCE_PRESENTATION: Record<SourceId, SourcePresentation> = {
  erp: {
    x: 150, y: 84, path: 'M150 84C270 64 274 190 420 220',
    domain: 'Commercial context', entities: ['Materials', 'Purchase orders', 'Suppliers'],
    relationship: 'Supplier → Purchase order → Material',
    description: 'Connect purchasing and inventory records to the materials your operations depend on.',
  },
  mes: {
    x: 658, y: 82, path: 'M658 82C562 58 550 175 420 220',
    domain: 'Production context', entities: ['Production orders', 'Work centers', 'Plants'],
    relationship: 'Plant → Work center → Production order',
    description: 'Connect shop-floor activity to the production orders and plants behind each decision.',
  },
  scheduling: {
    x: 128, y: 252, path: 'M128 252C240 318 285 224 420 220',
    domain: 'Planning context', entities: ['Schedules', 'Capacity', 'Production orders'],
    relationship: 'Capacity → Schedule → Production order',
    description: 'Connect planned work and available capacity to the operations they support.',
  },
  'plm-qms': {
    x: 730, y: 246, path: 'M730 246C615 310 558 222 420 220',
    domain: 'Product context', entities: ['Parts', 'Quality records', 'Materials'],
    relationship: 'Part → Quality record → Material',
    description: 'Connect product definitions and quality evidence to the materials used in production.',
  },
  transport: {
    x: 245, y: 370, path: 'M245 370C245 280 360 342 420 220',
    domain: 'Logistics context', entities: ['Shipments', 'Transport lanes', 'Deliveries'],
    relationship: 'Shipment → Transport lane → Delivery',
    description: 'Connect goods in transit to the routes and deliveries your plans rely on.',
  },
  'market-pack': {
    x: 605, y: 370, path: 'M605 370C604 282 492 340 420 220',
    domain: 'Market context', entities: ['Competitors', 'Market signals', 'Products'],
    relationship: 'Competitor → Market signal → Product',
    description: 'Explore synthetic market context separately from the first-party operational records.',
  },
};

const VIEW_WIDTH = 860;
const VIEW_HEIGHT = 460;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent): void => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function SourceGlyph({ source }: { readonly source: SourceId }): ReactElement {
  const content: Record<SourceId, ReactElement> = {
    erp: <><ellipse cx="12" cy="5" rx="7" ry="3" /><path d="M5 5v14c0 4 14 4 14 0V5M5 12c0 4 14 4 14 0" /></>,
    mes: <><path d="M3 21V10l6 3V7l6 4V3h5l1 18ZM7 17h1m4 0h1m4 0h1" /></>,
    scheduling: <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 11h16m-12 5 2 2 5-4" /></>,
    'plm-qms': <><path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6ZM8 12l3 3 5-6" /></>,
    transport: <><path d="M2 6h12v11H2ZM14 10h4l4 5v2h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
    'market-pack': <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18M5 6.5c4 2 10 2 14 0M5 17.5c4-2 10-2 14 0" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{content[source]}</svg>;
}

function StateLabel({ state }: { readonly state: SourceHealth['state'] }): ReactElement {
  return <span className="ontology-state" data-state={state}><span aria-hidden="true">{state === 'fresh' ? '✓' : state === 'unavailable' ? '×' : '!'}</span>{state}</span>;
}

function errorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The source catalogue could not be read. Try refreshing the source status.';
}

function SourceDetails({ record, id }: { readonly record: SourceHealth; readonly id: string }): ReactElement {
  const presentation = SOURCE_PRESENTATION[record.source];
  return (
    <aside className="ontology-detail" id={id} aria-label="Source details">
      <div className="ontology-detail-eyebrow"><span className="ontology-detail-dot" /> SOURCE IN FOCUS</div>
      <div className="ontology-detail-heading"><span className="ontology-detail-icon"><SourceGlyph source={record.source} /></span><div><h3>{record.label}</h3><StateLabel state={record.state} /></div></div>
      <p className="ontology-detail-description">{presentation.description}</p>
      <div className="ontology-detail-divider" />
      <p className="ontology-detail-label">ILLUSTRATIVE ENTITIES</p>
      <ul className="ontology-entity-list">{presentation.entities.map(entity => <li key={entity}><span aria-hidden="true">◇</span>{entity}</li>)}</ul>
      <div className="ontology-relationship"><p className="ontology-detail-label">RELATIONSHIP PATH</p><p>{presentation.relationship}</p></div>
      <dl className="ontology-refreshed"><dt>Last refreshed</dt><dd><time dateTime={record.asOf}>{record.asOf}</time></dd></dl>
      {record.source === 'market-pack' ? <p className="ontology-market-note">Simulated market intelligence. Separate from first-party records.</p> : null}
    </aside>
  );
}

export function SourceOntologyMap(): ReactElement {
  const service = useService();
  const headingId = useId();
  const detailsId = useId();
  const gradientId = useId().replace(/:/g, '');
  const [selectedId, setSelectedId] = useState<SourceId>('erp');
  const [paused, setPaused] = useState(false);
  const [table, setTable] = useState(false);
  const reducedMotion = useReducedMotion();
  const query = useQuery({
    queryKey: ['getSourceCatalogue'],
    queryFn: () => service.getSourceCatalogue(),
    retry: false,
  });
  const records = query.status === 'success' ? query.data.data.health : [];
  const selected = records.find(record => record.source === selectedId) ?? records[0];
  const motionPaused = paused || reducedMotion || table;

  return (
    <section className="source-ontology" aria-labelledby={headingId} aria-busy={query.isFetching} data-motion={motionPaused ? 'paused' : 'running'}>
      <div className="ontology-header">
        <div><p className="ontology-eyebrow"><span aria-hidden="true" />CONNECTED CONTEXT</p><h2 id={headingId}>Your operations, connected.</h2><p className="ontology-subtitle">Explore the systems and relationships behind every decision.</p></div>
        <div className="ontology-controls">
          <div className="ontology-view-switch" role="group" aria-label="Ontology view"><button type="button" aria-pressed={!table} onClick={() => setTable(false)}>Map</button><button type="button" aria-pressed={table} onClick={() => setTable(true)}>Table</button></div>
          <button className="ontology-motion-control" type="button" aria-pressed={paused} disabled={reducedMotion} onClick={() => setPaused(!paused)} title={reducedMotion ? 'Motion is disabled by your reduced motion preference' : undefined}>
            <svg viewBox="0 0 16 16" aria-hidden="true">{paused || reducedMotion ? <path d="m5 3 8 5-8 5Z" /> : <path d="M4 3h3v10H4zm5 0h3v10H9z" />}</svg>{reducedMotion ? 'Motion off' : paused ? 'Resume motion' : 'Pause motion'}
          </button>
        </div>
      </div>

      {query.status === 'pending' ? <div className="ontology-notice" role="status"><span className="ontology-notice-mark" aria-hidden="true">◇</span><p>Reading source context…</p></div> : query.status === 'error' ? (
        <div className="ontology-notice" role="status"><p>Source context is unavailable.</p><p>{errorMessage(query.error)}</p><button type="button" className="ontology-retry" onClick={() => void query.refetch()}>Refresh source status</button></div>
      ) : selected === undefined ? <div className="ontology-notice" role="status"><p>No source records were supplied.</p></div> : (
        <div className="ontology-body">
          {table ? (
            <div className="ontology-table-wrap"><table><caption>Modeled sources and their reported freshness</caption><thead><tr><th scope="col">Source</th><th scope="col">Status</th><th scope="col">Last refreshed</th><th scope="col">Context</th></tr></thead><tbody>{records.map(record => <tr key={record.source}><th scope="row"><button type="button" aria-pressed={record.source === selected.source} aria-controls={detailsId} onClick={() => setSelectedId(record.source)}>{record.label}</button></th><td><StateLabel state={record.state} /></td><td><time dateTime={record.asOf}>{record.asOf}</time></td><td>{SOURCE_PRESENTATION[record.source].domain}</td></tr>)}</tbody></table></div>
          ) : (
            <div className="ontology-stage" role="group" aria-label="Source ontology map">
              <div className="ontology-atmosphere" aria-hidden="true" />
              <svg className="ontology-network" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#59daff" stopOpacity=".12" /><stop offset=".5" stopColor="#70e6ff" stopOpacity=".7" /><stop offset="1" stopColor="#6195ff" stopOpacity=".16" /></linearGradient></defs>
                <g className="ontology-stars">{Array.from({ length: 42 }, (_, index) => <circle key={index} cx={(index * 137 + 51) % VIEW_WIDTH} cy={(index * 83 + 23) % VIEW_HEIGHT} r={index % 4 === 0 ? 1.5 : .8} opacity={index % 3 === 0 ? .65 : .25} />)}</g>
                <ellipse className="ontology-orbit" cx="420" cy="220" rx="276" ry="142" />
                <ellipse className="ontology-orbit ontology-orbit-inner" cx="420" cy="220" rx="212" ry="105" />
                <g className="ontology-secondary-links"><path d="M150 84Q420-26 658 82M128 252Q95 174 150 84M658 82Q758 125 730 246M128 252Q148 345 245 370M730 246Q734 336 605 370M245 370Q425 430 605 370" /></g>
                {records.map((record, index) => <g key={record.source} className="ontology-connection" data-selected={record.source === selected.source} data-state={record.state} data-market={record.source === 'market-pack'} style={{ '--flow-delay': `${-index * 1.7}s` } as CSSProperties}><path className="ontology-edge-glow" d={SOURCE_PRESENTATION[record.source].path} /><path className="ontology-edge" d={SOURCE_PRESENTATION[record.source].path} stroke={`url(#${gradientId})`} /><path className="ontology-flow ontology-animated" d={SOURCE_PRESENTATION[record.source].path} pathLength="1" /></g>)}
                <g className="ontology-concepts"><circle cx="288" cy="134" r="3" /><text x="288" y="117" textAnchor="middle">MATERIALS</text><circle cx="548" cy="138" r="3" /><text x="548" y="121" textAnchor="middle">PRODUCTION</text><circle cx="284" cy="259" r="3" /><text x="284" y="283" textAnchor="middle">CAPACITY</text><circle cx="558" cy="259" r="3" /><text x="558" y="283" textAnchor="middle">QUALITY</text><circle cx="420" cy="340" r="3" /><text x="420" y="363" textAnchor="middle">DELIVERY</text></g>
              </svg>
              <div className="ontology-core" aria-hidden="true"><div className="ontology-core-halo ontology-animated" /><div className="ontology-core-orbit ontology-animated" /><div className="ontology-core-orbit ontology-core-orbit-cross ontology-animated" /><div className="ontology-core-sphere"><svg viewBox="0 0 80 80"><path d="m40 10 26 15v30L40 70 14 55V25Zm0 0v30m26-15L40 40 14 25m26 15v30M14 55l26-15 26 15" /><circle cx="40" cy="40" r="5" /><circle cx="40" cy="10" r="3" /><circle cx="66" cy="25" r="3" /><circle cx="66" cy="55" r="3" /><circle cx="40" cy="70" r="3" /><circle cx="14" cy="55" r="3" /><circle cx="14" cy="25" r="3" /></svg></div><span className="ontology-core-name">Site Intelligence</span><span className="ontology-core-caption">SHARED ONTOLOGY</span></div>
              {records.map((record, index) => {
                const presentation = SOURCE_PRESENTATION[record.source];
                return <button key={record.source} type="button" className="ontology-node" data-state={record.state} data-market={record.source === 'market-pack'} aria-label={`${record.label}: ${record.state}. View source details`} aria-pressed={record.source === selected.source} aria-controls={detailsId} style={{ left: `${presentation.x / VIEW_WIDTH * 100}%`, top: `${presentation.y / VIEW_HEIGHT * 100}%`, '--node-delay': `${-index * 1.2}s` } as CSSProperties} onClick={() => setSelectedId(record.source)}><span className="ontology-node-sphere"><span className="ontology-node-ring ontology-animated" /><SourceGlyph source={record.source} /></span><span className="ontology-node-name">{record.label}</span><StateLabel state={record.state} /></button>;
              })}
              <span className="ontology-map-caption">SYSTEMS → ENTITIES → CONTEXT</span>
            </div>
          )}
          <SourceDetails record={selected} id={detailsId} />
        </div>
      )}
      <div className="ontology-footer"><span><span className="ontology-legend-dot" aria-hidden="true" />Operational context <span className="ontology-legend-dot ontology-legend-market" aria-hidden="true" />Synthetic market context</span><span>Illustrative relationships · Simulated data</span></div>
    </section>
  );
}

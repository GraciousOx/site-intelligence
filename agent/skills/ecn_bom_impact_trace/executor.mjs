const positive = n => Number.isSafeInteger(n) && n > 0;
export const dateOnly = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;

// One ECN per read. The caller supplies scope independently of imported rows.
export function traceImpact(data, scope) {
  const faults = [];
  const quarantine = (source, reason) => faults.push({source, reason});
  const visible = row => row && row.tenant === scope.tenant && row.plant === scope.plant;
  function read(name) {
    if (!Array.isArray(data[name])) { quarantine(name, 'Missing table'); return []; }
    return data[name].filter(visible);
  }
  if (!scope || ![scope.tenant,scope.plant,scope.stack,scope.workflow].every(s=>typeof s==='string' && s.trim()) ||
      !visible(data) || data.stack !== scope.stack || data.workflow !== scope.workflow) {
    quarantine('Scope', 'Snapshot does not match the active site');
    return { faults, orders:[], lots:[], demand:0, value:0, securityFlag:false };
  }
  const bom = read('bom'), orders = read('orders'), lots = read('lots');
  if (!data.id || typeof data.mes?.online !== 'boolean' || !Number.isFinite(Date.parse(data.mes?.snapshot)) ||
      Date.parse(data.mes.snapshot)>Date.parse(data.asOf)) quarantine('MES','Invalid status or snapshot time');
  if (!Array.isArray(data.routes) || !data.routes.length || data.routes.some(r=> !r || !r.id || !r.lot ||
      ![r.start,r.hour,r.setup,r.fixed,r.unit,r.variance].every(n=>Number.isSafeInteger(n) && n>=0) ||
      ![r.rate,r.hours,r.line].every(positive) || r.start>365 || r.hour>=24 || r.hours>24 ||
      r.setup>=r.hours || !Number.isSafeInteger(r.hours*r.rate)) ||
      new Set(data.routes.map(r=>r.id)).size!==data.routes.length) quarantine('Routing','Invalid shift or price');
  if (data.currency !== 'USD' || !dateOnly(data.cutIn) || !Number.isFinite(Date.parse(data.asOf)))
    quarantine('Header', 'Unknown currency or date');
  if (bom.length !== 1 || bom[0]?.uom !== 'EA' || !positive(bom[0]?.perUnit) ||
      !bom[0]?.part || !bom[0]?.revision || !bom[0]?.id)
    quarantine('PLM', 'Expected one revision in EA. Received ' + bom.map(b => b.uom ?? 'missing').join(' / '));
  const part = bom[0];
  if (!orders.length || new Set(orders.map(o => o.id)).size !== orders.length) quarantine('ERP','Missing or duplicate order');
  for (const o of orders) {
    if (typeof o.id !== "string" || !o.id || !positive(o.units) || !positive(o.price) || !Number.isInteger(o.dueDay) ||
        o.dueDay < 0 || o.part !== part?.part || o.revision !== part?.revision || o.currency !== data.currency)
      quarantine('ERP','Order does not match the revision, units, date or currency');
  }
  if (new Set(lots.map(l => l.id)).size !== lots.length) quarantine('QMS','Ambiguous lot ID');
  const demand = orders.reduce((sum,o) => sum + o.units,0);
  const value = orders.reduce((sum,o) => sum + o.units * o.price,0);
  if (![demand, value, demand * part?.perUnit].every(Number.isSafeInteger)) quarantine('ERP','Invalid total');
  return { faults, orders, lots, part, demand, value, securityFlag: Boolean(data.note) };
}

import {qualify} from '../supplier_lot_containment/executor.mjs';

export function evaluate(route, impact, cutIn, lessons) {
  const { demand, orders, part, lots } = impact;
  const lot = lots.find(l => l.id === route.lot);
  const reasons = [];
  const startDate = new Date(cutIn + 'T00:00:00Z');
  startDate.setUTCDate(startDate.getUTCDate()+route.start);
  const day = startDate.toISOString().slice(0,10);
  const policy = qualify(lot, part, day);
  if (!policy.allow) reasons.push(policy.reason);
  if (policy.allow && lot.units < demand * part.perUnit) reasons.push('Short by ' + (demand*part.perUnit-lot.units) + ' sets');
  if (policy.allow && lot.arrival > route.start) reasons.push('Material arrives after the planned shift');
  const reserve = route.line === 4 && startDate.getUTCDay() === 2 && lessons.some(l=>l.id==='L-014');
  const buffer = lessons.some(l=>l.id==='L-041') ? 1 : 0;
  const hour = reserve ? Math.max(route.hour,10+buffer) : route.hour;
  const capacity = (route.hours - route.setup) * route.rate;
  if (capacity < demand) reasons.push('Capacity short by ' + (demand-capacity) + ' units');
  if (hour + route.hours > 24) reasons.push('Shift crosses the daily scheduling boundary');
  const slippage = Math.max(0,...orders.map(o => route.start-o.dueDay));
  const cost = route.fixed + demand * route.unit;
  if (!Number.isSafeInteger(cost+route.variance)) reasons.push('Unpriceable order');
  return { ...route, day, hour, capacity, policy, cost, slippage, reasons,
    feasible: !reasons.length, protects: !reasons.length && slippage === 0,
    exposure: orders.reduce((total,o) => total + (route.start>o.dueDay ? o.units*o.price : 0),0),
    provenance: [part.id,...orders.map(o=>o.id),lot?.id,lot?.cert,'MES-L'+route.line,'RATE-'+route.id].filter(Boolean) };
}

export function rank(plans) {
  return plans.filter(p => p.protects).sort((a,b) => a.cost-b.cost || a.id.localeCompare(b.id));
}

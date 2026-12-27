import {dateOnly} from '../ecn_bom_impact_trace/executor.mjs';

export function qualify(lot, part, day) {
  const deny = reason => ({ allow:false, rule:'POL-007.4', reason, authority:'Quality engineering' });
  if (!lot || !lot.id || typeof lot.cert !== 'string' || !lot.cert.trim()) return deny('Missing certificate');
  if (!part || lot.part !== part.part || lot.revision !== part.revision) return deny('Revision mismatch');
  if (lot.hold !== false) return deny('Quality hold or unknown release status');
  if (!dateOnly(lot.expires) || !dateOnly(day) || lot.expires < day) return deny('Certificate expired or invalid');
  if (!Number.isSafeInteger(lot.units) || lot.units < 0 || !Number.isSafeInteger(lot.arrival) || lot.arrival < 0)
    return deny('Invalid quantity or arrival date');
  return { allow:true, rule:'POL-007.4', reason:'Qualified for revision ' + part.revision };
}

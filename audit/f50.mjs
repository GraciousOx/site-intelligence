// The exported head needs independent custody to detect truncation or wholesale replacement.
export function canonical(value) {
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (value && typeof value==='object')
    return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  if (value===undefined || (typeof value==='number' && !Number.isFinite(value))) throw Error('Invalid audit value');
  return JSON.stringify(value);
}

export async function sha256(text) {
  const bytes = await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

const genesis = '0'.repeat(64);
export async function appendEvent(log,event,hash=sha256) {
  const prev = log.at(-1)?.entry_sha256 ?? genesis;
  const payload = JSON.parse(JSON.stringify({seq:log.length+1,at:new Date().toISOString(),event}));
  const entry_sha256 = await hash(prev+canonical(payload));
  return [...log,{prev_entry_sha256:prev,payload,entry_sha256}];
}

export async function verifyLog(log,head,hash=sha256) {
  if (!Array.isArray(log) || (!log.length && head)) return false;
  let prev=genesis;
  for (const [index,row] of log.entries()) {
    if (row?.payload?.seq!==index+1 || row.prev_entry_sha256!==prev ||
        row.entry_sha256!==await hash(prev+canonical(row.payload))) return false;
    prev=row.entry_sha256;
  }
  return !head || prev===head;
}

export function jsonl(log) {
  return log.map(row=>canonical(row)+'\n').join('');
}

export async function episode(data,run,skillNames,hash=sha256) {
  const {scope,steps,harness,model,branches,lessons,winner,status,impact} = run;
  const visible = {bom:impact.part ?? null,orders:impact.orders,lots:impact.lots};
  if (status!=='QUARANTINED') Object.assign(visible,{routes:data.routes,mes:data.mes,cutIn:data.cutIn,asOf:data.asOf});
  return {type:'recovery',episode_id:globalThis.crypto.randomUUID(),scope,harness,model,prompt:null,branches,
    skill_versions:skillNames.map(name=>name+'@1.0.0'),injected_lesson_ids:lessons.map(l=>l.id),
    snapshot_sha256:await hash(canonical(visible)),steps,status,winner};
}

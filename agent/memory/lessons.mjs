// Keep the scenario clock fixed for reproducible seed replays. Browser edits use wall time.
export const demoScope = Object.freeze({"tenant":"demo-industrial","plant":"STUTTGART-02","stack":"S4-DEMO","workflow":"01_ecn_recovery"});
export const seedLesson = Object.freeze({
  "id": "L-014",
  "version": 1,
  "tenant": "demo-industrial",
  "plant": "STUTTGART-02",
  "stack": "S4-DEMO",
  "workflow": "01_ecn_recovery",
  "equipment": "LINE-04/F-12",
  "day": "Tuesday",
  "kind": "avoid-calibration",
  "status": "APPROVED_ACTIVE",
  "origin": "DEMO-SEED-01",
  "approvedBy": "Demo plant lead",
  "approvedAt": "2026-12-01T00:00:00.000Z",
  "due": "2027-03-01T00:00:00.000Z"
});
const ttl = 90 * 86400000;
const states = {
  CANDIDATE: ['SHADOW_VERIFIED','DEPRECATED'],
  SHADOW_VERIFIED: ['APPROVED_ACTIVE','DEPRECATED'],
  APPROVED_ACTIVE: ['DEPRECATED']
};

export function propose(origin) {
  if (!origin || !/^[a-f0-9]{64}$/.test(origin)) throw Error('An episode hash is required');
  return { ...demoScope, id:'L-041', version:1, equipment:'LINE-04/F-12', day:'Tuesday',
    kind:'calibration-buffer', status:'CANDIDATE', origin };
}

export function advance(record,status,passed,now=Date.now()) {
  if (record?.id!=='L-041' || !states[record.status]?.includes(status)) throw Error('Invalid review step');
  const next = { ...record, status };
  if (status==='SHADOW_VERIFIED' || status==='APPROVED_ACTIVE') {
    if (passed !== true) throw Error('Replay must pass before promotion');
    next.replay = '16/16';
  }
  if (status==='APPROVED_ACTIVE') {
    next.approvedBy = 'Demo plant lead';
    next.approvedAt = new Date(now).toISOString();
    next.due = new Date(now+ttl).toISOString();
  }
  return next;
}

// Only typed, fixed scheduling preferences can reach the planner. Never execute text from memory.
export function retrieve(records,scope,now) {
  const unique = new Map();
  for (const r of records) {
    if (!r || r.status!=='APPROVED_ACTIVE' || r.version!==1 || r.equipment!=='LINE-04/F-12' ||
        r.day!=='Tuesday' || !['tenant','plant','stack','workflow'].every(k=>r[k]===scope[k]) ||
        r.approvedBy!=='Demo plant lead') continue;
    const start = Date.parse(r.approvedAt), end = Date.parse(r.due);
    if (!(start<=now && now<end && end-start<=ttl)) continue;
    if ((r.id==='L-014' && r.kind==='avoid-calibration' && r.origin===seedLesson.origin) ||
        (r.id==='L-041' && r.kind==='calibration-buffer' && r.replay==='16/16' && /^[a-f0-9]{64}$/.test(r.origin))) {
      unique.set(r.id,{id:r.id,version:r.version,kind:r.kind});
    }
  }
  return Array.from(unique.values()).slice(0,8);
}

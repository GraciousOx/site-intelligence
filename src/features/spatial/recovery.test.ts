// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MockBackend } from '../../services/mock/mock-backend';
import { frame, frontier, fuzzy, landed, previewOf } from './recovery';

const scope={plants:[],products:[]};
async function fixture(){
  const service=new MockBackend();
  await service.whenReady();
  const pending=(await service.listApprovals({status:'pending'},scope)).data[0]!;
  const rows=(await service.listExceptions({},scope)).data;
  const row=rows.find(r=>r.id===pending.exceptionId)!;
  const detail=(await service.getExceptionDetail(row.id)).data;
  const set=(await service.getScenarioSet(row.id)).data;
  return {service,pending,row,detail,set};
}

describe('Spatial supply recovery',()=>{
  it('uses the measured case for the cost frontier without writing to the audit log',async()=>{
    const {service,set}=await fixture();
    const before=await service.listAuditEvents({});
    const options=frontier(set.replayCase!);
    expect(options).toHaveLength(12);
    expect(options[0]?.levers).toEqual({airSets:350,transferSets:900});
    expect(options[0]?.addedCostEur).toBe(13550);
    expect(options[0]?.sideEffects[0]?.valueDeferredEur).toBe(108000);
    expect(previewOf(set,undefined,options[0]!.levers)).toEqual(options[0]);
    expect((await service.listAuditEvents({})).data).toEqual(before.data);
  });
  it('connects disruption, forecast, order dates and preview rollback',async()=>{
    const {pending,row,detail,set}=await fixture();
    const read=(at:number,simulate=false)=>frame(row,detail,set,[pending],at,undefined,null,simulate);
    expect(read(0).status('dock')).toBe('bad');
    expect(read(0).status('line')).toBe('idle');
    expect(read(1).status('line')).toBe('bad');
    expect(read(1).delayed).toBe(2257000);
    expect(read(1,true).units).toBe(0);
    expect(read(1,true).confirmed).toBe(false);
    expect(read(1).units).toBe(1220);
    expect(read(2).projected).toBe(true);
    expect(read(3).due?.orderId).toBe(set.replayCase!.orders[0]?.orderId);
    expect(read(4).status('ship')).toBe('good');
    expect(read(4).confirmed).toBe(false);
  });
  it('keeps approval separate from execution, even if a write fails',async()=>{
    const {service,pending,row,detail,set}=await fixture();
    const decision={action:'approve' as const,comment:'Review in the facility twin'};
    await expect(service.decideApproval(pending.id,decision)).rejects.toBeDefined();
    const user=(await service.listPersonas()).data.find(u=>pending.eligibleApproverRoles.includes(u.role))!;
    await service.switchRole(user.id);
    await service.setSimulation('partial',true);
    await expect(service.decideApproval(pending.id,decision)).rejects.toMatchObject({type:'simulated-write-back'});
    const result=(await service.getApproval(pending.id)).data;
    expect(result.status).toBe('approved');
    expect(landed(result)).toBe(false);
    expect(frame(row,detail,set,[result],2,undefined,null,false).confirmed).toBe(false);
    expect(result.writeBacks.some(s=>s.state==='failed')).toBe(true);
  });
  it('commits through the service and retains the original exposure when comparing',async()=>{
    const {service,pending,row,set}=await fixture();
    const user=(await service.listPersonas()).data.find(u=>pending.eligibleApproverRoles.includes(u.role))!;
    await service.switchRole(user.id);
    const result=(await service.decideApproval(pending.id,{action:'approve',comment:'Owner reviewed deferral'})).data;
    const detail=(await service.getExceptionDetail(row.id)).data;
    const after=frame(row,detail,set,[result],4,undefined,null,false);
    expect(after.confirmed).toBe(true);
    expect(after.exposure-after.delayed).toBe(result.protectedRevenueEur);
    const auditor=(await service.listPersonas()).data.find(u=>u.role==='auditor')!;
    await service.switchRole(auditor.id);
    expect((await service.verifyAuditChain()).data.breaks).toHaveLength(0);
    expect(fuzzy('Assembly · '+detail.exception.lineId,'assm')).toBe(true);
  });
});

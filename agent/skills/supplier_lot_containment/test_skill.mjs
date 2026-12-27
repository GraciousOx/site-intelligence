import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot} from '../../../connectors/sandbox.mjs';
import {qualify} from './executor.mjs';

test('supplier_lot_containment',()=>{
  const {lots,bom,cutIn}=snapshot();
  assert.equal(qualify(lots[0],bom[0],cutIn).allow,false);
  assert.equal(qualify(lots[1],bom[0],cutIn).allow,true);
  for(const patch of [{cert:''},{hold:true},{expires:'2026-02-30'},{revision:'B'},{hold:undefined}])
    assert.equal(qualify({...lots[1],...patch},bom[0],cutIn).allow,false);
});

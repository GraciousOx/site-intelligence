import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot} from '../../../connectors/sandbox.mjs';
import {demoScope} from '../../memory/lessons.mjs';
import {traceImpact} from './executor.mjs';

test('ecn_bom_impact_trace',()=>{
  const result=traceImpact(snapshot(),demoScope);
  assert.equal(result.value,41000000);
  assert.equal(result.demand,1000);
  assert.equal(traceImpact(snapshot('messy'),demoScope).faults.length,1);
  assert.equal(traceImpact(null,demoScope).orders.length,0);
});

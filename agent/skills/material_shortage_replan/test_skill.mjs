import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot} from '../../../connectors/sandbox.mjs';
import {demoScope} from '../../memory/lessons.mjs';
import {traceImpact} from '../ecn_bom_impact_trace/executor.mjs';
import {evaluate} from './executor.mjs';

test('material_shortage_replan',()=>{
  const data=snapshot('shortage');
  const impact=traceImpact(data,demoScope);
  const result=evaluate(data.routes[2],impact,data.cutIn,[]);
  assert.equal(result.protects,false);
  assert.deepEqual(result.reasons,['Short by 370 sets']);
  const held=snapshot('hold');
  assert.equal(evaluate(held.routes[2],traceImpact(held,demoScope),held.cutIn,[{id:'L-014'}]).policy.allow,false);
});

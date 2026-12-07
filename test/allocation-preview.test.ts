import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allocationEstimate} from '../packages/cfo/src/allocation-preview.ts';
test('allocation prioritizes repayment, preserves reserve and rolls excess debt earmark into stock',()=>{
 assert.deepEqual(allocationEstimate(1,10,5,3,2,true),{repayment:1,stock:4,pendingDebt:0,pendingStock:0,debtAfter:0,walletAfter:5});
 const partial=allocationEstimate(10,6,5,3,2,true);
 assert.equal(partial.repayment,1);assert.equal(partial.stock,0);assert.equal(partial.pendingDebt,2);assert.equal(partial.walletAfter,5);
 const noDesk=allocationEstimate(1,10,5,3,2,false);
 assert.equal(noDesk.stock,0);assert.equal(noDesk.pendingStock,4);
});

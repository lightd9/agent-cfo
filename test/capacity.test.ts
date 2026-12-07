import {test} from 'node:test';
import assert from 'node:assert/strict';
import {borrowingCapacity} from '../packages/cfo/src/capacity.ts';
test('capacity respects collateral, debt ceiling, liquidity and blocked data',()=>{
 assert.equal(borrowingCapacity(200,20,100,false),60);
 assert.equal(borrowingCapacity(2000,490,100,false),10);
 assert.equal(borrowingCapacity(200,20,7.129,false),7.12);
 assert.equal(borrowingCapacity(200,20,null,false),0);
 assert.equal(borrowingCapacity(200,20,100,true),0);
 assert.equal(borrowingCapacity(200,90,100,false),0);
 assert.equal(borrowingCapacity(NaN,0,100,false),0);
 assert.equal(borrowingCapacity(200,20,100,false,{maxAgentLtvBps:2500,maxBorrowUsdc:30}),10);
 assert.equal(borrowingCapacity(200,20,100,false,{maxAgentLtvBps:2000,maxBorrowUsdc:500}),20);
 assert.equal(borrowingCapacity(200,20,100,false,{maxAgentLtvBps:9000,maxBorrowUsdc:1000}),60);
});

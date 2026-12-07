import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesReviewedRequest} from '../apps/web/lib/transaction-review.ts';
test('confirmation is bound to the reviewed action and amount',()=>{
 const borrow={label:'Borrow $5',path:'/borrow',body:{amountUsdc:5}};
 assert.equal(matchesReviewedRequest(borrow,borrow),true);
 assert.equal(matchesReviewedRequest(null,borrow),false);
 assert.equal(matchesReviewedRequest(borrow,{...borrow,path:'/repay'}),false);
 assert.equal(matchesReviewedRequest(borrow,{...borrow,body:{amountUsdc:6}}),false);
 assert.equal(matchesReviewedRequest(borrow,{label:'Allocate',path:'/treasury/allocate',body:{}}),false);
});

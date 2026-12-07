import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stockQuantity} from '../packages/cfo/src/stock-quote.ts';
test('stock quote matches desk scaling and integer rounding',()=>{
 assert.equal(stockQuantity(1000000n,100n*10n**8n,10n**18n),1000000n);
 assert.equal(stockQuantity(1000000n,100n*10n**8n,2n*10n**18n),500000n);
 assert.equal(stockQuantity(1000000n,3n*10n**8n,10n**18n),33333333n);
 assert.equal(stockQuantity(0n,100n,10n**18n),0n);
 assert.throws(()=>stockQuantity(1n,0n,1n),/Invalid/);
 assert.throws(()=>stockQuantity(1n,1n,0n),/Invalid/);
});

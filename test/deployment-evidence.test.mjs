import test from 'node:test';
import assert from 'node:assert/strict';
import { Interface } from 'ethers';
import { verifyCircleReceipt, verifyTreasuryReceipt } from '../scripts/lib/deployment-evidence.mjs';

const usdc = '0x1111111111111111111111111111111111111111';
const buyer = '0x2222222222222222222222222222222222222222';
const vault = '0x3333333333333333333333333333333333333333';
const operator = '0x4444444444444444444444444444444444444444';
const hubAddress = '0x5555555555555555555555555555555555555555';
const deskAddress = '0x6666666666666666666666666666666666666666';
const nonce = '0x' + 'a'.repeat(64);
const iface = new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 value)',
  'event AuthorizationUsed(address indexed authorizer,bytes32 indexed nonce)',
  'event Supplied(address indexed user,uint256 amount)',
  'event Repaid(address indexed user,uint256 amount)',
  'event Purchased(address indexed buyer,address indexed recipient,uint256 usdcIn,uint256 stockOut,uint256 navPrice)',
]);
function log(address, event, args) { return { address, ...iface.encodeEventLog(iface.getEvent(event), args) }; }
const boundary = { operator, vault, hubAddress, deskAddress };

test('deployment evidence requires the exact Circle token, buyer, recipient, amount and consumed nonce', () => {
  const receipt = { status: 1, logs: [log(usdc, 'Transfer', [buyer, vault, 5_000_000n]), log(usdc, 'AuthorizationUsed', [buyer, nonce])] };
  const expected = { usdc, from: buyer, to: vault, amountUsdc: 5, nonce };
  assert.equal(verifyCircleReceipt(receipt, expected).from.toLowerCase(), buyer);
  for (const changed of [{ usdc: hubAddress }, { from: operator }, { to: operator }, { amountUsdc: 4.99 }, { nonce: '0x' + 'b'.repeat(64) }]) {
    assert.throws(() => verifyCircleReceipt(receipt, { ...expected, ...changed }));
  }
  assert.throws(() => verifyCircleReceipt({ ...receipt, logs: [receipt.logs[0], log(usdc, 'AuthorizationUsed', [operator, nonce])] }, expected));
  assert.throws(() => verifyCircleReceipt({ ...receipt, status: 0 }, expected));
});

test('deployment evidence binds repayment amount and hub event to the operator/vault boundary', () => {
  const receipt = { status: 1, from: operator, to: vault, logs: [log(hubAddress, 'Repaid', [vault, 1_000_000n])] };
  assert.equal(verifyTreasuryReceipt(receipt, { type: 'repay', amountUsdc: 1 }, boundary).usdcAtomic, '1000000');
  assert.equal(verifyTreasuryReceipt(receipt, { type: 'risk', amountUsdc: 1 }, boundary).usdcAtomic, '1000000', 'De-risk ledger actions are authoritative hub repayments.');
  assert.throws(() => verifyTreasuryReceipt(receipt, { type: 'risk', amountUsdc: 1.5 }, boundary));
  assert.throws(() => verifyTreasuryReceipt(receipt, { type: 'repay', amountUsdc: 1.5 }, boundary));
  assert.throws(() => verifyTreasuryReceipt({ ...receipt, from: buyer }, { type: 'repay', amountUsdc: 1 }, boundary));
  assert.throws(() => verifyTreasuryReceipt({ ...receipt, logs: [log(vault, 'Repaid', [vault, 1_000_000n])] }, { type: 'repay', amountUsdc: 1 }, boundary));
  assert.throws(() => verifyTreasuryReceipt({ ...receipt, logs: [log(hubAddress, 'Repaid', [buyer, 1_000_000n])] }, { type: 'repay', amountUsdc: 1 }, boundary));
});

test('deployment evidence requires stock output to reach vault and records exact raw collateral supply', () => {
  const receipt = { status: 1, from: operator, to: vault, logs: [log(deskAddress, 'Purchased', [vault, vault, 1_000_000n, 729948n, 13700000000n])] };
  assert.equal(verifyTreasuryReceipt(receipt, { type: 'buy', amountUsdc: 1 }, boundary).stockRaw, '729948');
  assert.throws(() => verifyTreasuryReceipt({ ...receipt, logs: [log(deskAddress, 'Purchased', [vault, buyer, 1_000_000n, 729948n, 13700000000n])] }, { type: 'buy', amountUsdc: 1 }, boundary));
  const supplied = { ...receipt, logs: [log(hubAddress, 'Supplied', [vault, 729948n])] };
  assert.equal(verifyTreasuryReceipt(supplied, { type: 'supply', amountUsdc: 0.9999987044640948 }, boundary).stockRaw, '729948');
  assert.throws(() => verifyTreasuryReceipt({ ...supplied, logs: [] }, { type: 'supply' }, boundary));
});

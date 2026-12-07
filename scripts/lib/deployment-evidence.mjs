import assert from 'node:assert/strict';
import { Interface, parseUnits } from 'ethers';

const circle = new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 value)',
  'event AuthorizationUsed(address indexed authorizer,bytes32 indexed nonce)',
]);
const hub = new Interface([
  'event Supplied(address indexed user,uint256 amount)',
  'event Borrowed(address indexed user,uint256 amount,uint256 ltvBps)',
  'event Repaid(address indexed user,uint256 amount)',
]);
const desk = new Interface(['event Purchased(address indexed buyer,address indexed recipient,uint256 usdcIn,uint256 stockOut,uint256 navPrice)']);
const same = (left, right) => typeof left === 'string' && typeof right === 'string' && left.toLowerCase() === right.toLowerCase();
function events(receipt, address, abi) {
  return receipt.logs.filter(log => same(log.address, address)).flatMap(log => {
    try { const parsed = abi.parseLog(log); return parsed ? [parsed] : []; } catch { return []; }
  });
}
export function atomicUsdc(value) {
  assert.ok(typeof value === 'number' && Number.isFinite(value) && value > 0, 'Invalid recorded USDC amount.');
  return parseUnits(String(value), 6);
}
export function verifyCircleReceipt(receipt, { usdc, from, to, amountUsdc, nonce }) {
  assert.equal(receipt.status, 1, 'Circle receipt failed.');
  const parsed = events(receipt, usdc, circle);
  const transfer = parsed.find(event => event.name === 'Transfer' && (!from || same(event.args.from, from)) && same(event.args.to, to) && event.args.value === atomicUsdc(amountUsdc));
  assert.ok(transfer, 'Exact Circle transfer is absent.');
  if (nonce) assert.ok(parsed.some(event => event.name === 'AuthorizationUsed' && same(event.args.authorizer, transfer.args.from) && same(event.args.nonce, nonce)), 'Matching Circle authorization is absent.');
  return { from: transfer.args.from, to: transfer.args.to, amountUsdc };
}
export function verifyTreasuryReceipt(receipt, entry, { operator, vault, hubAddress, deskAddress }) {
  assert.equal(receipt.status, 1, 'Treasury receipt failed.');
  assert.ok(same(receipt.from, operator) && same(receipt.to, vault), 'Treasury receipt is outside the operator/vault boundary.');
  if (entry.type === 'buy') {
    const purchase = events(receipt, deskAddress, desk).find(event => event.name === 'Purchased' && same(event.args.buyer, vault) && same(event.args.recipient, vault) && event.args.usdcIn === atomicUsdc(entry.amountUsdc) && event.args.stockOut > 0n);
    assert.ok(purchase, 'Exact stock purchase event is absent.');
    return { event: 'Purchased', usdcAtomic: String(purchase.args.usdcIn), stockRaw: String(purchase.args.stockOut) };
  }
  const eventName = { borrow: 'Borrowed', repay: 'Repaid', risk: 'Repaid', supply: 'Supplied' }[entry.type];
  assert.ok(eventName, 'Unsupported onchain ledger action.');
  const action = events(receipt, hubAddress, hub).find(event => event.name === eventName && same(event.args.user, vault) && event.args.amount > 0n && (entry.type === 'supply' || event.args.amount === atomicUsdc(entry.amountUsdc)));
  assert.ok(action, 'Exact hub action event is absent.');
  return { event: eventName, [entry.type === 'supply' ? 'stockRaw' : 'usdcAtomic']: String(action.args.amount) };
}

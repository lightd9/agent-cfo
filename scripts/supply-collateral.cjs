// scripts/supply-collateral.cjs — PLAIN NODE, no tsx, no viem
// Approve the TestLendingHub to pull tNVDAc, then supply 1.5 tNVDAc
// (~$201 at NAV $134.08) as collateral. Run ONCE, before borrowing.
// Run from the repo root, in cmd:
//   set AGENT_PRIVATE_KEY=0x...your key...
//   set T_NVDAC_ADDRESS=0xb2000000000000000000009b665e0de8a0508af3
//   set TEST_LENDING_HUB_ADDRESS=0xc298cFA0356f267a653B5e387A682bf2E50176Bb
//   node scripts/supply-collateral.cjs
// Amount: 1.5 tNVDAc = 150000000 raw units (8 decimals).
const { ethers } = require('ethers');

const AMOUNT_RAW = 150000000n; // 1.5 tNVDAc
const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address owner) view returns (uint256)',
];
const HUB_ABI = ['function supply(uint256 amount)'];

async function main() {
  const key = process.env.AGENT_PRIVATE_KEY;
  const token = process.env.T_NVDAC_ADDRESS;
  const hub = process.env.TEST_LENDING_HUB_ADDRESS;
  if (!key) throw new Error('AGENT_PRIVATE_KEY is not set');
  if (!token) throw new Error('T_NVDAC_ADDRESS is not set');
  if (!hub) throw new Error('TEST_LENDING_HUB_ADDRESS is not set');
  const provider = new ethers.JsonRpcProvider('https://sepolia.base.org');
  const wallet = new ethers.Wallet(key.startsWith('0x') ? key : `0x${key}`, provider);
  console.log(`Agent wallet: ${wallet.address}`);
  const tNvdac = new ethers.Contract(token, ERC20_ABI, wallet);
  const bal = await tNvdac.balanceOf(wallet.address);
  console.log(`tNVDAc balance: ${Number(bal) / 1e8} (supplying 1.5)`);
  if (bal < AMOUNT_RAW) throw new Error('Not enough tNVDAc — you hold less than 1.5');
  const approveTx = await tNvdac.approve(hub, AMOUNT_RAW);
  console.log(`Approve: https://sepolia.basescan.org/tx/${approveTx.hash}`);
  await approveTx.wait();
  const hubContract = new ethers.Contract(hub, HUB_ABI, wallet);
  const supplyTx = await hubContract.supply(AMOUNT_RAW);
  console.log(`Supply: https://sepolia.basescan.org/tx/${supplyTx.hash}`);
  await supplyTx.wait();
  console.log('Confirmed — 1.5 tNVDAc is now collateral in the hub.');
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });

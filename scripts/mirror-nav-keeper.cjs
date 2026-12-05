// scripts/mirror-nav-keeper.cjs — PLAIN NODE, no tsx, no viem, no build step
// Same job as mirror-nav-keeper.ts, but runs with plain `node`:
//   node scripts/mirror-nav-keeper.cjs
// Uses ethers (installed at the repo root by `npm install`).
// Run from the repo root, in cmd:
//   set MIRRORED_FEED=0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B
//   set KEEPER_KEY=0x...your key...
//   node scripts/mirror-nav-keeper.cjs
const { ethers } = require('ethers');

const MAINNET_FEED = '0x04689a41629776563E6822F76f2e57D148d28513';
const FEED_ABI = ['function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)'];
const MIRROR_ABI = ['function update(int256 answer, uint256 updatedAt)'];

async function main() {
  const mirrored = process.env.MIRRORED_FEED;
  const key = process.env.KEEPER_KEY;
  if (!mirrored) throw new Error('MIRRORED_FEED is not set — run: set MIRRORED_FEED=0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B');
  if (!key) throw new Error('KEEPER_KEY is not set — run: set KEEPER_KEY=0x...your key... (in the SAME cmd window)');
  const mainnet = new ethers.JsonRpcProvider('https://mainnet.base.org');
  const sepolia = new ethers.JsonRpcProvider('https://sepolia.base.org');
  const feed = new ethers.Contract(MAINNET_FEED, FEED_ABI, mainnet);
  const [, answer, , updatedAt] = await feed.latestRoundData();
  console.log(`Mainnet NAV: $${Number(answer) / 1e8} updatedAt=${new Date(Number(updatedAt) * 1000).toISOString()}`);
  const wallet = new ethers.Wallet(key.startsWith('0x') ? key : `0x${key}`, sepolia);
  console.log(`Keeper wallet: ${wallet.address}`);
  const mirror = new ethers.Contract(mirrored, MIRROR_ABI, wallet);
  const tx = await mirror.update(answer, updatedAt);
  console.log(`Mirrored to Sepolia: https://sepolia.basescan.org/tx/${tx.hash}`);
  await tx.wait();
  console.log('Confirmed.');
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });

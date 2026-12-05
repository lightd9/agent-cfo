// scripts/mirror-nav-keeper.ts — ethers version (no viem needed)
// Keeper: copy mainnet Chainlink NVDAc NAV -> Sepolia MirroredNavFeed.
// Run every hour Mon-Fri. DO NOT run Fri 20:00 ET -> Sun 20:00 ET —
// the freeze IS the test. The CFO must de-risk on stale feed, not panic.
//
// Why ethers, not viem: this script lives in scripts/, and viem is only
// installed under apps/agent/node_modules — Node cannot find it from here.
// ethers is installed at the repo root (Hardhat kit), so it resolves.
//
// Mainnet feed: 0x04689a41629776563E6822F76f2e57D148d28513 (Chainlink AggregatorV3)
// Sepolia feed: MIRRORED_FEED env (0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B)
// Usage (cmd, from the repo root):
//   set MIRRORED_FEED=0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B
//   set KEEPER_KEY=0x...your key...
//   npx tsx scripts/mirror-nav-keeper.ts
// Or from apps/agent: npx tsx ../../scripts/mirror-nav-keeper.ts
import { ethers } from 'ethers';

const MAINNET_FEED = '0x04689a41629776563E6822F76f2e57D148d28513';
const FEED_ABI = ['function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)'];
const MIRROR_ABI = ['function update(int256 answer, uint256 updatedAt)'];

async function main() {
  const mirrored = process.env.MIRRORED_FEED;
  const key = process.env.KEEPER_KEY;
  if (!mirrored) throw new Error('Set MIRRORED_FEED (e.g. 0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B)');
  if (!key) throw new Error('Set KEEPER_KEY (your keeper wallet private key, on your machine only)');
  const mainnet = new ethers.JsonRpcProvider('https://mainnet.base.org');
  const sepolia = new ethers.JsonRpcProvider('https://sepolia.base.org');
  const feed = new ethers.Contract(MAINNET_FEED, FEED_ABI, mainnet);
  const [, answer, , updatedAt] = await feed.latestRoundData();
  console.log(`Mainnet NAV: $${Number(answer) / 1e8} updatedAt=${new Date(Number(updatedAt) * 1000).toISOString()}`);
  const wallet = new ethers.Wallet(key.startsWith('0x') ? key : `0x${key}`, sepolia);
  const mirror = new ethers.Contract(mirrored, MIRROR_ABI, wallet);
  const tx = await mirror.update(answer, updatedAt);
  console.log(`Mirrored to Sepolia: https://sepolia.basescan.org/tx/${tx.hash}`);
  await tx.wait();
  console.log('Confirmed.');
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });

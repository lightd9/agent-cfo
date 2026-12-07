// Owner/keeper maintenance lives outside the agent process and defaults to read-only.
const fs = require('node:fs');
const { ethers } = require('ethers');
const dotenv = require('dotenv');
const { readOwner, walletFromKey, acquireOwnerLease, DEFAULT_OWNER_FILE, DEFAULT_RUNTIME_FILE, MAINNET_FEED } = require('./lib/treasury-setup.cjs');
const { TransactionJournal } = require('./deploy-treasury.cjs');

async function main() {
  if (process.argv.includes('--help')) { console.log('Usage: npm run treasury:nav [-- --apply]\nUses the private owner file and prepared runtime; no runtime owner key. Default is a read-only NAV check.'); return; }
  if (process.argv.slice(2).some(arg => arg !== '--apply')) throw new Error('Unknown option; use --help.');
  const config = readOwner(DEFAULT_OWNER_FILE);
  const runtime = dotenv.parse(fs.readFileSync(DEFAULT_RUNTIME_FILE));
  const mirrorAddress = runtime.MIRRORED_NAV_FEED_ADDRESS;
  if (!mirrorAddress) throw new Error('Deploy the new custody contracts first.');
  const sepolia = new ethers.JsonRpcProvider(config.sepoliaRpcUrl, undefined, { cacheTimeout: -1 });
  sepolia.pollingInterval = 1000;
  const mainnet = new ethers.JsonRpcProvider(config.mainnetRpcUrl, undefined, { cacheTimeout: -1 });
  let releaseOwnerLease;
  try {
    if ((await sepolia.getNetwork()).chainId !== 84532n || (await mainnet.getNetwork()).chainId !== 8453n) throw new Error('Base Sepolia write / Base mainnet read-only chain mismatch.');
    const block = await sepolia.getBlock('latest');
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(block.timestamp * 1000));
    const weekday = parts.find(part => part.type === 'weekday').value;
    const hour = Number(parts.find(part => part.type === 'hour').value);
    if (weekday === 'Sat' || weekday === 'Fri' && hour >= 20 || weekday === 'Sun' && hour < 20) { console.log('NAV mirror paused during Friday 20:00 to Sunday 20:00 America/New_York freeze.'); return; }
    const reference = await new ethers.Contract(MAINNET_FEED, ['function latestRoundData() view returns(uint80,int256,uint256,uint256,uint80)'], mainnet).latestRoundData();
    if (reference[1] <= 0n || reference[3] === 0n || reference[3] > BigInt(block.timestamp) || BigInt(block.timestamp) - reference[3] > 80n * 3600n) throw new Error('Invalid or stale actual source NAV.');
    const wallet = walletFromKey(config.privateKey, sepolia);
    const mirror = new ethers.Contract(mirrorAddress, ['function owner() view returns(address)', 'function keeper() view returns(address)', 'function update(int256,uint256)'], wallet);
    if ((await mirror.owner()).toLowerCase() !== wallet.address.toLowerCase() || (await mirror.keeper()).toLowerCase() !== wallet.address.toLowerCase()) throw new Error('Configured owner must own and maintain this mirrored feed.');
    console.log(`Source NAV timestamp: ${new Date(Number(reference[3]) * 1000).toISOString()}\nMirror: ${mirrorAddress}\nKeeper: ${wallet.address}`);
    if (!process.argv.includes('--apply')) { console.log('Read-only check. No transaction submitted.'); return; }
    releaseOwnerLease = acquireOwnerLease(DEFAULT_OWNER_FILE, wallet.address);
    const journal = new TransactionJournal(`.private/nav-journal-${mirrorAddress.toLowerCase()}.json`, sepolia, wallet, { chainId: 84532, owner: wallet.address, feed: mirrorAddress });
    await journal.send(`source-${reference[3]}`, await mirror.update.populateTransaction(reference[1], reference[3]), { sourceFeed: MAINNET_FEED, actualSourceTimestamp: String(reference[3]), sourceAnswer: String(reference[1]) });
  } finally { if (releaseOwnerLease) releaseOwnerLease(); sepolia.destroy(); mainnet.destroy(); }
}
if (require.main === module) main().catch(error => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
module.exports = { main };

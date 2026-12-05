// Deploy Agent CFO contracts to Base Sepolia via Hardhat + MetaMask key.
// Usage (Windows PowerShell, in the repo folder):
//   $env:DEPLOYER_KEY="0x..."   # export from MetaMask: Account details > Show private key
//   $env:T_NVDAC_ADDRESS="0x..." # from the B20 launchpad step
//   $env:KEEPER_ADDRESS="0x..."  # your address (runs the NAV keeper)
//   $env:AGENT_ADDRESS="0x..."   # your address (the agent wallet)
//   npx hardhat run scripts/deploy-hardhat.cjs --network baseSepolia
// Prints the 3 addresses — copy them into .env and into
// packages/config/src/testnet.ts. Never paste the key in chat.
const hre = require("hardhat");
async function main() {
  const tNvdac = process.env.T_NVDAC_ADDRESS;
  const keeper = process.env.KEEPER_ADDRESS;
  const agent = process.env.AGENT_ADDRESS;
  const testUsdc = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
  if (!tNvdac || !keeper || !agent) throw new Error("Set T_NVDAC_ADDRESS, KEEPER_ADDRESS, AGENT_ADDRESS first");
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deployer:", deployer.address);
  const Feed = await hre.ethers.getContractFactory("MirroredNavFeed");
  const feed = await Feed.deploy(keeper);
  await feed.waitForDeployment();
  console.log("MirroredNavFeed:", await feed.getAddress());
  const Hub = await hre.ethers.getContractFactory("TestLendingHub");
  const hub = await Hub.deploy(tNvdac, testUsdc, await feed.getAddress());
  await hub.waitForDeployment();
  console.log("TestLendingHub:", await hub.getAddress());
  const Policy = await hre.ethers.getContractFactory("AgentCFOPolicy");
  const policy = await Policy.deploy(agent);
  await policy.waitForDeployment();
  console.log("AgentCFOPolicy:", await policy.getAddress());
  console.log("Next: run the NAV keeper, then fund the hub with 100 test USDC.");
}
main().catch((e) => { console.error(e); process.exit(1); });

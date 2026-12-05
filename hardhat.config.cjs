// Agent CFO — Hardhat config (Windows-friendly, no Foundry needed)
// Run: npm install --save-dev hardhat @nomicfoundation/hardhat-ethers ethers
//      npx hardhat compile
//      npx hardhat run scripts/deploy-hardhat.cjs --network baseSepolia
// Env (in .env, on YOUR machine only, never in chat):
//   DEPLOYER_KEY, T_NVDAC_ADDRESS, KEEPER_ADDRESS, AGENT_ADDRESS
require("@nomicfoundation/hardhat-ethers");
require("dotenv").config();
const key = process.env.DEPLOYER_KEY || "";
module.exports = {
  solidity: "0.8.20",
  paths: { sources: "./contracts", tests: "./test", cache: "./cache", artifacts: "./artifacts" },
  networks: {
    baseSepolia: {
      url: process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
      chainId: 84532,
      accounts: key ? [key.startsWith("0x") ? key : "0x" + key] : [],
    },
  },
};

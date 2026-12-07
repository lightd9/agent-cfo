// Agent CFO — TESTNET config (Base Sepolia, chain 84532)
// This is now the DEFAULT network for the build.
//
// HYBRID MODEL — the pattern other Stocks Maxxing testnet entries use:
//  - Mainnet (8453) = READ-ONLY telemetry. Real NVDAc price / multiplier /
//    Chainlink NAV, $0, no funds move. See packages/config/src/addresses.ts
//  - Sepolia (84532) = LIVE execution. Real B20 test token, real x402,
//    real borrow/repay — all with test tokens that are not securities.
//
// Why hybrid? The real Coinbase NVDAc exists ONLY on Base mainnet.
// Base Sepolia does have the B20 token system itself, so this demo uses
// real B20 tokens created through Base's B20 factory precompile: same
// standard, 8 decimals, uiMultiplier, toUIAmount, pause and policy hooks.
// — BotHire Agent Stock Treasury, Stocks Maxxing, Track 2

export const TESTNET = {
  chainId: 84532,
  name: 'Base Sepolia',
  rpc: 'https://sepolia.base.org',
  explorer: 'https://sepolia.basescan.org',
  // Faucets:
  //  ETH: faucets.chain.link/base-sepolia, Alchemy, CDP, Superchain
  //  USDC: faucet.circle.com — 20 test USDC per address every 2 hours, no account

  // Circle test USDC on Base Sepolia — 6 decimals.
  // This is the USDC you use for x402 + the CFO. NOT the Aave faucet USDC.
  testUsdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',

  // B20 factory precompile — SAME address on mainnet + Sepolia.
  // B20 is a native precompile (the RPC may return a native code marker).
  // Use base-forge (not plain forge),
  // which registers the precompiles in the EVM.
  b20Factory: '0xB20f000000000000000000000000000000000000',
  activationRegistry: '0x8453000000000000000000000000000000000001',
  policyRegistry: '0x8453000000000000000000000000000000000002',
  b20CreatedTopic0:
    '0xfd9bf2730513a1709722ff379a0844dfd8f997d600693c2bcc659e188bbdba0d',

  // x402 — testnet is actually BETTER here.
  // Facilitator https://x402.org/facilitator supports exact/upto/batch on
  // eip155:84532. Set network to eip155:84532, pay with faucet USDC.
  // Mainnet payments require a separately verified integration and deployment.
  x402: {
    network: 'eip155:84532',
    facilitator: 'https://x402.org/facilitator',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  },

  // --- Aave on Sepolia: THE TRAP ---
  // Aave V3 Sepolia Pool exists: 0x8bAB6d1b75f19e9eD9fCe8b9BD338844fF79aE27
  // DataProvider: 0x3cB7B00B6C09B71998124196691e8bF2694De863
  // BUT it does NOT list tNVDAc (or any stock) as collateral, and its
  // test USDC is a DIFFERENT token:
  //   Aave faucet USDC: 0xba50Cd2A20f6DA35D788639E581bca8d0B5d4D5f
  //   Circle test USDC: 0x036CbD53842c5426634e7929541eC2318f3dCF7e
  // They are NOT interchangeable. Do not mix them.
  // So: do NOT borrow against tNVDAc on Aave V3 Sepolia — it will fail.
  // Instead we deploy TestLendingHub (contracts/TestLendingHub.sol) which
  // mirrors Aave V4 Equities Hub logic (70% max LTV, HF, interest, repay)
  // with test USDC liquidity funded by the deployer. The mainnet reference
  // scaffold in apps/agent/src/aave.ts is not a production execution adapter.
  aaveV3SepoliaPool: '0x8bAB6d1b75f19e9eD9fCe8b9BD338844fF79aE27',
  aaveFaucetUsdc: '0xba50Cd2A20f6DA35D788639E581bca8d0B5d4D5f', // DO NOT USE for CFO
} as const;

// --- Your tNVDAc — YOU deploy this, do not copy someone else's ---
// Create via B20 factory: variant 0 = ASSET, decimals 8, symbol tNVDAc,
// name "Test NVIDIA Corporation (test token, not a security)".
// Address is deterministic from (deployer, salt) and starts 0xb200...
// Historical deployments; the latest Solidity source requires a new deployment.
// Example pattern (BotHire, NOT yours):
//   tNVDAc 0xB200000000000000000000CD8Ba33afdDCE3A8B9
export const DEPLOYED_TESTNET = {
  tNvdac: '0xb2000000000000000000009b665e0de8a0508af3', // deployed Dec 5, 2026 by Konsa — verified: name Test NVIDIA Corporation, symbol tNVDAc, 8 dec, 10 minted
  mirroredNavFeed: '0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B', // deployed Dec 5, 2026 — verified: keeper + owner = 0xf6347195E5a52fd97394C0d61b8089430c10D6A6
  testLendingHub: '0xc298cFA0356f267a653B5e387A682bf2E50176Bb', // deployed Dec 5, 2026 — verified: collateral=tNVDAc, loanToken=Circle test USDC, priceFeed=MirroredNavFeed, owner=deployer
  agentCfoPolicy: '0x5bdE2833D064858738868E6147EC6340Cac14029', // deployed Dec 5, 2026 — verified: agent + owner = 0xf6347195E5a52fd97394C0d61b8089430c10D6A6
} as const;

// Mainnet NAV to mirror (live, read-only, Dec 5):
// NVDAc multiplier 1.0005379395763694, NAV $134.07948788, updated 2026-12-04T23:01:48Z
// The keeper copies this answer + timestamp to MirroredNavFeed on Sepolia.
// Weekend: keeper STOPS Fri 20:00 ET -> Sun 20:00 ET, feed holds last close —
// exactly like mainnet. The CFO must handle that freeze, not ignore it.
export const MAINNET_NAV_TO_MIRROR = {
  symbol: 'NVDAc',
  chainlinkFeedMainnet: '0x04689a41629776563E6822F76f2e57D148d28513',
} as const;

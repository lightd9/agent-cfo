// Agent CFO — verified addresses
// Checked 2026-12-05 against:
//  - Coinbase Tokenized Stocks API: https://api.coinbase.com/v1/tokenized-stocks
//    (list + /nav-feeds + /chains, live curl, no key)
//  - bgd-labs/aave-address-book AaveV4Base.sol (raw GitHub)
//  - Aave Labs 180-day report / Aave changelog: Equities Hub live 25 Sep 2026
//
// RULE: never paste a token by ticker. Always verify by address.
// NVDAc below was confirmed in all three sources with the same address.

export const BASE_CHAIN_ID = 8453;

export const ADDRESSES = {
  usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', // USDC, 6 decimals
  nvdac: '0xb20000000000000000000078ee7ce2fE4908108C', // NVDAc, 8 decimals
  // Other MAG7 collateral, verified via the same API call (2026-12-05):
  aaplc: '0xb200000000000000000000C2e324d24d7eEcd1fb',
  amznc: '0xb200000000000000000000d9192b6B456483C2E8',
  googlc: '0xb2000000000000000000002D0BA3164cc74f58B7',
  metac: '0xb2000000000000000000008bC8786B856E61707C',
  msftc: '0xB200000000000000000000Ab99cFa739E253872B',
  tslac: '0xb2000000000000000000001e800a7f5189430cD0',

  // Aave V4 — Base
  aaveEquitiesHub: '0xa4d5947Eb727A052bae69C593FfC84247EC9864E',
  aaveMag7Spoke: '0x17905Db0e4A3514467539956c084180616AE7B8D',
  aaveMag7SpokeOracle: '0xaBaf048fD7675Ea34a84332371ffd5D55E322A47',
  aaveEquitiesUsdcTokenizationSpoke:
    '0x7081CE7EB1282c53CF38EA9B622f6269cb8FeFDc',

  // Chainlink NAV / price feeds — from Tokenized Stocks API /nav-feeds
  // These are the SAME addresses as in AaveV4BaseSpokePriceFeeds.
  // NVDAc feed: 0x04689a41629776563E6822F76f2e57D148d28513
  chainlinkNvdacFeed: '0x04689a41629776563E6822F76f2e57D148d28513',
  chainlinkAaplcFeed: '0x787f13dEa48Db0897CbCDD985de77809D837F988',
  chainlinkGooglcFeed: '0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2',
  chainlinkTslacFeed: '0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4',
  chainlinkMetacFeed: '0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D',
  chainlinkMsftcFeed: '0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c',
  chainlinkAmzncFeed: '0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295',
  chainlinkUsdcFeed: '0xC7d0f8dCC1F860ca752054c59Ea82Ba2A5AaB50c',

  // B20 protocol contracts on Base (chain 8453), from /chains
  b20PolicyRegistry: '0x8453000000000000000000000000000000000002',
  b20TokenSupplyManager: '0xD1Ca4dAcdf3231011D175351f1f02D15C7c5664C',
  b20TokenFactory: '0x4bA3E29E254F25E94E61C4c9d67b37027331534D',
  b20OnchainRegistry: '0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD',
} as const;

// Live snapshot from the Tokenized Stocks API, 2026-12-05 ~13:00 UTC.
// DO NOT hard-code price/multiplier in production — fetch them live.
// Included here so the demo math is reproducible.
export const NVDAC_SNAPSHOT_2026_12_05 = {
  symbol: 'NVDAc',
  name: 'NVIDIA Corporation',
  isin: 'US67066G1040',
  adgmIsin: 'AE000A4AV8A0',
  decimals: 8,
  multiplier: 1.0005379395763694,
  navPriceUsd: 134.07948788, // Chainlink NAV / total-return value, NOT DEX price
  navPriceUpdatedAt: '2026-12-04T23:01:48Z',
  totalSupply: 79904.11706068,
  firstMintDate: '2026-08-12T12:40:59Z',
  // Aave V4 (DeFiLlama, 2026-12-05): max LTV 70%, ~$1.39m borrowable,
  // supply APY ~2.97%, borrow APY ~3.68%. VERIFY onchain via Hub.getAssetConfig
  // before moving real funds — caps / factors change via Risk Stewards.
  aaveMaxLtvBps_observed: 7000,
} as const;

// IMPORTANT — reserve IDs are NOT hard-coded here on purpose.
// Aave V4 Spokes take a uint256 reserveId, not a token address.
// Resolve it at startup with scripts/resolve-reserves.ts, which reads
// Hub.getAssetCount() / getAssetConfig() and matches by token address.
// If the resolver cannot match NVDAc + USDC, STOP — do not guess an id.
export const RESERVE_IDS = {
  nvdac: null as number | null, // resolved at runtime
  usdc: null as number | null, // resolved at runtime
} as const;

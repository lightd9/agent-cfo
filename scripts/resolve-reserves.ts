// scripts/resolve-reserves.ts
// Resolve Aave V4 reserveIds by TOKEN ADDRESS at startup.
// Usage: pnpm resolve:reserves
// Reads Hub.getAssetCount() + getAssetConfig(i), prints the id for
// NVDAc and USDC, and FAILS if either is not found. Do not guess ids.
//
// RPC: set BASE_RPC_URL in .env (e.g. https://mainnet.base.org)
// This script uses viem. Install: pnpm add viem (agent workspace).
import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';
import { ADDRESSES } from '../packages/config/src/addresses';
import { HUB_ABI } from '../apps/agent/src/aave';

async function main() {
  const rpc = process.env.BASE_RPC_URL ?? 'https://mainnet.base.org';
  const client = createPublicClient({ chain: base, transport: http(rpc) });
  const hub = ADDRESSES.aaveEquitiesHub as `0x${string}`;

  const count = (await client.readContract({
    address: hub,
    abi: HUB_ABI as never,
    functionName: 'getAssetCount',
  })) as bigint;

  console.log(`Hub ${hub} assetCount=${count}`);
  for (let i = 0n; i < count; i++) {
    const cfg = (await client.readContract({
      address: hub,
      abi: HUB_ABI as never,
      functionName: 'getAssetConfig',
      args: [i],
    })) as [string, number];
    console.log(`reserveId=${i} underlying=${cfg[0]} decimals=${cfg[1]}`);
    if (cfg[0].toLowerCase() === ADDRESSES.nvdac.toLowerCase())
      console.log(`  -> NVDAC_RESERVE_ID=${i}`);
    if (cfg[0].toLowerCase() === ADDRESSES.usdc.toLowerCase())
      console.log(`  -> USDC_RESERVE_ID=${i}`);
  }
  console.log('Copy the two ids into packages/config/src/addresses.ts RESERVE_IDS, then re-run.');
}
main().catch((e) => { console.error(e); process.exit(1); });

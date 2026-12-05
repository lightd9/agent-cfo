# Agent CFO — TESTNET deploy checklist (Base Sepolia, 84532)
# Do these in order. Nothing here needs real money.

## 0. Faucets (5 min)
- [ ] Base Sepolia ETH: faucets.chain.link/base-sepolia (or Alchemy / CDP faucet)
- [ ] Test USDC: faucet.circle.com -> Base Sepolia, 20 USDC / 2h
  - Circle test USDC: 0x036CbD53842c5426634e7929541eC2318f3dCF7e
  - DO NOT use Aave faucet USDC 0xba50Cd2A20f6DA35D788639E581bca8d0B5d4D5f for the CFO — different token
- [ ] Wallet on chain 84532, RPC https://sepolia.base.org, explorer https://sepolia.basescan.org

## 1. B20 test stock — tNVDAc (30 min)
- [ ] Install Base Foundry: base-foundryup --install v1.1.1 (plain forge cannot call B20 precompiles)
- [ ] Check Activation Registry 0x8453000000000000000000000000000000000001 — must read true
- [ ] Call B20 factory 0xB20f000000000000000000000000000000000000
      createB20(variant=0 ASSET, salt=keccak256("tNVDAc"+admin+timestamp),
      params=abi.encode(1, "Test NVIDIA Corporation", "tNVDAc", admin, 8),
      initCalls=[grant MINT_ROLE to admin])
- [ ] Record tNVDAc address from B20Created event (topic1). It starts 0xb200...
- [ ] Mint test supply to the agent wallet (e.g. 10 tNVDAc = ~$1,340 at NAV $134 — use 1.5 tNVDAc = ~$200 for the demo)
- [ ] Name it clearly: "Test NVIDIA Corporation (test token, not a security)"
- [ ] Fill DEPLOYED_TESTNET.tNvdac in packages/config/src/testnet.ts

## 2. Mirrored NAV feed (15 min)
- [ ] Deploy contracts/MirroredNavFeed.sol (keeper = your keeper wallet)
- [ ] Run scripts/mirror-nav-keeper.ts once — verify Sepolia updatedAt matches mainnet
- [ ] Fill DEPLOYED_TESTNET.mirroredNavFeed
- [ ] Keeper cron: every hour Mon-Fri ONLY. Stop Fri 20:00 ET -> Sun 20:00 ET (freeze test)

## 3. Test lending hub (20 min)
- [ ] Deploy contracts/TestLendingHub.sol (tNVDAc, Circle test USDC, MirroredNavFeed)
- [ ] Fund it: transfer 100 test USDC to the hub (deployer liquidity — enough for the $60-80 demo borrows; the $500 figure is the policy max-borrow cap, not the liquidity needed)
- [ ] Fill DEPLOYED_TESTNET.testLendingHub

## 4. Policy contract (10 min)
- [ ] Deploy contracts/AgentCFOPolicy.sol (agent = agent wallet)
- [ ] Fill DEPLOYED_TESTNET.agentCfoPolicy

## 5. x402 on Sepolia (30 min)
- [ ] Server network eip155:84532, facilitator https://x402.org/facilitator
- [ ] Asset = Circle test USDC 0x036CbD53842c5426634e7929541eC2318f3dCF7e
- [ ] Test: pay $5 test USDC from a second wallet, get the brief

## 6. Full demo run (record it)
- [ ] $200 tNVDAc (1.5 tNVDAc at ~$134) -> borrow $80 test USDC (40% LTV)
- [ ] Pay $12 compute, reserve untouched
- [ ] $10 revenue -> $5 reserve / $3 repay / $2 buy tNVDAc
- [ ] Simulate -15%: LTV 47%, auto-repay, spend paused
- [ ] Friday freeze: keeper stopped, feed stale, agent de-risks to 30%, no new borrows
- [ ] All tx hashes on sepolia.basescan.org — put them in the Loom + form

## 7. What to say in the submission (honesty = points)
- "Live on Base Sepolia with real B20 tNVDAc, mirrored mainnet NAV, and a test lending hub
   mirroring Aave V4 Equities Hub (70% max LTV). Mainnet addresses in the README are the
   production swap — one adapter change. Testnet submissions are not judged less favourably
   per the Official Rules. Test tokens are not securities."

## Windows path (MetaMask + Node, no Forge) — added Dec 5
If you are on Windows with MetaMask and Node, use Hardhat instead of Foundry:
1. Download the repo zip to your Windows machine, unzip, open PowerShell in that folder.
2. `npm install` (installs Hardhat 2 + ethers + OpenZeppelin — tested: `npx hardhat compile` = 4 Solidity files OK).
3. Create tNVDAc in your browser (no code): go to blueagent.dev/app/b20, connect MetaMask, select **Base Sepolia**, Asset variant, name `Test NVIDIA Corporation`, symbol `tNVDAc`, decimals `8`, initial supply `10` (minted to your wallet). The page checks the Activation Registry first and shows the token address after deploy. Record it — it starts `0xb200...`.
   Alternative launcher: pinggm.com/launch-base-b20-token (same factory, no fee).
4. In MetaMask: Account details > Show private key — copy it into a `.env` file in the repo folder on YOUR machine only. Never send it to anyone, never paste it in chat.
5. In PowerShell (same folder):
   ```
   $env:DEPLOYER_KEY="0x..."
   $env:T_NVDAC_ADDRESS="0x..."   # from step 3
   $env:KEEPER_ADDRESS="0x..."    # your address 0xf6347195E5a52fd97394C0d61b8089430c10D6A6
   $env:AGENT_ADDRESS="0x..."     # same address
   npm run deploy:sepolia
   ```
6. Copy the 3 printed addresses into `.env` (T_NVDAC_ADDRESS, TEST_LENDING_HUB_ADDRESS, MIRRORED_NAV_FEED_ADDRESS, AGENT_CFO_POLICY_ADDRESS) and into packages/config/src/testnet.ts.
7. Fund the hub: send 20 test USDC (what you have now) to the TestLendingHub address from MetaMask, then top up to 100 as you claim more from faucet.circle.com.

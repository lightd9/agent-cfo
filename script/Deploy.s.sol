// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../contracts/MirroredNavFeed.sol";
import "../contracts/TestLendingHub.sol";
import "../contracts/AgentCFOPolicy.sol";
import "../contracts/TestStockDesk.sol";

/// @notice Deploy Agent CFO testnet contracts to Base Sepolia.
/// Usage (from ~/workspace/agent-cfo):
///   export DEPLOYER_KEY=0x...          # fresh testnet wallet only, never in chat
///   export T_NVDAC_ADDRESS=0x...       # from the B20 factory step, docs/TESTNET_DEPLOY.md step 1
///   export KEEPER_ADDRESS=0x...        # wallet that runs scripts/mirror-nav-keeper.ts
///   export AGENT_ADDRESS=0x...         # agent wallet that borrows/spends
///   forge script script/Deploy.s.sol --rpc-url https://sepolia.base.org --broadcast
/// The script prints the four addresses — copy them into .env.
/// No mainnet, no real funds. Test USDC liquidity is funded separately
/// by calling TestLendingHub.fundLiquidity(100_000000) after deploy.
contract Deploy is Script {
    function run() external {
        address tNvdac = vm.envAddress("T_NVDAC_ADDRESS");
        address keeper = vm.envAddress("KEEPER_ADDRESS");
        address agent = vm.envAddress("AGENT_ADDRESS");
        address testUsdc = 0x036CbD53842c5426634e7929541eC2318f3dCF7e; // Circle test USDC, Sepolia

        vm.startBroadcast();
        MirroredNavFeed feed = new MirroredNavFeed(keeper);
        TestLendingHub hub = new TestLendingHub(tNvdac, testUsdc, address(feed));
        AgentCFOPolicy policy = new AgentCFOPolicy(agent);
        TestStockDesk desk = new TestStockDesk(tNvdac, testUsdc, address(feed));
        vm.stopBroadcast();

        console.log("MirroredNavFeed:", address(feed));
        console.log("TestLendingHub:", address(hub));
        console.log("AgentCFOPolicy:", address(policy));
        console.log("TestStockDesk:", address(desk));
        console.log("Next: run scripts/mirror-nav-keeper.ts, fund hub liquidity, and separately transfer chosen tNVDAc inventory to TestStockDesk.");
    }
}

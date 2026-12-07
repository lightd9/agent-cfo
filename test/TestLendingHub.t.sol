// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {TestLendingHub} from "../contracts/TestLendingHub.sol";
import {MirroredNavFeed} from "../contracts/MirroredNavFeed.sol";

/// @notice Minimal mintable ERC20 used as a stand-in for the B20 tNVDAc
/// (8 decimals) and Circle test USDC (6 decimals) on Base Sepolia.
/// Real tNVDAc is a B20 precompile token, not an ERC20 contract — the
/// hub only uses transfer/transferFrom/balanceOf, so an ERC20 mock is a
/// faithful stand-in for these tests.
contract MockERC20 is ERC20 {
    uint8 private _decimals;
    uint256 public uiMultiplier = 1e18;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract TestLendingHubTest is Test {
    // NAV $134.08, 8 decimals (live mainnet NVDAc NAV, Dec 5 2026)
    int256 constant NAV = 13_408_000_000;
    // 1.49 tNVDAc (8 dec) * $134.08 = ~$199.78 of collateral
    uint256 constant COLLATERAL_RAW = 149_000_000;
    // Collateral value in USDC, 6 dec: 149_000_000 * 13_408_000_000 / 1e8 / 100
    uint256 constant COLLATERAL_USDC = 199_779_200;

    MockERC20 tnvdac;
    MockERC20 usdc;
    MirroredNavFeed feed;
    TestLendingHub hub;

    function setUp() public {
        tnvdac = new MockERC20("Test NVIDIA Corporation", "tNVDAc", 8);
        usdc = new MockERC20("Test USDC", "USDC", 6);
        // This test contract is both owner and keeper of the feed.
        feed = new MirroredNavFeed(address(this));
        feed.update(NAV, block.timestamp);
        hub = new TestLendingHub(address(tnvdac), address(usdc), address(feed));

        tnvdac.mint(address(this), 10e8); // 10 tNVDAc
        usdc.mint(address(this), 1_000_000_000); // $1,000 test USDC
        tnvdac.approve(address(hub), type(uint256).max);
        usdc.approve(address(hub), type(uint256).max);
        hub.fundLiquidity(500_000_000); // $500 test USDC liquidity
    }

    function _supply() internal {
        hub.supply(COLLATERAL_RAW);
    }

    // --- Collateral pricing ---

    function testSupplyValuesCollateralAtNav() public {
        _supply();
        assertEq(hub.collateralValueUsdc(address(this)), COLLATERAL_USDC);
    }

    // --- Borrowing ---

    function testBorrow60OkAt30PctLtv() public {
        _supply();
        hub.borrow(60_000_000);
        assertEq(hub.debtWithInterest(address(this)), 60_000_000);
        assertEq(hub.ltvBps(address(this)), 3003); // 60 / 199.7792 = 30.03%
        assertApproxEqAbs(hub.healthFactor(address(this)), 2_330_757_000_000_000_000, 1e15);
    }

    function testBorrow80OkAt40PctLtv() public {
        _supply();
        hub.borrow(80_000_000);
        assertEq(hub.ltvBps(address(this)), 4004); // 80 / 199.7792 = 40.04%
    }

    function testBorrowOver70PctReverts() public {
        _supply();
        hub.borrow(60_000_000);
        // $60 + $80 = $140 debt on $199.78 collateral = 70.07% > 70% max
        vm.expectRevert(bytes("exceeds 70% max LTV"));
        hub.borrow(80_000_000);
    }

    function testBorrowAt70PctBoundary() public {
        _supply();
        hub.borrow(139_000_000); // 69.57% — just under the cap, ok
        assertEq(hub.ltvBps(address(this)), 6957);
        vm.expectRevert(bytes("exceeds 70% max LTV"));
        hub.borrow(1_000_000); // total $140 = 70.07% — reverts
    }

    function testBorrowWithoutCollateralReverts() public {
        vm.expectRevert(bytes("no collateral"));
        hub.borrow(1_000_000);
    }

    // --- Repayment ---

    function testRepayReducesDebt() public {
        _supply();
        hub.borrow(60_000_000);
        hub.repay(20_000_000);
        assertEq(hub.debtWithInterest(address(this)), 40_000_000);
    }

    function testRepayNeverOvercharges() public {
        _supply();
        hub.borrow(60_000_000);
        uint256 before = usdc.balanceOf(address(this));
        hub.repay(100_000_000); // ask to repay $100 on $60 of debt
        assertEq(hub.debtWithInterest(address(this)), 0);
        // Only the $60 owed was pulled, not the $100 requested (bug fix).
        assertEq(before - usdc.balanceOf(address(this)), 60_000_000);
    }

    function testRepayWithNoDebtReverts() public {
        vm.expectRevert(bytes("no debt"));
        hub.repay(1_000_000);
    }

    // --- Interest ---

    function testInterestAccruesOver30Days() public {
        _supply();
        hub.borrow(60_000_000);
        vm.warp(block.timestamp + 30 days);
        // interest = 60e6 * 400 * 30d / (10000 * 365d) = 197,260
        assertEq(hub.debtWithInterest(address(this)), 60_197_260);
    }

    function testInterestAccruesOverOneYear() public {
        _supply();
        hub.borrow(60_000_000);
        vm.warp(block.timestamp + 365 days);
        assertEq(hub.debtWithInterest(address(this)), 62_400_000); // +4% APR
    }

    // --- Stale feed ---

    function testStaleFeedPriceReverts() public {
        vm.warp(block.timestamp + 81 hours);
        vm.expectRevert(bytes("stale feed"));
        hub.price();
    }

    function testStaleFeedSupplyReverts() public {
        vm.warp(block.timestamp + 81 hours);
        vm.expectRevert(bytes("stale feed"));
        hub.supply(COLLATERAL_RAW);
    }

    function testFeedFreshAtExactly80Hours() public {
        vm.warp(block.timestamp + 80 hours);
        assertEq(hub.price(), uint256(NAV)); // boundary: <= 80h is still fresh
    }

    // --- MirroredNavFeed access control ---

    function testFeedUpdateOnlyKeeperOrOwner() public {
        address attacker = address(0xBEEF);
        vm.prank(attacker);
        vm.expectRevert(bytes("only keeper"));
        feed.update(14_000_000_000, block.timestamp);

        // Keeper (this test contract) can update.
        feed.update(14_000_000_000, block.timestamp);
        assertEq(feed.answer(), 14_000_000_000);
    }

    function testFeedSetKeeperOnlyOwner() public {
        vm.prank(address(0xBEEF));
        vm.expectRevert(bytes("only owner"));
        feed.setKeeper(address(0xBEEF));
    }

    // --- Withdrawals ---

    function testWithdrawAllWithDebtReverts() public {
        _supply();
        hub.borrow(60_000_000);
        vm.expectRevert(bytes("would breach LTV"));
        hub.withdraw(COLLATERAL_RAW); // remaining value $0 with debt — was a panic
    }

    function testWithdrawPartialBreachReverts() public {
        _supply();
        hub.borrow(60_000_000);
        // Leave 0.49 tNVDAc = $65.70 collateral vs $60 debt = 91% LTV
        vm.expectRevert(bytes("would breach LTV"));
        hub.withdraw(100_000_000);
    }

    function testWithdrawKeepsLtvOk() public {
        _supply();
        hub.borrow(60_000_000);
        // Leave 1.29 tNVDAc = $172.97 collateral vs $60 debt = 34.7% LTV
        hub.withdraw(20_000_000);
        assertEq(tnvdac.balanceOf(address(this)), 10e8 - COLLATERAL_RAW + 20_000_000);
    }

    function testWithdrawAllWithoutDebtOk() public {
        _supply();
        hub.withdraw(COLLATERAL_RAW);
        assertEq(tnvdac.balanceOf(address(this)), 10e8);
    }
}

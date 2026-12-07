// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title TestLendingHub
/// @notice TESTNET ONLY — Base Sepolia. Mirrors Aave V4 Equities Hub logic
/// for the Agent CFO demo, because Aave V4 Equities Hub does NOT exist on
/// Sepolia, and Aave V3 Sepolia does NOT list tNVDAc as collateral.
/// DO NOT present this as Aave. Present it as what it is: a test lending
/// hub with the SAME rules (70% max LTV, health factor, interest, repay),
/// funded with Circle test USDC, so the CFO logic can be proven end-to-end.
/// Mainnet swap: replace this adapter with the MAG7 Spoke
/// (0x17905Db0e4A3514467539956c084180616AE7B8D) — policy numbers unchanged.
///
/// Rules mirrored from Aave:
///  - Collateral: tNVDAc (B20, 8 dec). Price from MirroredNavFeed.
///  - Loan: test USDC (6 dec). Max LTV 70% (7000 bps).
///  - Agent policy is stricter: 40% max, warn 50%, auto-repay 60%.
///  - Interest: simple, 4% APR for the demo (Aave observed ~3.68%).
///    Accrues per second on debt. Repay must cover interest first.
contract TestLendingHub {
    using SafeERC20 for IERC20;

    IERC20 public immutable collateral; // tNVDAc
    IERC20 public immutable loanToken; // test USDC
    address public immutable priceFeed; // MirroredNavFeed (AggregatorV3-like)
    address public owner;

    uint256 public constant MAX_LTV_BPS = 7000;
    uint256 public constant APR_BPS = 400; // 4% APR, demo only
    uint256 public constant SECONDS_PER_YEAR = 365 days;

    struct Position {
        uint256 collateralRaw; // tNVDAc raw units (8 dec)
        uint256 debt; // USDC, 6 dec, includes accrued interest at last update
        uint256 lastAccrued;
    }
    mapping(address => Position) public positions;

    event Supplied(address indexed user, uint256 amount);
    event Borrowed(address indexed user, uint256 amount, uint256 ltvBps);
    event Repaid(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);

    constructor(address _collateral, address _loanToken, address _priceFeed) {
        collateral = IERC20(_collateral);
        loanToken = IERC20(_loanToken);
        priceFeed = _priceFeed;
        owner = msg.sender;
    }

    /// @notice Fund the hub with test USDC liquidity (deployer only, testnet).
    function fundLiquidity(uint256 amount) external {
        require(msg.sender == owner, "not owner");
        loanToken.safeTransferFrom(msg.sender, address(this), amount);
    }

    function price() public view returns (uint256) {
        // MirroredNavFeed.latestRoundData() -> (,,answer,,updatedAt)
        ( , int256 answer, , uint256 updatedAt, ) = IAggregator(priceFeed).latestRoundData();
        require(answer > 0, "bad price");
        // Stale >80h fails — covers a long weekend, same rule as BotHire.
        require(updatedAt != 0 && updatedAt <= block.timestamp, "invalid timestamp");
        require(block.timestamp - updatedAt <= 80 hours, "stale feed");
        return uint256(answer); // 8 decimals, USD
    }

    function collateralValueUsdc(address user) public view returns (uint256) {
        return _collateralValueUsdc(positions[user].collateralRaw);
    }

    function _collateralValueUsdc(uint256 raw) internal view returns (uint256) {
        // Convert B20 raw units through uiMultiplier before applying the USD NAV.
        uint256 uiMultiplier = IB20(address(collateral)).uiMultiplier(); // 1e18 = 1.0x
        uint256 uiRaw = (raw * uiMultiplier) / 1e18;
        return (uiRaw * price()) / 1e8 / 100; // 8dec -> 6dec: /100
    }

    function debtWithInterest(address user) public view returns (uint256) {
        Position memory p = positions[user];
        if (p.debt == 0) return 0;
        uint256 elapsed = block.timestamp - p.lastAccrued;
        uint256 interest = (p.debt * APR_BPS * elapsed) / (10000 * SECONDS_PER_YEAR);
        return p.debt + interest;
    }

    function ltvBps(address user) public view returns (uint256) {
        uint256 value = collateralValueUsdc(user);
        if (value == 0) return debtWithInterest(user) == 0 ? 0 : type(uint256).max;
        return (debtWithInterest(user) * 10000) / value;
    }

    function healthFactor(address user) public view returns (uint256) {
        // HF = collateral * 0.70 / debt, scaled 1e18. HF < 1e18 = liquidatable.
        uint256 debt = debtWithInterest(user);
        if (debt == 0) return type(uint256).max;
        return (collateralValueUsdc(user) * 7000 * 1e18) / (10000 * debt);
    }

    function supply(uint256 amount) external {
        require(amount > 0, "zero amount");
        // FIX: do not accept collateral at a stale price. price() reverts
        // if the feed is bad or >80h stale, before any tokens move.
        price();
        collateral.safeTransferFrom(msg.sender, address(this), amount);
        positions[msg.sender].collateralRaw += amount;
        emit Supplied(msg.sender, amount);
    }

    function borrow(uint256 amount) external {
        require(amount > 0, "zero amount");
        _accrue(msg.sender);
        uint256 value = collateralValueUsdc(msg.sender);
        uint256 newDebt = positions[msg.sender].debt + amount;
        require(value > 0, "no collateral");
        require(newDebt * 10000 <= value * MAX_LTV_BPS, "exceeds 70% max LTV");
        require(loanToken.balanceOf(address(this)) >= amount, "no liquidity");
        positions[msg.sender].debt = newDebt;
        positions[msg.sender].lastAccrued = block.timestamp;
        loanToken.safeTransfer(msg.sender, amount);
        emit Borrowed(msg.sender, amount, ltvBps(msg.sender));
    }

    function repay(uint256 amount) external {
        _accrue(msg.sender);
        uint256 debt = positions[msg.sender].debt;
        // FIX: never take more USDC than is actually owed. Previously the
        // contract pulled the full requested `amount` even when debt was
        // smaller, overcharging the borrower.
        uint256 actual = amount > debt ? debt : amount;
        require(actual > 0, "no debt");
        loanToken.safeTransferFrom(msg.sender, address(this), actual);
        positions[msg.sender].debt = debt - actual;
        positions[msg.sender].lastAccrued = block.timestamp;
        emit Repaid(msg.sender, actual);
    }

    function withdraw(uint256 amount) external {
        _accrue(msg.sender);
        require(amount <= positions[msg.sender].collateralRaw, "insufficient collateral");
        // Cannot withdraw below what is needed to keep LTV <= 70%
        uint256 remaining = positions[msg.sender].collateralRaw - amount;
        uint256 debt = positions[msg.sender].debt;
        if (debt > 0) {
            uint256 remainingValue = _collateralValueUsdc(remaining);
            // FIX: withdrawing ALL collateral while debt > 0 made
            // remainingValue == 0 and the division below reverted with a
            // panic (division by zero) instead of a clean error.
            require(remainingValue > 0, "would breach LTV");
            require(debt * 10000 <= remainingValue * MAX_LTV_BPS, "would breach LTV");
        }
        positions[msg.sender].collateralRaw = remaining;
        collateral.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function _accrue(address user) internal {
        positions[user].debt = debtWithInterest(user);
        positions[user].lastAccrued = block.timestamp;
    }
}

interface IAggregator {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

interface IB20 {
    function uiMultiplier() external view returns (uint256);
}

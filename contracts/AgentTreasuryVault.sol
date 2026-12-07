// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./MarketSchedule.sol";

/// @title AgentTreasuryVault
/// @notice Base Sepolia custody boundary for an untrusted operator key. All
/// collateral, debt and purchased stock belong to this vault. The operator has
/// no token transfer, approval, collateral withdrawal or arbitrary-call method.
/// The owner's finite stock allowance is NOT evidence of earned x402 revenue.
contract AgentTreasuryVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public immutable owner;
    address public operator;
    ITreasuryHub public immutable hub;
    ITreasuryDesk public immutable desk;
    IERC20 public immutable collateral;
    IERC20 public immutable loanToken;

    uint256 public constant HARD_MAX_LTV_BPS = 4000;
    uint256 public constant HARD_MAX_BORROW_USDC = 500 * 1e6;
    uint256 public constant MIN_RESERVE_USDC = 20 * 1e6;
    uint256 public constant HARD_DAILY_STOCK_CAP_USDC = 20 * 1e6;
    uint256 public constant MAX_BORROW_FEED_AGE = 24 hours;
    uint256 public maxAgentLtvBps = HARD_MAX_LTV_BPS;
    uint256 public maxBorrowUsdc = HARD_MAX_BORROW_USDC;
    uint256 public operatingReserveFloorUsdc = MIN_RESERVE_USDC;
    uint256 public maxStockBuyUsdc = 12 * 1e6;
    uint256 public dailyStockBuyCapUsdc = HARD_DAILY_STOCK_CAP_USDC;
    uint256 public stockBudgetUsdc;
    bool public borrowPaused;
    uint256 public stockSpendDay;
    uint256 public stockSpentTodayUsdc;

    event OperatorSet(address indexed operator);
    event MandateUpdated(uint256 maxLtvBps, uint256 maxBorrowUsdc, uint256 reserveFloorUsdc, uint256 maxStockBuyUsdc, uint256 dailyStockCapUsdc);
    event BorrowPaused(bool paused);
    event StockBudgetSet(uint256 budgetUsdc);
    event Borrowed(uint256 amount);
    event Supplied(uint256 amount);
    event Repaid(uint256 amount);
    event StockPurchased(uint256 usdcIn, uint256 stockOut);
    event OwnerWithdrawal(address indexed token, address indexed recipient, uint256 amount);

    modifier onlyOwner() { require(msg.sender == owner, "only owner"); _; }
    modifier onlyOperator() { require(msg.sender == operator, "only operator"); _; }

    constructor(address operator_, address hub_, address desk_) {
        require(block.chainid == 84532, "Base Sepolia only");
        require(operator_ != address(0) && operator_ != msg.sender, "distinct operator required");
        require(hub_.code.length > 0 && desk_.code.length > 0, "invalid adapters");
        owner = msg.sender;
        operator = operator_;
        hub = ITreasuryHub(hub_);
        desk = ITreasuryDesk(desk_);
        address stock = hub.collateral();
        address usdc = hub.loanToken();
        require(stock == desk.stock() && usdc == desk.usdc() && hub.priceFeed() == desk.priceFeed(), "adapter mismatch");
        // B20 stock is a native precompile and legitimately has no EVM bytecode.
        // Validate its callable metadata rather than excluding native assets.
        require(stock != usdc && usdc.code.length > 0, "invalid assets");
        require(IERC20Metadata(stock).decimals() == 8 && IERC20Metadata(usdc).decimals() == 6, "asset decimals");
        collateral = IERC20(stock);
        loanToken = IERC20(usdc);
        emit OperatorSet(operator_);
    }

    function setOperator(address next) external onlyOwner {
        require(next != owner && next != address(this), "distinct operator required");
        operator = next; // Zero revokes operator access.
        emit OperatorSet(next);
    }

    function setMandate(uint256 maxLtv, uint256 maxBorrow, uint256 reserveFloor, uint256 maxBuy, uint256 dailyBuy)
        external onlyOwner
    {
        require(maxLtv > 0 && maxLtv <= HARD_MAX_LTV_BPS && maxBorrow <= HARD_MAX_BORROW_USDC, "credit ceiling");
        require(reserveFloor >= MIN_RESERVE_USDC, "reserve floor");
        require(maxBuy <= dailyBuy && dailyBuy <= HARD_DAILY_STOCK_CAP_USDC, "stock ceiling");
        maxAgentLtvBps = maxLtv;
        maxBorrowUsdc = maxBorrow;
        operatingReserveFloorUsdc = reserveFloor;
        maxStockBuyUsdc = maxBuy;
        dailyStockBuyCapUsdc = dailyBuy;
        emit MandateUpdated(maxLtv, maxBorrow, reserveFloor, maxBuy, dailyBuy);
    }

    function setBorrowPaused(bool paused) external onlyOwner {
        borrowPaused = paused;
        emit BorrowPaused(paused);
    }

    /// @notice Owner-authorized allowance against funds in the vault; direct
    /// deposits and borrow proceeds never replenish it automatically.
    function setStockBudget(uint256 amount) external onlyOwner {
        stockBudgetUsdc = amount;
        emit StockBudgetSet(amount);
    }

    function canBorrow(uint256 amount) public view returns (bool) {
        if (amount == 0 || borrowPaused || MarketSchedule.isDeriskWindow(block.timestamp)) return false;
        uint256 debt = hub.debtWithInterest(address(this));
        if (amount > maxBorrowUsdc || debt > maxBorrowUsdc - amount) return false;
        (, int256 answer,, uint256 updatedAt,) = ITreasuryFeed(hub.priceFeed()).latestRoundData();
        // Reopening the calendar alone does not make Friday's frozen NAV
        // fresh. A keeper must deliver a recent source round before borrowing.
        if (answer <= 0 || updatedAt == 0 || updatedAt > block.timestamp || block.timestamp - updatedAt > MAX_BORROW_FEED_AGE) return false;
        // Hub valuation also validates feed age, timestamp, and positive NAV.
        uint256 value = hub.collateralValueUsdc(address(this));
        return value > 0 && (debt + amount) * 10000 <= value * maxAgentLtvBps;
    }

    function supply(uint256 amount) external onlyOperator nonReentrant {
        require(amount > 0, "zero amount");
        collateral.forceApprove(address(hub), amount);
        hub.supply(amount);
        collateral.forceApprove(address(hub), 0);
        emit Supplied(amount);
    }

    function borrow(uint256 amount) external onlyOperator nonReentrant {
        require(canBorrow(amount), "borrow mandate");
        hub.borrow(amount);
        // No recipient parameter: borrowed USDC stays inside the vault.
        emit Borrowed(amount);
    }

    function repay(uint256 amount) external onlyOperator nonReentrant {
        require(amount > 0, "zero amount");
        uint256 beforeBalance = loanToken.balanceOf(address(this));
        loanToken.forceApprove(address(hub), amount);
        hub.repay(amount);
        loanToken.forceApprove(address(hub), 0);
        emit Repaid(beforeBalance - loanToken.balanceOf(address(this)));
    }

    function buyStock(uint256 amount, uint256 minStockOut, uint256 deadline)
        external onlyOperator nonReentrant returns (uint256 stockOut)
    {
        require(amount > 0 && amount <= maxStockBuyUsdc && amount <= stockBudgetUsdc, "stock budget");
        uint256 today = block.timestamp / 1 days;
        if (stockSpendDay != today) { stockSpendDay = today; stockSpentTodayUsdc = 0; }
        require(stockSpentTodayUsdc + amount <= dailyStockBuyCapUsdc, "daily stock cap");
        uint256 balance = loanToken.balanceOf(address(this));
        require(balance >= amount && balance - amount >= operatingReserveFloorUsdc, "protected reserve");
        stockBudgetUsdc -= amount;
        stockSpentTodayUsdc += amount;
        loanToken.forceApprove(address(desk), amount);
        stockOut = desk.buyWithLimits(amount, address(this), minStockOut, deadline);
        loanToken.forceApprove(address(desk), 0);
        emit StockPurchased(amount, stockOut);
    }

    /// @notice Owner custody recovery; collateral still obeys hub solvency.
    function withdrawCollateral(uint256 amount, address recipient) external onlyOwner nonReentrant {
        require(recipient != address(0), "zero recipient");
        hub.withdraw(amount);
        collateral.safeTransfer(recipient, amount);
        emit OwnerWithdrawal(address(collateral), recipient, amount);
    }

    function withdrawToken(address token, uint256 amount, address recipient) external onlyOwner nonReentrant {
        require(recipient != address(0), "zero recipient");
        IERC20(token).safeTransfer(recipient, amount);
        emit OwnerWithdrawal(token, recipient, amount);
    }
}

interface ITreasuryHub {
    function collateral() external view returns (address);
    function loanToken() external view returns (address);
    function priceFeed() external view returns (address);
    function collateralValueUsdc(address user) external view returns (uint256);
    function debtWithInterest(address user) external view returns (uint256);
    function supply(uint256 amount) external;
    function borrow(uint256 amount) external;
    function repay(uint256 amount) external;
    function withdraw(uint256 amount) external;
}

interface ITreasuryDesk {
    function stock() external view returns (address);
    function usdc() external view returns (address);
    function priceFeed() external view returns (address);
    function buyWithLimits(uint256 amount, address recipient, uint256 minimum, uint256 deadline) external returns (uint256);
}

interface ITreasuryFeed {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

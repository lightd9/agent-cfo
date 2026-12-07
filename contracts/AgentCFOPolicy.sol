// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AgentCFOPolicy
/// @notice Legacy policy metadata/advisory checks. This contract does not hold
/// assets and cannot constrain an EOA's direct hub/token calls. Actual operator
/// enforcement requires AgentTreasuryVault custody; deploying this alone does
/// not enforce the mandate. Only the owner can change this metadata.
contract AgentCFOPolicy {
    address public owner;
    address public agent;

    uint256 public maxAgentLtvBps = 4000; // 40%
    uint256 public warnLtvBps = 5000;
    uint256 public autoRepayLtvBps = 6000;
    uint256 public weekendTargetLtvBps = 3000;
    uint256 public maxBorrowUsdc = 500 * 1e6; // USDC 6 decimals
    uint256 public operatingReserveFloorUsdc = 20 * 1e6;
    uint256 public dailySpendCapUsdc = 20 * 1e6;

    // revenue split, bps: reserve / repay / buy stock = 50 / 30 / 20
    uint256 public splitReserveBps = 5000;
    uint256 public splitRepayBps = 3000;
    uint256 public splitBuyStockBps = 2000;

    bool public weekendBorrowPaused = false;

    event PolicyUpdated(address indexed by);
    event AgentSet(address indexed agent);
    event WeekendBorrowPaused(bool paused);

    modifier onlyOwner() {
        require(msg.sender == owner, "only owner");
        _;
    }

    constructor(address _agent) {
        owner = msg.sender;
        agent = _agent;
    }

    function setAgent(address _agent) external onlyOwner {
        agent = _agent;
        emit AgentSet(_agent);
    }

    function setLimits(
        uint256 _maxAgentLtvBps,
        uint256 _warnLtvBps,
        uint256 _autoRepayLtvBps,
        uint256 _weekendTargetLtvBps,
        uint256 _maxBorrowUsdc
    ) external onlyOwner {
        require(_maxAgentLtvBps < _warnLtvBps, "max < warn");
        require(_maxAgentLtvBps > 0 && _weekendTargetLtvBps <= _maxAgentLtvBps, "bad target");
        require(_warnLtvBps < _autoRepayLtvBps, "warn < auto");
        require(_autoRepayLtvBps < 7000, "auto < aave max 70%");
        maxAgentLtvBps = _maxAgentLtvBps;
        warnLtvBps = _warnLtvBps;
        autoRepayLtvBps = _autoRepayLtvBps;
        weekendTargetLtvBps = _weekendTargetLtvBps;
        maxBorrowUsdc = _maxBorrowUsdc;
        emit PolicyUpdated(msg.sender);
    }

    function setWeekendBorrowPaused(bool paused) external onlyOwner {
        weekendBorrowPaused = paused;
        emit WeekendBorrowPaused(paused);
    }

    /// @notice Legacy advisory check; caller-supplied values are not proof of
    /// the position or its projected LTV. Never use as a custody boundary.
    function canBorrow(uint256 currentLtvBps, uint256 newDebtUsdc, uint256 totalDebtUsdc) external view returns (bool) {
        if (weekendBorrowPaused) return false;
        if (currentLtvBps >= maxAgentLtvBps) return false;
        if (totalDebtUsdc + newDebtUsdc > maxBorrowUsdc) return false;
        return true;
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title TestStockDesk
/// @notice Base Sepolia-only inventory desk for buying test B20 shares with
///         Circle test USDC at the mirrored NAV. It is not a production DEX.
contract TestStockDesk {
    using SafeERC20 for IERC20;

    IERC20 public immutable stock;
    IERC20 public immutable usdc;
    address public immutable priceFeed;
    address public immutable owner;
    uint256 public constant MAX_FEED_AGE = 80 hours;

    event Purchased(address indexed buyer, address indexed recipient, uint256 usdcIn, uint256 stockOut, uint256 navPrice);

    constructor(address stock_, address usdc_, address feed_) {
        require(stock_ != address(0) && usdc_ != address(0) && feed_ != address(0), "zero address");
        stock = IERC20(stock_);
        usdc = IERC20(usdc_);
        priceFeed = feed_;
        owner = msg.sender;
    }

    function navPrice() public view returns (uint256 answer) {
        (, int256 signedAnswer,, uint256 updatedAt,) = IAggregator(priceFeed).latestRoundData();
        require(signedAnswer > 0, "bad price");
        require(updatedAt != 0 && updatedAt <= block.timestamp, "invalid timestamp");
        require(block.timestamp - updatedAt <= MAX_FEED_AGE, "stale feed");
        return uint256(signedAnswer); // USD, 8 decimals
    }

    /// @param usdcAmount USDC raw units (6 decimals).
    /// @param recipient Wallet receiving B20 raw units (8 decimals).
    function buy(uint256 usdcAmount, address recipient) external returns (uint256 stockAmount) {
        // Explicit compatibility for manual owner tooling only. Operators and
        // public buyers must bind their order to a minimum output and expiry.
        require(msg.sender == owner, "legacy buy owner only");
        return _buy(usdcAmount, recipient, 1);
    }

    function buyWithLimits(uint256 usdcAmount, address recipient, uint256 minStockOut, uint256 deadline)
        external returns (uint256 stockAmount)
    {
        require(block.timestamp <= deadline, "order expired");
        require(minStockOut > 0, "zero minimum output");
        return _buy(usdcAmount, recipient, minStockOut);
    }

    function _buy(uint256 usdcAmount, address recipient, uint256 minStockOut) internal returns (uint256 stockAmount) {
        require(usdcAmount > 0 && recipient != address(0), "bad input");
        uint256 price = navPrice();
        uint256 multiplier = IB20(address(stock)).uiMultiplier();
        require(multiplier > 0, "bad multiplier");
        stockAmount = (usdcAmount * 1e10 * 1e18) / (price * multiplier);
        require(stockAmount > 0, "amount too small");
        require(stockAmount >= minStockOut, "minimum output not met");
        require(stock.balanceOf(address(this)) >= stockAmount, "desk inventory low");
        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);
        stock.safeTransfer(recipient, stockAmount);
        emit Purchased(msg.sender, recipient, usdcAmount, stockAmount, price);
    }
}

interface IAggregator {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

interface IB20 {
    function uiMultiplier() external view returns (uint256);
}

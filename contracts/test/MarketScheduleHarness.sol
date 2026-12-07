// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import "../MarketSchedule.sol";

contract MarketScheduleHarness {
    function freeze(uint256 timestamp) external pure returns (bool) { return MarketSchedule.isWeekendFreeze(timestamp); }
    function derisk(uint256 timestamp) external pure returns (bool) { return MarketSchedule.isDeriskWindow(timestamp); }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice The mandate uses Friday 18:00 UTC for de-risking, and Eastern
/// Friday/Sunday 20:00 for the NAV freeze. US DST rules since 2007 are encoded
/// here for 2007-2099; unsupported dates fail closed. Review if US law changes.
library MarketSchedule {
    function isWeekendFreeze(uint256 timestamp) internal pure returns (bool) {
        uint256 local = timestamp - _easternOffset(timestamp);
        uint256 day = (local / 1 days + 4) % 7; // Unix epoch was Thursday.
        uint256 hour = (local % 1 days) / 1 hours;
        return (day == 5 && hour >= 20) || day == 6 || (day == 0 && hour < 20);
    }

    function isDeriskWindow(uint256 timestamp) internal pure returns (bool) {
        if (isWeekendFreeze(timestamp)) return true;
        uint256 utcDay = (timestamp / 1 days + 4) % 7;
        return (utcDay == 5 && timestamp % 1 days >= 18 hours) || utcDay == 6;
    }

    function _easternOffset(uint256 timestamp) private pure returns (uint256) {
        require(timestamp >= 1167609600 && timestamp < 4102444800, "unsupported schedule year");
        uint256 start = 1167609600; // 2007-01-01 00:00 UTC
        uint256 year = 2007;
        while (true) {
            uint256 duration = _leap(year) ? 366 days : 365 days;
            if (timestamp < start + duration) break;
            start += duration;
            year++;
        }
        uint256 march = start + (_leap(year) ? 60 days : 59 days);
        uint256 november = start + (_leap(year) ? 305 days : 304 days);
        // Second Sunday in March 02:00 EST = 07:00 UTC.
        uint256 spring = march + ((7 - (march / 1 days + 4) % 7) % 7 + 7) * 1 days + 7 hours;
        // First Sunday in November 02:00 EDT = 06:00 UTC.
        uint256 autumn = november + ((7 - (november / 1 days + 4) % 7) % 7) * 1 days + 6 hours;
        return timestamp >= spring && timestamp < autumn ? 4 hours : 5 hours;
    }

    function _leap(uint256 year) private pure returns (bool) {
        return year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    }
}

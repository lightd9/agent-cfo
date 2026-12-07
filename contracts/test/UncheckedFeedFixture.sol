// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Malformed external feed fixture used to verify consumer defenses.
contract UncheckedFeedFixture {
    int256 public answer;
    uint256 public updatedAt;
    function update(int256 value, uint256 timestamp) external { answer = value; updatedAt = timestamp; }
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }
}

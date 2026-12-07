// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title MirroredNavFeed
/// @notice TESTNET ONLY — Base Sepolia. Copies the live mainnet Chainlink
/// NAV answer + timestamp for NVDAc to Sepolia, so the testnet CFO prices
/// collateral with REAL mainnet data, not a made-up number.
/// Keeper (offchain script) calls update() with the mainnet feed's
/// latestRoundData(). Weekend: keeper STOPS Fri 20:00 ET -> Sun 20:00 ET,
/// so updatedAt goes stale and the price holds — exactly like mainnet.
/// The CFO must treat that as a freeze (shadow price + de-risk), not an outage.
/// Stale >80h reverts in TestLendingHub.price().
contract MirroredNavFeed {
    address public keeper;
    address public owner;
    int256 public answer; // 8 decimals, USD, total-return NAV
    uint256 public updatedAt;
    uint80 public roundId;

    event Updated(int256 answer, uint256 updatedAt, uint80 roundId);

    constructor(address _keeper) {
        keeper = _keeper;
        owner = msg.sender;
    }

    function update(int256 _answer, uint256 _updatedAt) external {
        require(msg.sender == keeper || msg.sender == owner, "only keeper");
        require(_answer > 0, "bad price");
        require(_updatedAt != 0 && _updatedAt <= block.timestamp, "invalid timestamp");
        // A keeper may replay the identical latest round, but cannot rewrite
        // its answer or move the source timestamp backwards.
        require(_updatedAt >= updatedAt, "timestamp regression");
        if (_updatedAt == updatedAt) {
            require(_answer == answer, "conflicting round");
            return;
        }
        answer = _answer;
        updatedAt = _updatedAt;
        roundId++;
        emit Updated(_answer, _updatedAt, roundId);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (roundId, answer, updatedAt, updatedAt, roundId);
    }

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function setKeeper(address _keeper) external {
        require(msg.sender == owner, "only owner");
        keeper = _keeper;
    }
}

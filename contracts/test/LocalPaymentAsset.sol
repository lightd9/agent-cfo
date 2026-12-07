// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import "./MockAssets.sol";
/// LOCAL ONLY event fixture; facilitator verifies signatures offchain. Not Circle USDC.
contract LocalPaymentAsset is MockAsset {
 constructor() MockAsset(6) {}
 mapping(address => mapping(bytes32 => bool)) public used;
 event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce);
 function settle(address to, uint256 value, bytes32 nonce) external {
 require(!used[msg.sender][nonce], "used"); used[msg.sender][nonce] = true;
 _transfer(msg.sender, to, value); emit AuthorizationUsed(msg.sender, nonce);
 }
}

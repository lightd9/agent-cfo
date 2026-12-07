// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
/// Local test fixture only, not a B20 precompile implementation.
contract MockAsset is ERC20 {
    uint8 private immutable tokenDecimals;
    uint256 public uiMultiplier = 1e18;
    constructor(uint8 d) ERC20("Local test asset", "TEST") { tokenDecimals = d; }
    function decimals() public view override returns (uint8) { return tokenDecimals; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function setMultiplier(uint256 value) external { uiMultiplier = value; }
    function toUIAmount(uint256 value) public view returns (uint256) { return value * uiMultiplier / 1e18; }
    function balanceOfUI(address user) external view returns (uint256) { return toUIAmount(balanceOf(user)); }
}

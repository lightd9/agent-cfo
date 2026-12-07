const assert = require('node:assert/strict');
const { ethers } = require('./lib/local-evm.cjs');

describe('Test treasury contracts', function () {
  let owner, buyer, stock, usdc, feed, hub, desk;
  beforeEach(async function () {
    [owner, buyer] = await ethers.getSigners();
    const Mock = await ethers.getContractFactory('MockAsset');
    stock = await Mock.deploy(8);
    usdc = await Mock.deploy(6);
    feed = await (await ethers.getContractFactory('MirroredNavFeed')).deploy(owner.address);
    const block = await ethers.provider.getBlock('latest');
    await feed.update(100n * 10n ** 8n, block.timestamp);
    hub = await (await ethers.getContractFactory('TestLendingHub')).deploy(await stock.getAddress(), await usdc.getAddress(), await feed.getAddress());
    desk = await (await ethers.getContractFactory('TestStockDesk')).deploy(await stock.getAddress(), await usdc.getAddress(), await feed.getAddress());
    await stock.mint(buyer.address, 10n * 10n ** 8n);
    await stock.mint(await desk.getAddress(), 10n * 10n ** 8n);
    await usdc.mint(owner.address, 1000n * 10n ** 6n);
    await usdc.mint(buyer.address, 100n * 10n ** 6n);
    await usdc.approve(await hub.getAddress(), ethers.MaxUint256);
    await hub.fundLiquidity(500n * 10n ** 6n);
    await stock.connect(buyer).approve(await hub.getAddress(), ethers.MaxUint256);
    await usdc.connect(buyer).approve(await hub.getAddress(), ethers.MaxUint256);
    await usdc.connect(buyer).approve(await desk.getAddress(), ethers.MaxUint256);
  });
  it('values B20 collateral through its UI multiplier', async function () {
    await stock.setMultiplier(2n * 10n ** 18n);
    await hub.connect(buyer).supply(10n ** 8n);
    assert.equal(await hub.collateralValueUsdc(buyer.address), 200n * 10n ** 6n);
  });
  it('applies the same multiplier to the withdrawal safety check', async function () {
    await stock.setMultiplier(2n * 10n ** 18n);
    await hub.connect(buyer).supply(10n ** 8n);
    await hub.connect(buyer).borrow(100n * 10n ** 6n);
    await hub.connect(buyer).withdraw(20_000_000n);
    assert.equal((await hub.positions(buyer.address))[0], 80_000_000n);
    await assert.rejects(hub.connect(buyer).withdraw(20_000_000n), /would breach LTV/);
  });
  it('caps repayment to actual debt rather than pulling the requested excess', async function () {
    await hub.connect(buyer).supply(10n ** 8n);
    await hub.connect(buyer).borrow(50n * 10n ** 6n);
    const before = await usdc.balanceOf(buyer.address);
    await hub.connect(buyer).repay(100n * 10n ** 6n);
    assert.equal(await hub.debtWithInterest(buyer.address), 0n);
    const paid = before - await usdc.balanceOf(buyer.address);
    assert.ok(paid >= 50n * 10n ** 6n && paid < 51n * 10n ** 6n);
  });
  it('purchases inventory at NAV with the raw-to-UI multiplier conversion', async function () {
    await stock.setMultiplier(2n * 10n ** 18n);
    const before = await stock.balanceOf(buyer.address);
    await desk.connect(buyer).buyWithLimits(10n * 10n ** 6n, buyer.address, 5_000_000n, (await ethers.provider.getBlock('latest')).timestamp + 60);
    assert.equal(await stock.balanceOf(buyer.address) - before, 5_000_000n);
    assert.equal(await usdc.balanceOf(await desk.getAddress()), 10n * 10n ** 6n);
  });
  it('rejects stale pricing and leaves buyer funds untouched', async function () {
    await ethers.provider.send('evm_increaseTime', [81 * 3600]);
    await ethers.provider.send('evm_mine', []);
    const before = await usdc.balanceOf(buyer.address);
    await assert.rejects(desk.connect(buyer).buyWithLimits(10n ** 6n, buyer.address, 1n, (await ethers.provider.getBlock('latest')).timestamp + 60), /stale feed/);
    assert.equal(await usdc.balanceOf(buyer.address), before);
  });
  it('does not take USDC when inventory cannot cover the order', async function () {
    const before = await usdc.balanceOf(buyer.address);
    await assert.rejects(desk.connect(buyer).buyWithLimits(2000n * 10n ** 6n, buyer.address, 1n, (await ethers.provider.getBlock('latest')).timestamp + 60), /desk inventory low/);
    assert.equal(await usdc.balanceOf(buyer.address), before);
  });
  it('restricts hub liquidity funding to the owner', async function () {
    await assert.rejects(hub.connect(buyer).fundLiquidity(1n), /not owner/);
  });
});

const assert = require('node:assert/strict');
const { ethers, network } = require('./lib/local-evm.cjs');

const USDC = 10n ** 6n;
const SHARE = 10n ** 8n;
const NAV = 100n * 10n ** 8n;
const epoch = (iso) => Math.floor(Date.parse(iso) / 1000);
const latest = () => ethers.provider.getBlock('latest');
async function forward(seconds) {
  await network.provider.send('evm_increaseTime', [seconds]);
  await network.provider.send('evm_mine');
}

describe('Enforced treasury mandate', function () {
  let owner, operator, outsider, stock, usdc, feed, hub, desk, vault, vaultAddress;
  beforeEach(async function () {
    await network.provider.send('anvil_reset');
    [owner, operator, outsider] = await ethers.getSigners();
    // Pick an upcoming Monday morning regardless of the test machine clock.
    const current = new Date((await latest()).timestamp * 1000);
    current.setUTCDate(current.getUTCDate() + ((8 - current.getUTCDay()) % 7 || 7));
    current.setUTCHours(12, 0, 0, 0);
    await network.provider.send('evm_setNextBlockTimestamp', [Math.floor(current.getTime() / 1000)]);
    const Asset = await ethers.getContractFactory('MockAsset');
    stock = await Asset.deploy(8);
    usdc = await Asset.deploy(6);
    feed = await (await ethers.getContractFactory('MirroredNavFeed')).deploy(owner.address);
    await feed.update(NAV, (await latest()).timestamp);
    hub = await (await ethers.getContractFactory('TestLendingHub')).deploy(stock.target, usdc.target, feed.target);
    desk = await (await ethers.getContractFactory('TestStockDesk')).deploy(stock.target, usdc.target, feed.target);
    vault = await (await ethers.getContractFactory('AgentTreasuryVault')).deploy(operator.address, hub.target, desk.target);
    vaultAddress = await vault.getAddress();
    await usdc.mint(owner.address, 5000n * USDC);
    await usdc.approve(hub.target, 5000n * USDC);
    await hub.fundLiquidity(5000n * USDC);
    await stock.mint(desk.target, 100n * SHARE);
  });

  async function supply(shares = 1n) {
    await stock.mint(vaultAddress, shares * SHARE);
    await vault.connect(operator).supply(shares * SHARE);
  }
  async function fund(amount) { await usdc.mint(vaultAddress, amount * USDC); }
  async function buy(amount, minimum = 1n) {
    return vault.connect(operator).buyStock(amount * USDC, minimum, (await latest()).timestamp + 3600);
  }

  it('separates owner and operator and validates adapter bindings', async function () {
    const Factory = await ethers.getContractFactory('AgentTreasuryVault');
    await assert.rejects(Factory.deploy(owner.address, hub.target, desk.target), /distinct operator/);
    const other = await (await ethers.getContractFactory('TestStockDesk')).deploy(stock.target, usdc.target, ethers.Wallet.createRandom().address);
    await assert.rejects(Factory.deploy(operator.address, hub.target, other.target), /adapter mismatch/);
    await assert.rejects(vault.setOperator(owner.address), /distinct operator/);
    await assert.rejects(vault.setOperator(vaultAddress), /distinct operator/);
    assert.notEqual(await vault.owner(), await vault.operator());
  });

  it('keeps collateral, proceeds and debt inside vault custody', async function () {
    await supply(2n);
    await vault.connect(operator).borrow(80n * USDC);
    assert.equal((await hub.positions(vaultAddress))[0], 2n * SHARE);
    assert.equal((await hub.positions(operator.address))[0], 0n);
    assert.equal(await usdc.balanceOf(vaultAddress), 80n * USDC);
    assert.equal(await usdc.balanceOf(operator.address), 0n);
    assert.equal(await stock.allowance(vaultAddress, hub.target), 0n);
    assert.equal(await usdc.allowance(vaultAddress, operator.address), 0n);
    await assert.rejects(hub.connect(operator).withdraw(SHARE), /insufficient collateral/);
    await assert.rejects(usdc.connect(operator).transferFrom(vaultAddress, operator.address, 1n));
  });

  it('rejects projected LTV and fractional basis point overruns onchain', async function () {
    await supply();
    await assert.rejects(vault.connect(operator).borrow(40n * USDC + 1n), /borrow mandate/);
    await vault.connect(operator).borrow(40n * USDC);
    await assert.rejects(vault.connect(operator).borrow(1n), /borrow mandate/);
    assert.equal(await vault.canBorrow(1n), false);
    // The looser hub independently rejects even a one-atom excess over 70%.
    await stock.mint(outsider.address, SHARE);
    await stock.connect(outsider).approve(hub.target, SHARE);
    await hub.connect(outsider).supply(SHARE);
    await assert.rejects(hub.connect(outsider).borrow(70n * USDC + 1n), /70% max LTV/);
  });

  it('caps aggregate debt at $500 and includes interest in later credit checks', async function () {
    await supply(20n);
    await assert.rejects(vault.connect(operator).borrow(501n * USDC), /borrow mandate/);
    await vault.connect(operator).borrow(500n * USDC);
    await forward(24 * 3600);
    await assert.rejects(vault.connect(operator).borrow(1n), /borrow mandate/);
    assert.ok(await hub.debtWithInterest(vaultAddress) > 500n * USDC);
  });

  it('requires a recent source round for credit even when the hub accepts its 80h NAV', async function () {
    await supply();
    await forward(25 * 3600);
    assert.equal(await hub.price(), NAV);
    assert.equal(await vault.canBorrow(USDC), false);
    await assert.rejects(vault.connect(operator).borrow(USDC), /borrow mandate/);
    await feed.update(NAV, (await latest()).timestamp);
    await vault.connect(operator).borrow(USDC);
  });

  it('cannot bypass pause, mutate policy, grant approvals or withdraw as operator', async function () {
    await supply();
    await fund(100n);
    await vault.setBorrowPaused(true);
    const agent = vault.connect(operator);
    for (const action of [
      () => agent.setBorrowPaused(false), () => agent.setOperator(outsider.address),
      () => agent.setMandate(4000, 500n * USDC, 20n * USDC, 12n * USDC, 20n * USDC),
      () => agent.setStockBudget(100n * USDC),
      () => agent.withdrawCollateral(SHARE, operator.address),
      () => agent.withdrawToken(usdc.target, USDC, operator.address),
    ]) await assert.rejects(action(), /only owner/);
    await assert.rejects(agent.borrow(USDC), /borrow mandate/);
    await assert.rejects(vault.connect(outsider).supply(1n), /only operator/);
    await assert.rejects(vault.connect(outsider).repay(1n), /only operator/);
    await assert.rejects(operator.sendTransaction({ to: vaultAddress, data: usdc.interface.encodeFunctionData('approve', [operator.address, ethers.MaxUint256]) }));
    await vault.setOperator(ethers.ZeroAddress);
    await assert.rejects(agent.supply(1n), /only operator/);
  });

  it('only lets the owner tighten policy within fixed hard ceilings', async function () {
    await assert.rejects(vault.setMandate(4001, 500n * USDC, 20n * USDC, 12n * USDC, 20n * USDC), /credit ceiling/);
    await assert.rejects(vault.setMandate(4000, 501n * USDC, 20n * USDC, 12n * USDC, 20n * USDC), /credit ceiling/);
    await assert.rejects(vault.setMandate(4000, 500n * USDC, 19n * USDC, 12n * USDC, 20n * USDC), /reserve floor/);
    await assert.rejects(vault.setMandate(4000, 500n * USDC, 20n * USDC, 21n * USDC, 21n * USDC), /stock ceiling/);
    await vault.setMandate(3000, 100n * USDC, 30n * USDC, 5n * USDC, 10n * USDC);
    await supply();
    await assert.rejects(vault.connect(operator).borrow(31n * USDC), /borrow mandate/);
    await vault.connect(operator).borrow(30n * USDC);
  });

  it('enforces Friday de-risk pause until actual Eastern Sunday reopening', async function () {
    await supply();
    const start = new Date((await latest()).timestamp * 1000);
    start.setUTCDate(start.getUTCDate() + (5 - start.getUTCDay()));
    start.setUTCHours(18, 0, 0, 0);
    await network.provider.send('evm_setNextBlockTimestamp', [Math.floor(start.getTime() / 1000)]);
    await feed.update(NAV, Math.floor(start.getTime() / 1000));
    await assert.rejects(vault.connect(operator).borrow(USDC), /borrow mandate/);
    // Repayment and supply remain available while credit is paused.
    await stock.mint(vaultAddress, SHARE);
    await vault.connect(operator).supply(SHARE);
    const reopening = new Date(start);
    reopening.setUTCDate(reopening.getUTCDate() + 3);
    // Move after either EST/EDT reopening; pure tests cover the exact boundary.
    reopening.setUTCHours(2, 0, 0, 0);
    await network.provider.send('evm_setNextBlockTimestamp', [Math.floor(reopening.getTime() / 1000)]);
    await feed.update(NAV, Math.floor(reopening.getTime() / 1000));
    await vault.connect(operator).borrow(USDC);
  });

  it('does not treat deposits or borrow proceeds as stock authorization', async function () {
    await fund(100n);
    await supply();
    await assert.rejects(buy(1n), /stock budget/);
    await vault.setStockBudget(USDC);
    await buy(1n);
    await vault.connect(operator).borrow(USDC);
    await fund(100n);
    assert.equal(await vault.stockBudgetUsdc(), 0n);
    await assert.rejects(buy(1n), /stock budget/);
  });

  it('enforces stock allowance, per-order cap and aggregate daily cap', async function () {
    await fund(100n);
    await vault.setStockBudget(25n * USDC);
    await assert.rejects(buy(13n), /stock budget/);
    await buy(12n);
    await assert.rejects(buy(9n), /daily stock cap/);
    await buy(8n);
    await assert.rejects(buy(1n), /daily stock cap/);
    assert.equal(await vault.stockBudgetUsdc(), 5n * USDC);
    assert.equal(await stock.balanceOf(operator.address), 0n);
    assert.equal(await stock.balanceOf(vaultAddress), 20_000_000n);
    assert.equal(await usdc.allowance(vaultAddress, desk.target), 0n);
    await forward(24 * 3600);
    await buy(5n);
    assert.equal(await vault.stockBudgetUsdc(), 0n);
  });

  it('protects the reserve floor even with unused owner stock authorization', async function () {
    await fund(20n);
    await vault.setStockBudget(10n * USDC);
    await assert.rejects(buy(1n), /protected reserve/);
    await fund(1n);
    await buy(1n);
    assert.equal(await usdc.balanceOf(vaultAddress), 20n * USDC);
    await fund(10n);
    await vault.setMandate(4000, 500n * USDC, 30n * USDC, 12n * USDC, 20n * USDC);
    await assert.rejects(buy(1n), /protected reserve/);
  });

  it('binds stock minimum and expiry, rolls budgets back on failure, and supplies bought stock', async function () {
    await fund(100n);
    await vault.setStockBudget(10n * USDC);
    await assert.rejects(buy(10n, 10_000_001n), /minimum output not met/);
    await assert.rejects(vault.connect(operator).buyStock(USDC, 1n, (await latest()).timestamp - 1), /order expired/);
    assert.equal(await vault.stockBudgetUsdc(), 10n * USDC);
    assert.equal(await usdc.allowance(vaultAddress, desk.target), 0n);
    await buy(10n, 10_000_000n);
    await vault.connect(operator).supply(10_000_000n);
    assert.equal((await hub.positions(vaultAddress))[0], 10_000_000n);
  });

  it('repays actual debt during pause without a stale NAV and clears allowances', async function () {
    await supply();
    await vault.connect(operator).borrow(30n * USDC);
    await fund(1n);
    await vault.setBorrowPaused(true);
    await forward(81 * 3600);
    await vault.connect(operator).repay(100n * USDC);
    assert.equal(await hub.debtWithInterest(vaultAddress), 0n);
    assert.equal(await usdc.allowance(vaultAddress, hub.target), 0n);
    await vault.withdrawCollateral(SHARE, owner.address);
    assert.equal(await stock.balanceOf(owner.address), SHARE);
  });
});

describe('Oracle timestamps, stock settlement and deterministic market schedule', function () {
  let owner, buyer, stock, usdc, feed, hub, desk;
  beforeEach(async function () {
    await network.provider.send('anvil_reset');
    [owner, buyer] = await ethers.getSigners();
    const Asset = await ethers.getContractFactory('MockAsset');
    stock = await Asset.deploy(8);
    usdc = await Asset.deploy(6);
    feed = await (await ethers.getContractFactory('MirroredNavFeed')).deploy(owner.address);
    await feed.update(NAV, (await latest()).timestamp);
    hub = await (await ethers.getContractFactory('TestLendingHub')).deploy(stock.target, usdc.target, feed.target);
    desk = await (await ethers.getContractFactory('TestStockDesk')).deploy(stock.target, usdc.target, feed.target);
    await usdc.mint(buyer.address, 100n * USDC);
    await usdc.connect(buyer).approve(desk.target, 100n * USDC);
    await stock.mint(desk.target, SHARE);
  });

  it('rejects future/zero/regressing timestamps, conflicting rounds and unauthorized writes', async function () {
    const time = await feed.updatedAt();
    await assert.rejects(feed.update(NAV, 0), /invalid timestamp/);
    await assert.rejects(feed.update(NAV, (await latest()).timestamp + 3600), /invalid timestamp/);
    await assert.rejects(feed.update(NAV, time - 1n), /timestamp regression/);
    await assert.rejects(feed.update(NAV + 1n, time), /conflicting round/);
    await assert.rejects(feed.connect(buyer).update(NAV, time), /only keeper/);
    const round = await feed.roundId();
    await feed.update(NAV, time);
    assert.equal(await feed.roundId(), round);
    await feed.update(NAV + 1n, (await latest()).timestamp);
    assert.equal(await feed.roundId(), round + 1n);
  });

  it('consumers independently reject a malformed external feed timestamp', async function () {
    const malformed = await (await ethers.getContractFactory('UncheckedFeedFixture')).deploy();
    const otherHub = await (await ethers.getContractFactory('TestLendingHub')).deploy(stock.target, usdc.target, malformed.target);
    const otherDesk = await (await ethers.getContractFactory('TestStockDesk')).deploy(stock.target, usdc.target, malformed.target);
    for (const timestamp of [0, (await latest()).timestamp + 3600]) {
      await malformed.update(NAV, timestamp);
      await assert.rejects(otherHub.price(), /invalid timestamp/);
      await assert.rejects(otherDesk.navPrice(), /invalid timestamp/);
    }
    await forward(81 * 3600);
    await assert.rejects(hub.price(), /stale feed/);
    await assert.rejects(desk.navPrice(), /stale feed/);
  });

  it('rejects unsafe public legacy calls, zero minimums, expiry and changed quotes without taking funds', async function () {
    const publicDesk = desk.connect(buyer);
    await assert.rejects(publicDesk.buy(10n * USDC, buyer.address), /legacy buy owner only/);
    await assert.rejects(publicDesk.buyWithLimits(10n * USDC, buyer.address, 0, (await latest()).timestamp + 3600), /zero minimum/);
    await assert.rejects(publicDesk.buyWithLimits(10n * USDC, buyer.address, 1, (await latest()).timestamp - 1), /order expired/);
    await stock.setMultiplier(2n * 10n ** 18n);
    await assert.rejects(publicDesk.buyWithLimits(10n * USDC, buyer.address, 10_000_000n, (await latest()).timestamp + 3600), /minimum output/);
    assert.equal(await usdc.balanceOf(buyer.address), 100n * USDC);
    await publicDesk.buyWithLimits(10n * USDC, buyer.address, 5_000_000n, (await latest()).timestamp + 3600);
    assert.equal(await stock.balanceOf(buyer.address), 5_000_000n);
  });

  it('enforces minimum output against a price change after the quote', async function () {
    await feed.update(NAV * 2n, (await latest()).timestamp);
    await assert.rejects(desk.connect(buyer).buyWithLimits(10n * USDC, buyer.address, 10_000_000n, (await latest()).timestamp + 3600), /minimum output/);
    assert.equal(await usdc.balanceOf(buyer.address), 100n * USDC);
  });

  it('matches EST/EDT freeze and de-risk boundaries, including DST weekends', async function () {
    const schedule = await (await ethers.getContractFactory('MarketScheduleHarness')).deploy();
    for (const [iso, freeze, derisk] of [
      ['2026-12-04T17:59:59Z', false, false], ['2026-12-04T18:00:00Z', false, true],
      ['2026-12-05T00:00:00Z', false, true], ['2026-12-05T00:59:59Z', false, true],
      ['2026-12-05T01:00:00Z', true, true], ['2026-12-07T00:59:59Z', true, true],
      ['2026-12-07T01:00:00Z', false, false], ['2026-07-03T17:59:59Z', false, false],
      ['2026-07-03T18:00:00Z', false, true], ['2026-07-03T23:59:59Z', false, true],
      ['2026-07-04T00:00:00Z', true, true], ['2026-07-05T23:59:59Z', true, true],
      ['2026-07-06T00:00:00Z', false, false], ['2026-03-07T01:00:00Z', true, true],
      ['2026-03-08T23:59:59Z', true, true], ['2026-03-09T00:00:00Z', false, false],
      ['2026-11-01T23:59:59Z', true, true], ['2026-11-02T00:59:59Z', true, true],
      ['2026-11-02T01:00:00Z', false, false],
    ]) {
      assert.equal(await schedule.freeze(epoch(iso)), freeze, iso);
      assert.equal(await schedule.derisk(epoch(iso)), derisk, iso);
    }
    await assert.rejects(schedule.freeze(epoch('2100-01-01T00:00:00Z')), /unsupported schedule year/);
  });

  it('agrees with the IANA Eastern timezone around leap-year and historical DST boundaries', async function () {
    const schedule = await (await ethers.getContractFactory('MarketScheduleHarness')).deploy();
    const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
    for (const year of [2007, 2024, 2028, 2032, 2096, 2099]) {
      for (const monthDay of ['03-07', '03-09', '03-14', '11-01', '11-02', '11-08']) {
        for (const hour of ['00', '01', '07', '23']) {
          const date = new Date(`${year}-${monthDay}T${hour}:00:00Z`);
          const parts = Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
          const frozen = (parts.weekday === 'Fri' && Number(parts.hour) >= 20) || parts.weekday === 'Sat' || (parts.weekday === 'Sun' && Number(parts.hour) < 20);
          const derisk = frozen || date.getUTCDay() === 6 || (date.getUTCDay() === 5 && date.getUTCHours() >= 18);
          const timestamp = date.getTime() / 1000;
          assert.equal(await schedule.freeze(timestamp), frozen, date.toISOString());
          assert.equal(await schedule.derisk(timestamp), derisk, date.toISOString());
        }
      }
    }
  });
});

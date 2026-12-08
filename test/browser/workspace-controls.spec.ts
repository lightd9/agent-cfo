import { expect, test } from '@playwright/test';
import { BUYER, OTHER_BUYER, mockApi, mockWallet, TX_HASH } from './fixtures';

test('activity filters apply a draft without changing all-time totals or sending mutations', async ({ context, page }) => {
  const api = await mockApi(context);
  api.ledger = [
    { id: 'sale', ts: new Date().toISOString(), type: 'earn', amountUsdc: 5, detail: 'Research payment', txHash: null, mode: 'testnet', execution: 'onchain' },
    { id: 'cost', ts: new Date().toISOString(), type: 'spend', amountUsdc: 2, detail: 'Accounting cost', txHash: null, mode: 'testnet', execution: 'accounting' },
  ];
  await page.goto('/activity');
  const totals = page.getByText('Revenue received · all time', { exact: true }).locator('..');
  await expect(totals).toContainText('$800.00');
  await expect(page.getByRole('combobox', { name: 'Execution type', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('combobox', { name: 'Execution type', exact: true }).selectOption('accounting');
  await expect(page.getByRole('row').filter({ hasText: 'Research payment' })).toBeVisible();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Research payment' })).not.toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Accounting cost' })).toBeVisible();
  await expect(totals).toContainText('$800.00');
  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Research payment' })).toBeVisible();
  expect(api.posts).toHaveLength(0);
});

test('contracts float above the page and Escape returns keyboard focus', async ({ context, page }) => {
  const api = await mockApi(context);
  await page.goto('/mandate');
  const panel = page.getByRole('region', { name: 'Mandate & deployment' });
  const trigger = page.getByRole('button', { name: 'Base Sepolia contracts & data sources', exact: true });
  const before = await panel.boundingBox();
  await trigger.click();
  await expect(page.getByRole('heading', { name: 'Contracts & data sources' })).toBeVisible();
  const after = await panel.boundingBox();
  expect(after?.height).toBe(before?.height);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Contracts & data sources' })).not.toBeVisible();
  await expect(trigger).toBeFocused();
  expect(api.posts).toHaveLength(0);
});

test('event details float without resizing the table and restore keyboard focus on Escape', async ({ context, page }) => {
  const api = await mockApi(context);
  const timestamp = new Date().toISOString();
  const fullDetail = 'Research payment confirmed and recorded for the educational NVDA brief. This complete audit detail extends beyond the compact table summary and includes its final settlement note.';
  api.ledger = [
    { id: 'research-sale', ts: timestamp, type: 'earn', amountUsdc: 5, detail: fullDetail, txHash: TX_HASH, mode: 'testnet', execution: 'onchain' },
    { id: 'linked-reserve', ts: timestamp, type: 'reserve', amountUsdc: 1, detail: 'Policy reserve recorded against the same transaction', txHash: TX_HASH, mode: 'testnet', execution: 'accounting' },
    { id: 'unrelated-cost', ts: timestamp, type: 'spend', amountUsdc: 2, detail: 'An unrelated accounting cost', txHash: null, mode: 'testnet', execution: 'accounting' },
  ];
  await page.goto('/activity');
  const table = page.getByRole('table');
  const trigger = page.getByRole('button', { name: 'Event details for earn (research-sale)', exact: true });
  await expect(trigger).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const dimensions = () => table.evaluate(element => {
    const size = (node: Element) => {
      const box = node.getBoundingClientRect();
      return { width: box.width, height: box.height };
    };
    return { table: size(element), rows: Array.from(element.querySelectorAll('tr'), size) };
  });
  const before = await dimensions();

  await trigger.focus();
  await trigger.press('Enter');
  const popup = page.getByRole('dialog', { name: 'Event details for earn (research-sale)', exact: true });
  await expect(popup).toBeVisible();
  await expect(popup.getByText(fullDetail, { exact: true })).toBeVisible();
  await expect(popup.getByText('research-sale', { exact: true })).toBeVisible();
  await expect(popup.locator('time')).toHaveText(timestamp);
  await expect(popup.getByRole('link', { name: 'reserve (linked-reserve)', exact: true })).toHaveAttribute('href', '#event-linked-reserve');
  await expect(popup.getByRole('link', { name: /unrelated-cost/ })).toHaveCount(0);
  await expect(popup.getByText('Shared transaction references only; chronological proximity does not establish payment linkage.', { exact: true })).toBeVisible();
  await expect(popup.getByRole('link', { name: 'Event reference' })).toHaveAttribute('href', '#event-research-sale');
  await expect(popup.getByRole('button', { name: 'Close event details', exact: true })).toBeFocused();
  expect(await dimensions()).toEqual(before);

  await page.keyboard.press('Escape');
  await expect(popup).not.toBeVisible();
  await expect(trigger).toBeFocused();
  expect(await dimensions()).toEqual(before);
  expect(api.posts).toHaveLength(0);
});

for (const width of [604, 375]) {
  test(`compact navigation and popups fit a ${width}px viewport without authorizing actions`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: 900 });
    const api = await mockApi(context);
    await mockWallet(context);
    api.ledger = [
      { id: 'mobile-sale', ts: new Date().toISOString(), type: 'earn', amountUsdc: 5, detail: 'Research payment recorded with a complete audit detail for the compact activity popup.', txHash: null, mode: 'testnet', execution: 'onchain' },
    ];
    await page.goto('/activity');
    const navigation = page.getByRole('navigation', { name: 'Main navigation', exact: true });
    const names = ['Overview', 'Earnings', 'Credit & risk', 'Activity', 'Mandate'];
    await expect(navigation.getByRole('link')).toHaveCount(names.length);
    for (const name of names) {
      const link = navigation.getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      await expect(link.locator('svg.nav-icon')).toBeVisible();
      await expect(link.locator('span')).toBeHidden();
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const wallet = page.getByRole('button', { name: 'Open wallet menu', exact: true });
    await expect(wallet).toBeVisible();
    await expect(wallet.locator('svg:visible')).toHaveCount(1);
    const firstLinkBox = await navigation.getByRole('link', { name: 'Overview', exact: true }).boundingBox();
    const lastLinkBox = await navigation.getByRole('link', { name: 'Mandate', exact: true }).boundingBox();
    const walletBox = await wallet.boundingBox();
    const navigationBox = await navigation.boundingBox();
    expect(firstLinkBox).not.toBeNull();
    expect(lastLinkBox).not.toBeNull();
    expect(walletBox).not.toBeNull();
    expect(navigationBox).not.toBeNull();
    expect(Math.abs(walletBox!.y + walletBox!.height / 2 - firstLinkBox!.y - firstLinkBox!.height / 2)).toBeLessThanOrEqual(1);
    expect(walletBox!.x).toBeGreaterThanOrEqual(lastLinkBox!.x + lastLinkBox!.width);
    expect(navigationBox!.x).toBeGreaterThanOrEqual(0);
    expect(walletBox!.x + walletBox!.width).toBeLessThanOrEqual(width);

    await wallet.click();
    const walletPopup = page.getByRole('dialog', { name: 'Wallet', exact: true });
    await expect(walletPopup).toBeVisible();
    const walletPopupBox = await walletPopup.boundingBox();
    expect(walletPopupBox).not.toBeNull();
    expect(walletPopupBox!.x).toBeGreaterThanOrEqual(0);
    expect(walletPopupBox!.x + walletPopupBox!.width).toBeLessThanOrEqual(width);
    expect(walletPopupBox!.y).toBeGreaterThanOrEqual(0);
    expect(walletPopupBox!.y + walletPopupBox!.height).toBeLessThanOrEqual(900);
    await walletPopup.getByRole('button', { name: 'Close wallet menu', exact: true }).click();
    await expect(walletPopup).not.toBeVisible();

    await page.getByRole('button', { name: 'Event details for earn (mobile-sale)', exact: true }).click();
    const eventPopup = page.getByRole('dialog', { name: 'Event details for earn (mobile-sale)', exact: true });
    await expect(eventPopup).toBeVisible();
    const eventPopupBox = await eventPopup.boundingBox();
    expect(eventPopupBox).not.toBeNull();
    expect(eventPopupBox!.x).toBeGreaterThanOrEqual(0);
    expect(eventPopupBox!.x + eventPopupBox!.width).toBeLessThanOrEqual(width);
    expect(eventPopupBox!.y).toBeGreaterThanOrEqual(0);
    expect(eventPopupBox!.y + eventPopupBox!.height).toBeLessThanOrEqual(900);
    await page.keyboard.press('Escape');
    await expect(eventPopup).not.toBeVisible();
    expect(api.posts).toHaveLength(0);
    const walletState = await page.evaluate(() => (window as any).__mockWallet);
    expect(walletState.signatures).toBe(0);
    expect(walletState.methods).not.toContain('eth_requestAccounts');
    expect(walletState.methods).not.toContain('eth_signTypedData_v4');
    expect(walletState.methods).not.toContain('eth_sendTransaction');
  });
}

test('remembered wallet addresses stay disconnected until eth_accounts verifies access and can be forgotten after disconnect', async ({ context, page }) => {
  const api = await mockApi(context);
  api.health.treasuryAddress = null;
  api.health.agentWallet = null;
  await context.addInitScript(({ rememberedAccount, providerAccountKey, providerMethodsKey, initializationKey, buyer }) => {
    if (sessionStorage.getItem(initializationKey) !== 'ready') {
      localStorage.setItem('agent-cfo:browser-wallet-account:v1', rememberedAccount);
      sessionStorage.setItem(initializationKey, 'ready');
    }
    if (sessionStorage.getItem(providerAccountKey) === null) {
      sessionStorage.setItem(providerAccountKey, '');
    }

    const methods = JSON.parse(sessionStorage.getItem(providerMethodsKey) ?? '[]') as string[];
    const logMethod = (method: string) => {
      methods.push(method);
      sessionStorage.setItem(providerMethodsKey, JSON.stringify(methods));
    };
    const listeners = new Map<string, Array<(value: unknown) => void>>();
    const state = {
      account: sessionStorage.getItem(providerAccountKey) || null,
      methods,
    };
    const writeProviderAccount = () => {
      if (state.account) sessionStorage.setItem(providerAccountKey, state.account);
      else sessionStorage.removeItem(providerAccountKey);
    };
    const mock = {
      state,
      emit: (event: string, value?: unknown) => {
        if (event === 'accountsChanged') {
          state.account = Array.isArray(value) && typeof value[0] === 'string' ? value[0] : null;
          writeProviderAccount();
        } else if (event === 'disconnect') {
          state.account = null;
          writeProviderAccount();
        }
        for (const listener of listeners.get(event) ?? []) listener(value);
      },
    };
    (window as any).__rememberedWalletMock = mock;
    (window as any).ethereum = {
      request: async ({ method }: { method: string }) => {
        logMethod(method);
        if (method === 'eth_accounts') return state.account ? [state.account] : [];
        if (method === 'eth_requestAccounts') {
          state.account = buyer;
          writeProviderAccount();
          return [buyer];
        }
        throw new Error(`Unexpected mock wallet method: ${method}`);
      },
      on: (event: string, listener: (value: unknown) => void) => {
        listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      },
      removeListener: (event: string, listener: (value: unknown) => void) => {
        listeners.set(event, (listeners.get(event) ?? []).filter(item => item !== listener));
      },
    };
  }, {
    rememberedAccount: BUYER,
    providerAccountKey: '__browser_wallet_provider_account__',
    providerMethodsKey: '__browser_wallet_provider_methods__',
    initializationKey: '__remembered_wallet_test_initialized__',
    buyer: BUYER,
  });

  await page.goto('/activity');
  const walletRow = page.locator('.wallet-menu .wallet-copy');
  const walletMenu = page.getByRole('button', { name: 'Open wallet menu', exact: true });
  const rememberedStorage = () => page.evaluate(() =>
    Object.entries(localStorage).filter(([key]) => key === 'agent-cfo:browser-wallet-account:v1'),
  );
  const walletMethods = () => page.evaluate(() => (window as any).__rememberedWalletMock.state.methods as string[]);

  // A remembered public address is only a hint; without provider verification the UI remains disconnected.
  await expect(walletRow).toContainText('Not connected');
  expect(await rememberedStorage()).toEqual([['agent-cfo:browser-wallet-account:v1', BUYER]]);
  expect(await walletMethods()).toContain('eth_accounts');
  expect(await walletMethods()).not.toContain('eth_requestAccounts');

  await walletMenu.click();
  const dialog = page.getByRole('dialog', { name: 'Wallet', exact: true });
  await expect(dialog.getByRole('button', { name: 'Reconnect last used wallet', exact: true })).toBeVisible();
  await expect(dialog.getByText('This address is saved on this device; the wallet is not connected.', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Connecting a wallet does not authorize treasury actions.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Reconnect last used wallet', exact: true }).click();
  await expect(walletRow).toContainText('Browser wallet');
  await expect(dialog.getByText(BUYER, { exact: true })).toBeVisible();
  expect(await rememberedStorage()).toEqual([['agent-cfo:browser-wallet-account:v1', BUYER]]);
  expect(await walletMethods()).toContain('eth_requestAccounts');

  // A reload can only restore the account when the wallet independently returns it through eth_accounts.
  const checksBeforeReload = (await walletMethods()).filter(method => method === 'eth_accounts').length;
  await page.reload();
  await expect(walletRow).toContainText('Browser wallet');
  await expect.poll(async () => (await walletMethods()).filter(method => method === 'eth_accounts').length).toBeGreaterThan(checksBeforeReload);
  expect((await walletMethods()).filter(method => method === 'eth_requestAccounts')).toHaveLength(1);
  expect(await rememberedStorage()).toEqual([['agent-cfo:browser-wallet-account:v1', BUYER]]);

  await page.evaluate((account) => {
    (window as any).__rememberedWalletMock.emit('accountsChanged', [account]);
  }, OTHER_BUYER);
  await expect(walletRow).toContainText('Browser wallet');
  await expect.poll(rememberedStorage).toEqual([['agent-cfo:browser-wallet-account:v1', OTHER_BUYER]]);

  await page.evaluate(() => {
    (window as any).__rememberedWalletMock.emit('disconnect');
  });
  await expect(walletRow).toContainText('Not connected');
  expect(await rememberedStorage()).toEqual([['agent-cfo:browser-wallet-account:v1', OTHER_BUYER]]);
  await walletMenu.click();
  await expect(dialog.getByText('Last used browser wallet', { exact: true })).toBeVisible();
  await expect(dialog.getByText(OTHER_BUYER, { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Forget saved address', exact: true }).click();
  await expect.poll(rememberedStorage).toEqual([]);
  await expect(dialog.getByText('Last used browser wallet', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(walletRow).toContainText('Not connected');
  await walletMenu.click();
  await expect(page.getByRole('dialog', { name: 'Wallet', exact: true }).getByRole('button', { name: 'Connect wallet', exact: true })).toBeVisible();
  expect((await walletMethods()).filter(method => method === 'eth_requestAccounts')).toHaveLength(1);
  const methods = await walletMethods();
  expect(methods).not.toContain('eth_signTypedData_v4');
  expect(methods).not.toContain('eth_sendTransaction');
  await expect(page.locator('body')).not.toContainText('private-key-material');
  await expect(page.locator('body')).not.toContainText('seed phrase words');
  expect(api.posts).toHaveLength(0);
});

for (const width of [604, 375]) {
  test(`compact workspace toolbar stays accessible and within ${width}px without horizontal overflow`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: 900 });
    const api = await mockApi(context);
    await mockWallet(context);
    await page.goto('/activity');

    const topbar = page.locator('.workspace-topbar');
    const toolbar = page.locator('.workspace-toolbar');
    const testnet = toolbar.locator('.testnet-nav-notice');
    const testnetTrigger = testnet.getByRole('button', { name: 'Testnet execution · Base Sepolia', exact: true });
    const sync = toolbar.getByRole('status', { name: 'Synced with Base Sepolia', exact: true });
    const refresh = toolbar.getByRole('button', { name: 'Refresh treasury data', exact: true });

    await expect(topbar).toBeVisible();
    await expect(toolbar).toBeVisible();
    await expect(page.locator('.workspace-breadcrumb')).toBeHidden();
    await expect(testnetTrigger).toBeVisible();
    await expect(testnetTrigger).toContainText('Testnet · Base Sepolia');
    await expect(testnet.locator('.notice-full-label')).toBeHidden();
    await expect(testnet.locator('.notice-compact-label')).toBeVisible();
    await expect(sync).toBeVisible();
    await expect(sync.locator('[class*=fullSyncLabel]')).toBeHidden();
    await expect(sync.locator('[class*=compactSyncLabel]')).toBeVisible();
    await expect(refresh).toBeVisible();
    const refreshBox = await refresh.boundingBox();
    expect(refreshBox).not.toBeNull();
    expect(refreshBox!.width).toBeGreaterThanOrEqual(44);
    expect(refreshBox!.height).toBeGreaterThanOrEqual(44);

    await testnetTrigger.focus();
    await testnetTrigger.press('Enter');
    const details = testnet.getByRole('region', { name: 'Testnet execution · Base Sepolia', exact: true });
    await expect(details).toBeVisible();
    await expect(details).toContainText('Mainnet NVDAc/NAV is read-only telemetry; no mainnet funds move.');
    await expect(details.getByRole('link', { name: 'Get test funds ↗', exact: true })).toHaveAttribute('href', 'https://docs.base.org/get-started/get-funds#testnet-base-sepolia');
    const bounds = await page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector)!;
        const box = element.getBoundingClientRect();
        return { left: box.left, right: box.right, width: box.width };
      };
      return {
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        topbar: rect('.workspace-topbar'),
        toolbar: rect('.workspace-toolbar'),
      };
    });
    expect(bounds.document).toBeLessThanOrEqual(bounds.viewport);
    for (const box of [bounds.topbar, bounds.toolbar]) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
    }

    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();
    await expect(testnetTrigger).toBeFocused();
    await refresh.click();
    await expect(sync).toBeVisible();
    expect(api.posts).toHaveLength(0);
  });
}

test.describe('daily activity charts', () => {
  test.use({ timezoneId: 'UTC' });

  test('period and execution filters change daily bins and keyboard readouts without changing service totals', async ({ context, page }) => {
    await page.clock.setFixedTime(new Date('2026-12-08T12:00:00Z'));
    const api = await mockApi(context);
    const event = (id: string, ts: string, type: string, amountUsdc: number, execution = 'onchain') => ({
      id, ts, type, amountUsdc, detail: `Recorded ${id}`, txHash: null, mode: 'testnet', execution,
    });
    api.ledger = [
      event('sale-today', '2026-12-08T10:00:00Z', 'earn', 5),
      event('adjustment-today', '2026-12-08T09:00:00Z', 'earn', 6, 'accounting'),
      event('repayment-today', '2026-12-08T08:00:00Z', 'repay', 2),
      event('cost-today', '2026-12-08T07:00:00Z', 'spend', 19, 'accounting'),
      event('sale-yesterday', '2026-12-07T12:00:00Z', 'earn', 7),
      event('repayment-yesterday', '2026-12-07T11:00:00Z', 'repay', 3, 'accounting'),
      event('sale-older', '2026-11-28T12:00:00Z', 'earn', 11),
      event('repayment-older', '2026-11-28T11:00:00Z', 'repay', 4),
      event('outside-period', '2026-11-08T12:00:00Z', 'earn', 100),
    ];
    await page.goto('/activity');
    const charts = page.getByRole('region', { name: 'Cash activity charts', exact: true });
    const period = charts.getByRole('combobox', { name: 'Chart period', exact: true });
    const revenue = charts.locator('[data-series="revenue"]');
    const repayment = charts.locator('[data-series="repayment"]');
    const revenueReadout = revenue.locator('..').getByRole('status');
    const repaymentReadout = repayment.locator('..').getByRole('status');
    const allTimeTotals = charts.locator('dd');
    await expect(allTimeTotals).toHaveText(['$800.00', '$60.00']);
    await expect(period).toHaveValue('30');
    await expect(charts.getByRole('group', { name: 'Revenue daily chart, last 30 days. Use left and right arrow keys to explore.', exact: true })).toBeVisible();
    await expect(revenue.locator('[data-coverage]')).toHaveCount(30);
    await expect(repayment.locator('[data-coverage]')).toHaveCount(30);
    await expect(revenue.locator('i[data-empty="false"]')).toHaveCount(3);
    await expect(repayment.locator('i[data-empty="false"]')).toHaveCount(3);

    await period.selectOption('7');
    await expect(revenue).toHaveAttribute('aria-label', 'Revenue daily chart, last 7 days. Use left and right arrow keys to explore.');
    await expect(revenue.locator('[data-coverage]')).toHaveCount(7);
    await expect(repayment.locator('[data-coverage]')).toHaveCount(7);
    await expect(revenue.locator('i[data-empty="false"]')).toHaveCount(2);
    await expect(repayment.locator('i[data-empty="false"]')).toHaveCount(2);
    await revenue.focus();
    await expect(revenueReadout).toHaveText('8 December 2026: $11.00');
    await revenue.press('ArrowLeft');
    await expect(revenueReadout).toHaveText('7 December 2026: $7.00');
    await revenue.press('ArrowRight');
    await expect(revenueReadout).toHaveText('8 December 2026: $11.00');
    await revenue.press('Home');
    await expect(revenueReadout).toHaveText('2 December 2026: $0.00');
    await revenue.press('End');
    await expect(revenueReadout).toHaveText('8 December 2026: $11.00');
    await repayment.focus();
    await expect(repaymentReadout).toHaveText('8 December 2026: $2.00');
    await repayment.press('ArrowLeft');
    await expect(repaymentReadout).toHaveText('7 December 2026: $3.00');
    await expect(allTimeTotals).toHaveText(['$800.00', '$60.00']);

    await period.selectOption('30');
    await expect(revenue.locator('[data-coverage]')).toHaveCount(30);
    await expect(repayment.locator('[data-coverage]')).toHaveCount(30);
    await expect(revenue.locator('i[data-empty="false"]')).toHaveCount(3);
    await revenue.focus();
    await revenue.press('Home');
    await expect(revenueReadout).toHaveText('9 November 2026: $0.00');

    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.getByRole('combobox', { name: 'Execution type', exact: true }).selectOption('onchain');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await revenue.focus();
    await revenue.press('End');
    await expect(revenueReadout).toHaveText('8 December 2026: $5.00');
    await repayment.focus();
    await repayment.press('ArrowLeft');
    await expect(repaymentReadout).toHaveText('7 December 2026: $0.00');
    await expect(repayment.locator('i[data-empty="false"]')).toHaveCount(2);
    await expect(allTimeTotals).toHaveText(['$800.00', '$60.00']);
    expect(api.posts).toHaveLength(0);
  });
});

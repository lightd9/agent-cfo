import { expect, test } from '@playwright/test';
import { mockApi, TX_HASH } from './fixtures';

test('the hydrated interface respects stricter verified vault limits and the borrowing feed age', async ({ context, page }) => {
  const api = await mockApi(context);
  const limits = { maxAgentLtvBps: 2500, maxBorrowUsdc: 24, reserveFloorUsdc: 50 };
  Object.assign(api.health, limits); Object.assign(api.position, limits, { borrowCapacityUsdc: 4 });
  await page.goto('/credit');
  await expect(page.getByText('Limited by 25% LTV, $24.00 total debt ceiling, liquidity and feed policy.', { exact: true })).toBeVisible();
  await page.getByLabel('Amount to borrow', { exact: true }).fill('5');
  await expect(page.getByRole('button', { name: /^Borrow \$5\.00/ })).toBeDisabled();
  await page.getByLabel('Amount to borrow', { exact: true }).fill('4');
  await expect(page.getByRole('button', { name: /^Borrow \$4\.00/ })).toBeEnabled();
  api.position.borrowingFeedStale = true;
  await page.getByRole('button', { name: 'Refresh treasury data', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Borrow \$4\.00/ })).toBeDisabled();
  await page.goto('/mandate');
  await expect(page.getByText('$24.00 max', { exact: true })).toBeVisible();
  await expect(page.getByText('25%', { exact: true })).toBeVisible();
  await expect(page.getByText('$50.00', { exact: true })).toBeVisible();
});

test('the vault owner pause blocks new loans and application resume while keeping repayments available', async ({ context, page }) => {
  const api = await mockApi(context);
  api.position.weekendBorrowPaused = true; api.health.vaultBorrowPaused = true;
  await page.goto('/credit');
  await page.getByLabel('Amount to borrow', { exact: true }).fill('1');
  await expect(page.getByText('The treasury owner paused borrowing onchain. The owner must reopen the vault before new loans. Repayments remain available.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Borrow \$1\.00/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Review resuming borrowing' })).toBeDisabled();
  await page.getByRole('tab', { name: 'Repay', exact: true }).click();
  await page.getByLabel('Amount to repay', { exact: true }).fill('1');
  await expect(page.getByRole('button', { name: /^Repay \$1\.00/ })).toBeEnabled();
});

test('application-only deployment is disclosed and cannot enable default treasury execution', async ({ context, page }) => {
  const api = await mockApi(context);
  api.health = { ...api.health, treasuryAddress: null, mandateEnforced: false, executionReady: false };
  await page.goto('/mandate');
  await expect(page.getByText('APPLICATION CHECKS ONLY', { exact: true })).toBeVisible();
  await expect(page.getByText('Application checks only; vault deployment required.', { exact: false })).toBeVisible();
  await page.goto('/earnings');
  await expect(page.getByText('A verified treasury vault is required before treasury actions can execute. Review mandate and deployment.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review pending allocations' })).toBeDisabled();
  expect(api.posts).toHaveLength(0);
});

test('allocation confirmation submits only the quote reviewed in the hydrated interface', async ({ context, page }) => {
  const api = await mockApi(context);
  await page.goto('/earnings');
  await page.getByRole('button', { name: 'Review pending allocations' }).click();
  const review = page.getByRole('region', { name: 'Transaction review' });
  await expect(review).toContainText('raw tokens 160000000000000000');
  await review.getByRole('button', { name: 'Confirm execution' }).click();
  await expect.poll(() => api.posts.filter(request => request.path === '/api/treasury/allocate')).toHaveLength(1);
  expect(api.posts.find(request => request.path === '/api/treasury/allocate')?.body).toEqual({ quoteId: 'reviewed-browser-quote' });
});

test('fresh NAV cannot bypass a persisted pause; explicit review resumes borrowing after reopening', async ({ context, page }) => {
  const api = await mockApi(context);
  api.position.weekendBorrowPaused = true; api.position.weekendDeriskWindow = true;
  await page.goto('/credit');
  await page.getByLabel('Amount to borrow', { exact: true }).fill('1');
  await expect(page.getByRole('button', { name: /^Borrow \$1\.00/ })).toBeDisabled();
  const resume = page.getByRole('button', { name: 'Review resuming borrowing' });
  await expect(resume).toBeDisabled();
  api.position.weekendDeriskWindow = false;
  await page.getByRole('button', { name: 'Refresh treasury data', exact: true }).click();
  await expect(resume).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Borrow \$1\.00/ })).toBeDisabled();
  await resume.click();
  await page.getByRole('region', { name: 'Transaction review' }).getByRole('button', { name: 'Confirm execution' }).click();
  await expect(page.getByRole('button', { name: /^Borrow \$1\.00/ })).toBeEnabled();
  expect(api.posts.find(request => request.path === '/api/borrowing/resume')?.body).toEqual({});
});

test('stock supply keeps wallet and posted collateral distinct until the service reports confirmation', async ({ context, page }) => {
  const api = await mockApi(context);
  let confirmSupply!: () => void;
  const pendingReceipt = new Promise<void>(resolve => { confirmSupply = resolve; });
  api.supply = async route => {
    await pendingReceipt;
    api.position = { ...api.position, collateralUsdc: 125, tNvdacWalletRaw: '0', tNvdacWalletUi: 0, tNvdacWalletValueUsdc: 0, ltvPct: 16, ltvBps: 1600 };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ txHash: TX_HASH, position: api.position, executions: [{ kind: 'supply', amountUsdc: 25, txHash: TX_HASH }] }) });
  };
  await page.goto('/overview');
  const holdings = page.getByRole('table', { name: 'Holdings by location — values are not interchangeable' });
  await page.getByRole('button', { name: 'Review supplying available stock' }).click();
  const review = page.getByRole('region', { name: 'Transaction review' });
  await expect(review).toContainText('1000000000000000000');
  await expect(review).toContainText('Estimated Sepolia collateral value supplied: $25.00');
  await expect(holdings.getByRole('row').filter({ hasText: 'tNVDAc test collateral' })).toContainText('$100.00');
  await review.getByRole('button', { name: 'Confirm execution' }).click();
  await expect.poll(() => api.posts.filter(request => request.path === '/api/treasury/supply')).toHaveLength(1);
  expect(api.posts.find(request => request.path === '/api/treasury/supply')?.body).toEqual({ stockRaw: '1000000000000000000' });
  await expect(holdings.getByRole('row').filter({ hasText: 'tNVDAc test collateral' })).toContainText('$100.00');
  await expect(holdings.getByRole('row').filter({ hasText: 'tNVDAc test stock' })).toContainText('1.0000 tokens');
  confirmSupply();
  await expect(holdings.getByRole('row').filter({ hasText: 'tNVDAc test collateral' })).toContainText('$125.00');
  await expect(holdings.getByRole('row').filter({ hasText: 'tNVDAc test stock' })).toContainText('0.0000 tokens');
});

test('activity pages older events while all-time revenue remains independent of the loaded page', async ({ context, page }) => {
  const api = await mockApi(context);
  api.ledger = Array.from({ length: 75 }, (_, index) => ({ id: `entry-${index}`, ts: new Date(Date.now() - index * 1000).toISOString(), type: 'earn', amountUsdc: 5, detail: `Payment ${index}`, txHash: null, mode: 'testnet', execution: 'onchain' }));
  await page.goto('/activity');
  const revenue = page.getByText('Revenue received · all time', { exact: true }).locator('..');
  await expect(revenue).toContainText('$800.00');
  await expect(page.getByText(/50 loaded of 75/)).toBeVisible();
  await page.getByRole('button', { name: 'Load older activity', exact: true }).click();
  await expect(page.getByText(/75 loaded of 75/)).toBeVisible();
  await page.getByRole('button', { name: 'Show more loaded activity', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Payment 74' })).toBeVisible();
  await expect(revenue).toContainText('$800.00');
});


test('debt card identifies the agent borrower and test lender without rounding small daily interest to zero', async ({ context, page }) => {
  const api = await mockApi(context);
  api.position.debtUsdc = 5.501068;
  await page.goto('/overview');
  const card = page.locator('article.metric-card').filter({ has: page.getByRole('heading', { name: 'Agent treasury debt', exact: true }) });
  await expect(card).toContainText('$5.50');
  await expect(card).toContainText('<$0.01/day estimated');
  await card.getByText('Borrower and lender', { exact: true }).click();
  await expect(card).toContainText('seller agent treasury');
  await expect(card.getByRole('link', { name: 'Lender: TestLendingHub' })).toHaveAttribute('href', `https://sepolia.basescan.org/address/${api.health.testLendingHub}`);
  expect(api.posts).toHaveLength(0);
});

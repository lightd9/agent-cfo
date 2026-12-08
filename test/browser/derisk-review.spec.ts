import { expect, test } from '@playwright/test';
import { mockApi, TX_HASH } from './fixtures';

test('de-risk approval shows the stricter owner target, freezes its maximum and rejects changed requirements', async ({ context, page }) => {
  const api = await mockApi(context);
  Object.assign(api.position, { debtUsdc: 25, ltvPct: 25, ltvBps: 2500, maxAgentLtvBps: 1000 });
  api.health.maxAgentLtvBps = 1000;
  let submitted: unknown;
  await context.route('**/api/friday-derisk', async route => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ txHash: TX_HASH, repaidUsdc: 15.00004 }) });
  });
  await page.goto('/credit');
  await page.getByRole('button', { name: 'De-risk to 10%', exact: true }).click();
  const review = page.getByRole('region', { name: 'Transaction review' });
  await expect(review).toContainText('Repayment: up to $15.01 test USDC');
  await expect(review).toContainText('Reviewed target: 10% LTV');
  await expect(review).toContainText('Estimated debt after: $10.00');
  const confirm = review.getByRole('button', { name: 'Confirm execution', exact: true });
  await expect(confirm).toBeEnabled();

  api.position.debtUsdc = 25.010001;
  await page.getByRole('button', { name: 'Refresh treasury data', exact: true }).click();
  await expect(review).toContainText('Required repayment exceeds the reviewed maximum');
  await expect(confirm).toBeDisabled();
  await expect(review).toContainText('Repayment: up to $15.01 test USDC');

  api.position.debtUsdc = 25.00004;
  api.position.maxAgentLtvBps = 2000;
  await page.getByRole('button', { name: 'Refresh treasury data', exact: true }).click();
  await expect(review).toContainText('The owner de-risk target changed');
  await expect(confirm).toBeDisabled();

  api.position.maxAgentLtvBps = 1000;
  await page.getByRole('button', { name: 'Refresh treasury data', exact: true }).click();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect.poll(() => submitted).toEqual({ targetLtvBps: 1000, maxRepaymentUsdc: 15.01 });
});

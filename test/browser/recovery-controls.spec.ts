import { expect, test } from '@playwright/test';
import { mockApi, mockWallet, TX_HASH } from './fixtures';

test('checkout refuses owner and operator wallets before requesting a signature', async ({ context, page }) => {
  const api = await mockApi(context); await mockWallet(context);
  api.health.ownerWallet = `0x${'9'.repeat(40)}`;
  await page.goto('/brief');
  await page.getByRole('button', {name:'Request paid brief'}).click();
  for (const address of [api.health.operatorWallet, api.health.ownerWallet]) {
    await page.evaluate(account => { (window as any).__mockWallet.account = account; }, address);
    await page.getByRole('button', {name:'Connect buyer wallet for review'}).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('operator and owner cannot pay themselves');
    expect(await page.evaluate(() => (window as any).__mockWallet.signatures)).toBe(0);
    expect(api.paidSubmissions).toBe(0);
  }
});

test('authenticated reconciliation stays usable when the current operator mandate is revoked', async ({context, page}) => {
  const api = await mockApi(context);
  const pending = {kind:'repay', amountUsdc:1, txHash:TX_HASH, phase:'prepared', createdAt:new Date().toISOString()};
  Object.assign(api.health, {pendingExecution:pending, mandateEnforced:false, executionReady:false, mutationAuthenticationConfigured:true});
  api.position.pendingExecution = pending;
  let authorization: string | undefined;
  let requestBody: unknown;
  await context.route('**/api/treasury/reconcile', async route => {
    authorization = route.request().headers()['x-agent-token'];
    requestBody = route.request().postDataJSON();
    api.position.pendingExecution = null; api.health.pendingExecution = null;
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({position:api.position,pendingExecution:null})});
  });
  await page.goto('/overview');
  const reconcile = page.getByRole('button', {name:'Reconcile original transaction',exact:true});
  await expect(reconcile).toBeDisabled();
  await page.getByLabel('Operator access token',{exact:true}).fill('private-operator-token');
  await expect(reconcile).toBeEnabled();
  await reconcile.click();
  await expect.poll(() => authorization).toBe('private-operator-token');
  expect(requestBody).toEqual({});
  await expect(page.getByText('Original transaction reconciliation completed. Inspect the refreshed activity and position.',{exact:true})).toBeVisible();
  expect(api.posts.filter(request => request.path !== '/api/treasury/reconcile')).toHaveLength(0);
});

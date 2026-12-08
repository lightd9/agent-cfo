import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockApi, mockWallet, PAID_BRIEF, PENDING_KEY, PURCHASES_KEY, RECOVERY_TOKEN, seedExpiredPayment, TX_HASH } from './fixtures';

// This checked report is a public sample, never an onchain purchase fixture.
const REFERENCE = JSON.parse(readFileSync(new URL('../../docs/research/reference-brief.json', import.meta.url), 'utf8'));
async function publicSample(context: Parameters<typeof mockApi>[0]) {
  await context.route('**/api/brief/sample', route => route.fulfill({ json: { sample: REFERENCE, saleAvailable: false } }));
}

test('public checkout makes the bounded machine task primary and cannot open a wallet prompt in either tab', async ({ context, page }) => {
  const api = await mockApi(context); await publicSample(context); await mockWallet(context);
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto('/brief');
    await expect(tab.getByRole('heading', { name: 'Give your agent one bounded task' })).toBeVisible();
    await expect(tab.getByText('node --env-file-if-exists=.private/buyer.env --import tsx scripts/buyer-agent.mjs', { exact: true })).toBeVisible();
    await expect(tab.getByText('Browser checkout is awaiting real wallet verification.', { exact: false })).toBeVisible();
    await expect(tab.getByRole('button', { name: 'Request paid brief' })).toHaveCount(0);
    await expect(tab.getByRole('button', { name: 'Pay $5 test USDC with wallet' })).toHaveCount(0);
    expect(await tab.evaluate(() => (window as any).__mockWallet.signatures)).toBe(0);
  }
  expect(api.paidSubmissions).toBe(0);
});

test('checked public sample renders faithful figures, dated evidence and navigable citations without requesting payment', async ({ context, page }) => {
  const api = await mockApi(context); await publicSample(context);
  await page.goto('/brief');
  await expect(page.getByText('SHA-256 matches', { exact: true })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(REFERENCE.payload.facts.length + 1);
  const revenue = REFERENCE.payload.facts[0];
  await expect(page.getByRole('cell', { name: `$${new Intl.NumberFormat('en-US').format(revenue.value)} USD`, exact: true })).toBeVisible();
  await page.getByText('Read the full public sample: arguments, risks and sources', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bull case', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bear case', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'NVDAc token reference', exact: true })).toBeVisible();
  const citation = page.getByRole('link', { name: `Source ${revenue.sourceIds[0]}`, exact: true }).first();
  const target = await citation.getAttribute('href');
  expect(await page.locator(`[id="${target!.slice(1)}"]`).count()).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(api.paidSubmissions).toBe(0);
});

test('legacy paid template and private receipt survive tab closure and use authorized retrieval', async ({ context, page }) => {
  const api = await mockApi(context);
  await context.addInitScript(({ key, brief, token, hash }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([{ txHash: hash, recoveryToken: token, receivedAt: '2026-12-07T12:00:00Z', brief }]));
  }, { key: PURCHASES_KEY, brief: PAID_BRIEF, token: RECOVERY_TOKEN, hash: TX_HASH });
  await page.goto(`/brief/read?txHash=${TX_HASH}`);
  await expect(page.getByText('Legacy purchased template', { exact: true })).toBeVisible();
  await expect(page.getByText(PAID_BRIEF.thesis)).toBeVisible();
  expect(api.paidSubmissions).toBe(0);
  expect(await page.evaluate(key => localStorage.getItem(key), PENDING_KEY)).toBeNull();
  const saved = JSON.parse((await page.evaluate(key => localStorage.getItem(key), PURCHASES_KEY))!);
  expect(saved[0].recoveryToken).toBe(RECOVERY_TOKEN);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(`/brief/read?txHash=${TX_HASH}`);
  await expect(reopened.getByText(PAID_BRIEF.thesis)).toBeVisible();
  await reopened.getByRole('button', { name: 'Retrieve this brief from service' }).click();
  await expect(reopened.getByRole('status')).toContainText('Paid brief retrieved');
  expect(api.receiptAuthorizations).toEqual([`Bearer ${RECOVERY_TOKEN}`]);
  await expect(reopened.getByText(RECOVERY_TOKEN, { exact: true })).toHaveCount(0);
  await reopened.getByText('Keep a recovery backup', { exact: true }).click();
  const download = reopened.waitForEvent('download');
  await reopened.getByRole('button', { name: 'Download receipt backup' }).click();
  expect((await download).suggestedFilename()).toMatch(/^brief-receipt-/);
  expect(api.paidSubmissions).toBe(0);
});

test('an expired authorization can prove unpaid without enabling the unverified public browser purchase path', async ({ context, page }) => {
  const api = await mockApi(context); api.reconcile = 'unpaid';
  await publicSample(context);
  const header = await seedExpiredPayment(context);
  await page.goto('/brief');
  await page.getByRole('button', { name: 'Reconcile expired authorization' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'verified that the expired authorization was unused' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request paid brief' })).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem(key), PENDING_KEY)).toBeNull();
  expect(api.posts.find(request => request.path === '/api/brief/reconcile')?.payment).toBe(header);
  await expect(page.getByRole('heading', { name: 'Give your agent one bounded task' })).toBeVisible();
  expect(api.paidSubmissions).toBe(0);
});

test('unresolved expired settlement retains the original authorization and blocks another purchase', async ({ context, page }) => {
  const api = await mockApi(context); await publicSample(context); await seedExpiredPayment(context);
  await page.goto('/brief');
  await page.getByRole('button', { name: 'Reconcile expired authorization' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Settlement remains unresolved');
  await expect(page.getByRole('button', { name: 'Request paid brief' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry original payment' })).toBeEnabled();
  expect(await page.evaluate(key => localStorage.getItem(key), PENDING_KEY)).toBeTruthy();
  expect(api.paidSubmissions).toBe(0);
});

test('a purchased research revision has a readable report and receipt backup bound to its content hash', async ({ context, page }) => {
  await mockApi(context);
  const brief = { ...PAID_BRIEF, artifact: REFERENCE, orderId: 'fixture-research-order' };
  await context.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: PURCHASES_KEY, value: [{ txHash: TX_HASH, recoveryToken: RECOVERY_TOKEN, receivedAt: '2026-12-07T12:00:00Z', brief }],
  });
  await page.goto(`/brief/read?txHash=${TX_HASH}`);
  await expect(page.getByText('SHA-256 matches', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What would change the thesis' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Coverage and limitations' })).toBeVisible();
  await expect(page.getByText(RECOVERY_TOKEN, { exact: true })).toHaveCount(0);
  await page.getByText('Keep a recovery backup', { exact: true }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download receipt backup' }).click();
  const file = await (await downloaded).path();
  const receipt = JSON.parse(readFileSync(file!, 'utf8'));
  expect(receipt.artifact.artifactHash).toBe(REFERENCE.artifactHash);
  expect(receipt.artifact.artifactId).toBe(REFERENCE.artifactId);
  expect(receipt.orderId).toBe('fixture-research-order');
  expect(receipt.recoveryToken).toBe(RECOVERY_TOKEN);
});

test('a downloaded receipt backup restores the same researched report into a fresh browser', async ({ context, page }) => {
  const api = await mockApi(context);
  const orderId = 'fixture-research-order';
  const paidResearch = { ...PAID_BRIEF, artifact: REFERENCE, orderId };
  api.retrievalBrief = paidResearch;
  const receivedAt = '2026-12-07T12:00:00.000Z';
  const backup = {
    version: 2, txHash: TX_HASH, recoveryToken: RECOVERY_TOKEN, receivedAt, orderId,
    artifact: { schemaVersion: 'nvda-research-v1', artifactId: REFERENCE.artifactId, artifactHash: REFERENCE.artifactHash, revision: REFERENCE.payload.revision },
    legacyTemplate: false,
  };
  await page.goto('/brief/read');
  await page.getByText('Recover using a receipt backup', { exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: 'private-receipt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.locator('.checkout-message[role="status"]')).toContainText('Paid brief retrieved and saved');
  await expect(page.getByText('SHA-256 matches', { exact: true })).toBeVisible();
  expect(api.receiptAuthorizations).toEqual([`Bearer ${RECOVERY_TOKEN}`]);
  expect(api.paidSubmissions).toBe(0);
  await expect(page.getByText(RECOVERY_TOKEN, { exact: true })).toHaveCount(0);
  const stored = JSON.parse((await page.evaluate(key => localStorage.getItem(key), PURCHASES_KEY))!);
  expect(stored).toHaveLength(1);
  expect(stored[0].txHash).toBe(TX_HASH);
  expect(stored[0].receivedAt).toBe(receivedAt);
  expect(stored[0].brief.artifact.artifactHash).toBe(REFERENCE.artifactHash);
});

test('a downloaded receipt backup cannot replace a good saved report with same-metadata tampered content', async ({ context, page }) => {
  const api = await mockApi(context);
  const good = { ...PAID_BRIEF, artifact: REFERENCE, orderId: 'fixture-research-order' };
  const changed = structuredClone(REFERENCE); changed.payload.facts[0].value++;
  api.retrievalBrief = { ...PAID_BRIEF, artifact: changed, orderId: 'fixture-research-order' };
  const originalSaved = [{ txHash: TX_HASH, recoveryToken: RECOVERY_TOKEN, receivedAt: '2026-12-07T12:00:00.000Z', brief: good }];
  await context.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: PURCHASES_KEY, value: originalSaved });
  const backup = {
    version: 2, txHash: TX_HASH, recoveryToken: RECOVERY_TOKEN,
    artifact: { schemaVersion: 'nvda-research-v1', artifactId: REFERENCE.artifactId, artifactHash: REFERENCE.artifactHash, revision: REFERENCE.payload.revision },
  };
  await page.goto('/brief/read');
  await page.getByText('Recover using a receipt backup', { exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: 'tampered-receipt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.locator('.checkout-error')).toContainText('integrity check');
  const stored = JSON.parse((await page.evaluate(key => localStorage.getItem(key), PURCHASES_KEY))!);
  expect(stored).toEqual(originalSaved);
});

test('a saved report with a mismatched payload hash is withheld while private recovery remains available', async ({ context, page }) => {
  await mockApi(context);
  const changed = structuredClone(REFERENCE); changed.payload.facts[0].value++;
  await context.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: PURCHASES_KEY, value: [{ txHash: TX_HASH, recoveryToken: RECOVERY_TOKEN, receivedAt: '2026-12-07T12:00:00Z', brief: { ...PAID_BRIEF, artifact: changed } }],
  });
  await page.goto('/brief/read');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('does not match its artifact hash');
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retrieve this brief from service' })).toBeEnabled();
});


test('recovery cannot submit before client hydration attaches the private retrieval handler', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/brief/read');
    await page.getByText('Recover using a receipt backup', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Retrieve paid brief', exact: true })).toBeDisabled();
    await expect(page.locator('input[type="file"]')).toBeDisabled();
  } finally { await context.close(); }
});

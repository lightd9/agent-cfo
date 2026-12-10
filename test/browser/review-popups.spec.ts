import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockApi } from './fixtures';

const reference = JSON.parse(readFileSync(new URL('../../docs/research/reference-brief.json', import.meta.url), 'utf8'));

for (const viewport of [{ width: 1280, height: 900 }, { width: 375, height: 667 }]) {
  test(`execution review stays in the viewport and cancels without submitting at ${viewport.width}px`, async ({ context, page }) => {
    const api = await mockApi(context);
    await context.addInitScript(() => localStorage.setItem('agent-cfo:last-operation', 'Old transaction record'));
    await page.setViewportSize(viewport);
    await page.goto('/earnings');
    await expect(page.getByRole('heading', { name: 'Transaction record', exact: true })).toHaveCount(0);
    const opener = page.getByRole('button', { name: 'Review pending allocations', exact: true });
    await opener.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => scrollY);
    await opener.click();
    const dialog = page.getByRole('dialog', { name: /^Review / });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('raw tokens 160000000000000000');
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
    const confirm = dialog.getByRole('button', { name: 'Confirm execution', exact: true });
    await expect(confirm).toBeVisible();
    const cancelBox = (await cancel.boundingBox())!;
    const confirmBox = (await confirm.boundingBox())!;
    expect(confirmBox.x - cancelBox.x - cancelBox.width).toBeGreaterThanOrEqual(11);
    expect(confirmBox.y + confirmBox.height).toBeLessThanOrEqual(viewport.height);
    await confirm.focus();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close transaction review' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    await opener.click();
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    expect(api.posts).toHaveLength(0);
  });
}

test('financial fact Details opens inside the viewport without changing the table size', async ({ context, page }) => {
  await context.route('**/api/brief/sample', route => route.fulfill({ json: { sample: reference, saleAvailable: false } }));
  await page.goto('/brief');
  const table = page.getByRole('table');
  const trigger = page.getByRole('button', { name: /^Show source locator/ }).first();
  await trigger.scrollIntoViewIfNeeded();
  const before = (await table.boundingBox())!;
  await trigger.hover();
  const popup = page.getByRole('tooltip');
  await expect(popup).toBeVisible();
  await expect(popup).toContainText(reference.payload.facts[0].locator);
  const box = (await popup.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  expect((await table.boundingBox())!.height).toBe(before.height);
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 667 });
  await trigger.click();
  await expect(popup).toBeVisible();
  const mobileBox = (await popup.boundingBox())!;
  expect(mobileBox.x).toBeGreaterThanOrEqual(0);
  expect(mobileBox.x + mobileBox.width).toBeLessThanOrEqual(375);
  expect(mobileBox.y + mobileBox.height).toBeLessThanOrEqual(667);
});

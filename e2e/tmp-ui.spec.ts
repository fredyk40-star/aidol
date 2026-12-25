import { expect, test } from '@playwright/test';

test('dashboard and notes work in local-only mode', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.screenshot({ path: 'test-results/ui-dashboard-desktop.png', fullPage: true });

  await page.getByRole('link', { name: 'Notes' }).first().click();
  await expect(page.getByRole('heading', { name: 'Notes', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'New note' }).first().click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill(
    'Present perfect: I have finished. The action is complete and the result matters now.',
  );
  await page.getByRole('textbox', { name: 'Tags', exact: true }).fill('grammar, tense');
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.screenshot({ path: 'test-results/ui-notes-desktop.png', fullPage: true });

  await page.reload();
  await expect(page.getByText('Present perfect: I have finished').first()).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await page.screenshot({ path: 'test-results/ui-settings-desktop.png', fullPage: true });
});

test('mobile layout shows the bottom navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await page.screenshot({ path: 'test-results/ui-dashboard-mobile.png', fullPage: true });

  await page.goto('/notes');
  await page.getByRole('button', { name: 'New note' }).first().click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Mobile note about reported speech.');
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.screenshot({ path: 'test-results/ui-notes-mobile.png', fullPage: true });
});

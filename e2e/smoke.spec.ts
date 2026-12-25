import { expect, test } from '@playwright/test';

/**
 * Smoke tests for the public surface. They need no account and no AI key.
 * Authenticated flows (notes sync, AI chat) are covered by unit tests and must
 * be checked by hand with a real account, because the suite never invents
 * credentials.
 */

test('a protected page redirects to sign in', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
});

test('the sign-in page offers password and email-link sign in', async ({ page }) => {
  await page.goto('/login');

  await expect(page.getByRole('tab', { name: 'Password' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.getByRole('tab', { name: 'Email link' }).click();
  await expect(page.getByRole('button', { name: 'Send sign-in link' })).toBeVisible();
});

test('the API routes reject anonymous requests', async ({ request }) => {
  const pull = await request.get('/api/sync/pull');
  expect(pull.status()).toBe(401);
  expect((await pull.json()).error.code).toBe('unauthenticated');

  const push = await request.post('/api/sync/push', { data: { deviceId: 'x', operations: [] } });
  expect(push.status()).toBe(401);

  const chat = await request.post('/api/ai/chat', {
    data: { messages: [{ role: 'user', content: 'hi' }] },
  });
  expect(chat.status()).toBe(401);
});

test('health reports configuration without secrets', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);

  const body = await response.json();
  expect(body.status).toBe('ok');
  expect(['configured', 'missing']).toContain(body.supabase);
  expect(Array.isArray(body.ai.configuredProviders)).toBe(true);
  expect(JSON.stringify(body)).not.toMatch(/sk-|eyJ/);
});

test('the manifest and icons are served', async ({ request }) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(200);

  const body = await manifest.json();
  expect(body.name).toBe('ENGLISH AIdol');
  expect(body.display).toBe('standalone');

  const icon = await request.get('/icons/icon-192.png');
  expect(icon.status()).toBe(200);
  expect(icon.headers()['content-type']).toContain('image/png');
});

test('the offline page loads from the cache after one visit', async ({ page, context }) => {
  await page.goto('/offline');
  await expect(page.getByRole('heading', { name: /not cached yet/i })).toBeVisible();

  // Wait for the service worker to take control of the page.
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole('heading', { name: /not cached yet/i })).toBeVisible();

  await context.setOffline(false);
});

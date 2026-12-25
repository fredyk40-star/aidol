import { expect, test, type APIRequestContext } from '@playwright/test';

/**
 * Smoke tests for the public surface. They need no account and no AI key.
 * Authenticated flows (notes sync, AI chat) are covered by unit tests and must
 * be checked by hand with a real account, because the suite never invents
 * credentials.
 *
 * The app has two valid modes: local-only (Supabase env missing) and cloud
 * configured. Assertions follow `/api/health` so the suite passes in both.
 */

async function isSupabaseConfigured(request: APIRequestContext): Promise<boolean> {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { supabase: string };
  return body.supabase === 'configured';
}

test('a protected page requires sign in when auth is configured', async ({ page, request }) => {
  const configured = await isSupabaseConfigured(request);
  await page.goto('/dashboard');

  if (configured) {
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
  } else {
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole('heading', { name: /good (morning|afternoon|evening)/i }),
    ).toBeVisible();
  }
});

test('the sign-in page explains the available sign-in path', async ({ page, request }) => {
  const configured = await isSupabaseConfigured(request);
  await page.goto('/login');

  if (configured) {
    await expect(page.getByRole('tab', { name: 'Password' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.getByRole('tab', { name: 'Email link' }).click();
    await expect(page.getByRole('button', { name: 'Send sign-in link' })).toBeVisible();
  } else {
    await expect(page.getByText('Supabase is not configured')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue without an account' })).toBeVisible();
  }
});

test('the API routes reject requests without a session', async ({ request }) => {
  const configured = await isSupabaseConfigured(request);
  const expectedStatus = configured ? 401 : 503;
  const expectedCode = configured ? 'unauthenticated' : 'not_configured';

  const pull = await request.get('/api/sync/pull');
  expect(pull.status()).toBe(expectedStatus);
  expect((await pull.json()).error.code).toBe(expectedCode);

  const push = await request.post('/api/sync/push', { data: { deviceId: 'x', operations: [] } });
  expect(push.status()).toBe(expectedStatus);
  expect((await push.json()).error.code).toBe(expectedCode);

  const chat = await request.post('/api/ai/chat', {
    data: { messages: [{ role: 'user', content: 'hi' }] },
  });
  expect(chat.status()).toBe(expectedStatus);
  expect((await chat.json()).error.code).toBe(expectedCode);
});

test('local-only mode exposes the Phase 2 study screens', async ({ page, request }) => {
  test.skip(await isSupabaseConfigured(request), 'Only applies when Supabase is not configured.');

  await page.goto('/dashboard');
  await expect(page.getByRole('link', { name: 'Open progress' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vocabulary' }).first()).toBeVisible();

  for (const [path, title] of [
    ['/progress', 'Progress'],
    ['/vocabulary', 'Vocabulary'],
    ['/flashcards', 'Flashcards'],
    ['/reading', 'Reading'],
    ['/lessons', 'Lessons'],
    ['/listening', 'Listening'],
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  }

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Offline storage' })).toBeVisible();
  await expect(page.getByText('Persistent storage:')).toBeVisible();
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

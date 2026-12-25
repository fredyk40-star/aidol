import { expect, test } from '@playwright/test';

const pages = [
  ['/writing', 'Writing'],
  ['/speaking', 'Speaking'],
  ['/tutor', 'AI Tutor'],
  ['/assessments', 'Assessments'],
  ['/library', 'Library'],
  ['/tools', 'Tools'],
];

test('new learning areas load in local-only mode', async ({ page, request }) => {
  const health = await request.get('/api/health');
  const body = (await health.json()) as { supabase: string };
  test.skip(body.supabase === 'configured', 'Only applies when Supabase is not configured.');

  for (const [path, title] of pages) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  }
});
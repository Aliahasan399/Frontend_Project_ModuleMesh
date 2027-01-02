import { expect, test, type Page } from '@playwright/test';

/**
 * Control-plane smoke tests. These run against the production build served by
 * `scripts/preview.mjs`. They verify the host shell renders, every control-plane page
 * is reachable from the navigation, and no console errors are thrown.
 */

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

test.describe('host shell and control plane', () => {
  test('boots the overview with no console errors', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
    await expect(page.getByText('One platform. Independent applications.')).toBeVisible();
    expect(errors, `console errors: ${errors.join(' | ')}`).toEqual([]);
  });

  test('navigates to every control-plane page', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const pages: Array<[string, string]> = [
      ['/architecture', 'Architecture Map'],
      ['/registry', 'Application Registry'],
      ['/playground', 'Runtime Playground'],
      ['/dependencies', 'Dependency Inspector'],
      ['/events', 'Event Bus'],
      ['/isolation', 'State & CSS Isolation Lab'],
      ['/routes', 'Route Sandbox'],
      ['/releases', 'Release Manager'],
      ['/diagnostics', 'Diagnostics Center'],
      ['/docs', 'Developer Documentation'],
      ['/settings', 'Settings'],
    ];
    for (const [path, heading] of pages) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
    expect(errors, `console errors: ${errors.join(' | ')}`).toEqual([]);
  });

  test('opens the command palette with the keyboard shortcut', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeHidden();
  });

  test('renders a not-found page for an unknown route', async ({ page }) => {
    await page.goto('/definitely-not-a-route');
    await expect(page.getByText(/No route matches/i)).toBeVisible();
  });
});

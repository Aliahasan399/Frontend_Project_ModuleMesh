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

  test('opens the command palette with both keyboard shortcuts', async ({ page }) => {
    await page.goto('/');
    // The global shortcut listener is attached when the shell mounts. Wait for the
    // shell's primary navigation (rendered in that same commit) before dispatching a
    // shortcut, so the keypress is never sent before the app can receive it.
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();

    const palette = page.getByRole('dialog', { name: 'Command palette' });

    // Ctrl+K (Windows/Linux) opens the palette; Escape closes it.
    await page.keyboard.press('Control+k');
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();

    // Meta+K (the macOS "Cmd+K" equivalent) opens it as well; Escape closes it.
    await page.keyboard.press('Meta+k');
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  });

  test('renders a not-found page for an unknown route', async ({ page }) => {
    await page.goto('/definitely-not-a-route');
    await expect(page.getByText(/No route matches/i)).toBeVisible();
  });
});

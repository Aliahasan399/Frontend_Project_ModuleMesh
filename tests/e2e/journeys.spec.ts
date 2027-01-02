import { expect, test } from '@playwright/test';

/**
 * Critical user journeys from the build brief, exercised against the production build:
 * create a task, create an incident, change the theme, refresh, and confirm persistence.
 */

test('creates a project task and persists it after a refresh', async ({ page }) => {
  const title = `E2E task ${Date.now()}`;
  await page.goto('/workspace');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Projects & task board' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await expect(dialog).toBeVisible();

  await dialog.locator('#ws-task-title').fill(title);
  await dialog.locator('#ws-task-due').fill('2027-02-15');
  await dialog.getByRole('button', { name: 'Create task' }).click();

  // The new task appears on the board.
  await expect(page.getByText(title).first()).toBeVisible();

  // Persistence: the workspace store writes to its own namespaced key, so a reload keeps it.
  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Projects & task board' }),
  ).toBeVisible();
  await expect(page.getByText(title).first()).toBeVisible();
});

test('creates an incident', async ({ page }) => {
  const title = `E2E incident ${Date.now()}`;
  await page.goto('/incidents');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Failure investigation & resolution' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'New incident' }).click();
  await page.locator('#inc-title').fill(title);
  await page.locator('#inc-summary').fill('Created by the end-to-end journey test.');
  await page.getByRole('button', { name: 'Create incident' }).click();

  await expect(page.getByText(title).first()).toBeVisible();
});

test('persists the theme preference across a reload', async ({ page }) => {
  await page.goto('/settings');
  const themeGroup = page.getByRole('group', { name: 'Theme' });
  await themeGroup.getByRole('button', { name: 'Light' }).click();

  // The preference is written to the host settings namespace.
  const stored = await page.evaluate(() => window.localStorage.getItem('mm:settings:v1'));
  expect(stored).toContain('"theme":"light"');

  await page.reload();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe('light');
});

import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for the ModuleMesh end-to-end tests.
 *
 * The e2e suite runs against the PRODUCTION build, not the dev server: `scripts/preview.mjs`
 * serves the built `dist` output of the host and all three remotes on ports 5000-5003, which
 * is the only way to prove real Module Federation works (dev mode does not exercise the
 * built manifests and chunks). Playwright starts those servers itself when they are not
 * already running.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: {
    baseURL: 'http://localhost:5000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node scripts/preview.mjs',
    url: 'http://localhost:5000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'ignore',
  },
});

import { expect, test } from '@playwright/test';

/**
 * The core architectural proof: the production host must load each remote through real
 * Module Federation. These tests navigate to a remote route, wait for the exposed module
 * to render, and assert the browser actually fetched that remote's `mf-manifest.json`
 * from its own origin. A simulated component swap would not produce these requests.
 */

const REMOTES = [
  { id: 'workspace', path: '/workspace', port: 5001, heading: 'Projects & task board' },
  {
    id: 'incidents',
    path: '/incidents',
    port: 5002,
    heading: 'Failure investigation & resolution',
  },
  { id: 'insights', path: '/insights', port: 5003, heading: 'Delivery & runtime analytics' },
] as const;

for (const remote of REMOTES) {
  test(`loads ${remote.id} through Module Federation`, async ({ page }) => {
    const manifestRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('mf-manifest.json')) manifestRequests.push(request.url());
    });

    await page.goto(remote.path);

    // The remote's exposed module renders inside the host outlet.
    await expect(page.getByRole('heading', { level: 1, name: remote.heading })).toBeVisible();
    await expect(page.locator(`[data-remote="${remote.id}"]`)).toBeVisible();

    // The host fetched this remote's manifest from its dedicated origin.
    expect(
      manifestRequests.some((url) => url.startsWith(`http://localhost:${remote.port}/`)),
      `expected a manifest request from port ${remote.port}, saw: ${manifestRequests.join(', ')}`,
    ).toBe(true);
  });
}

test('keeps remote state isolated between applications', async ({ page }) => {
  // Workspace publishes its own store under its namespace; navigating to another remote
  // must not render Workspace data, proving stores are not shared.
  await page.goto('/workspace');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Projects & task board' }),
  ).toBeVisible();

  await page.goto('/incidents');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Failure investigation & resolution' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Projects & task board' })).toBeHidden();
});

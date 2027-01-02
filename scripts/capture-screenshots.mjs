#!/usr/bin/env node
/**
 * Captures documentation screenshots of the production build.
 *
 * Boots `scripts/preview.mjs` (host + three remotes on 5000-5003), waits for each page
 * to settle, and writes PNGs into `docs/screenshots/`. Remotes are loaded through real
 * Module Federation, so the captures show the actual federated applications.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'docs/screenshots');
mkdirSync(outDir, { recursive: true });

const HOST = 'http://localhost:5000';

/** Wait until a port accepts connections. */
async function waitForPort(port, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await fetch(HOST.replace('5000', String(port)), { method: 'HEAD' })
      .then(() => true)
      .catch(() => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Port ${port} did not come up in time`);
}

const server = spawn(process.execPath, [resolve(root, 'scripts/preview.mjs')], {
  cwd: root,
  stdio: 'ignore',
});

const cleanup = () => {
  try {
    server.kill();
  } catch {
    // already stopped
  }
};
process.on('exit', cleanup);
process.on('SIGINT', () => {
  cleanup();
  process.exit();
});

try {
  await waitForPort(5000);
  await waitForPort(5001);
  await waitForPort(5002);
  await waitForPort(5003);

  const browser = await chromium.launch();

  const shots = [
    { path: '/', name: '01-overview', wait: 'h1' },
    { path: '/architecture', name: '02-architecture-map', wait: 'h1' },
    { path: '/registry', name: '03-application-registry', wait: 'h1' },
    { path: '/playground', name: '04-runtime-playground', wait: 'h1' },
    { path: '/dependencies', name: '05-dependency-inspector', wait: 'h1' },
    { path: '/events', name: '06-event-bus', wait: 'h1' },
    { path: '/isolation', name: '07-state-css-lab', wait: 'h1' },
    { path: '/routes', name: '08-route-sandbox', wait: 'h1' },
    { path: '/releases', name: '09-release-manager', wait: 'h1' },
    { path: '/diagnostics', name: '10-diagnostics', wait: 'h1' },
    { path: '/workspace', name: '11-workspace-hub-remote', wait: '[data-remote="workspace"]' },
    { path: '/incidents', name: '12-incident-desk-remote', wait: '[data-remote="incidents"]' },
    { path: '/insights', name: '13-engineering-insights-remote', wait: '[data-remote="insights"]' },
    { path: '/settings', name: '14-settings', wait: 'h1' },
  ];

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  for (const shot of shots) {
    const page = await context.newPage();
    await page.goto(HOST + shot.path, { waitUntil: 'networkidle' });
    await page.waitForSelector(shot.wait, { timeout: 20_000 });
    // Give federation-loaded remotes a moment to paint.
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(outDir, `${shot.name}.png`), fullPage: false });
    console.log(`captured ${shot.name}.png`);
    await page.close();
  }

  // A couple of mobile captures to demonstrate responsive behaviour.
  const mobile = await browser.newContext({ ...devices['iPhone 13'] });
  for (const shot of [
    { path: '/', name: '15-overview-mobile' },
    { path: '/workspace', name: '16-workspace-mobile', wait: '[data-remote="workspace"]' },
  ]) {
    const page = await mobile.newPage();
    await page.goto(HOST + shot.path, { waitUntil: 'networkidle' });
    if (shot.wait) await page.waitForSelector(shot.wait, { timeout: 20_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(outDir, `${shot.name}.png`), fullPage: false });
    console.log(`captured ${shot.name}.png`);
    await page.close();
  }

  await browser.close();
  console.log(`\nDone. Screenshots written to docs/screenshots/`);
} finally {
  cleanup();
}

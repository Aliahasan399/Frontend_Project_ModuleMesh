import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
const requests = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));
page.on('request', (req) => { if (/mf-manifest|remoteEntry|WorkspaceApp|IncidentDeskApp|InsightsApp/.test(req.url())) requests.push(req.url()); });

await page.goto('http://localhost:5000/workspace', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
console.log('URL:', page.url());
console.log('H1:', await page.locator('h1').first().textContent().catch(() => 'none'));
console.log('Has board heading:', await page.getByText('Projects & task board').count());
console.log('Workspace cards:', await page.locator('[data-remote="workspace"] article').count());
console.log('Federation requests:', [...new Set(requests)].slice(0, 12));
console.log('Errors:', errors.slice(0, 10));
await page.screenshot({ path: 'D:/ra-temp/tmp/opencode/mm/.verify/workspace.png', fullPage: false });
await browser.close();

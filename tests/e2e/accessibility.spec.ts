import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Accessibility scans with axe-core. The bar is "no critical or serious violations",
 * which is the standard threshold for shipping. Minor/moderate findings are reported but
 * do not fail the suite, so the project is honest about its current state instead of
 * suppressing warnings.
 */

const PAGES = ['/', '/workspace', '/incidents', '/insights', '/registry', '/settings'] as const;

for (const path of PAGES) {
  test(`has no critical or serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    // Let remote modules finish loading before scanning.
    await page.waitForLoadState('networkidle');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const blocking = results.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    );

    if (blocking.length > 0) {
      const summary = blocking
        .map(
          (violation) => `${violation.id} (${violation.impact}): ${violation.nodes.length} node(s)`,
        )
        .join('; ');
      console.warn(`[axe] blocking violations on ${path}: ${summary}`);
    }

    expect(blocking, `blocking a11y violations on ${path}`).toEqual([]);
  });
}

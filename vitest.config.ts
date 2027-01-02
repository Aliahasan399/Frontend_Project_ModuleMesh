import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

/**
 * Root Vitest configuration for the whole workspace.
 *
 * Packages are resolved to their TypeScript source so unit tests run without first
 * building `dist`. The environment is `node` because every unit test here exercises
 * pure logic (schemas, compatibility rules, the event bus, the federation manager with
 * a fake adapter); none of them need a DOM.
 */
const source = (name: string): string =>
  fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@modulemesh/contracts': source('contracts'),
      '@modulemesh/event-contracts': source('event-contracts'),
      '@modulemesh/federation-utils': source('federation-utils'),
      '@modulemesh/design-tokens': source('design-tokens'),
      '@modulemesh/test-utils': source('test-utils'),
    },
  },
  test: {
    environment: 'node',
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
  },
});

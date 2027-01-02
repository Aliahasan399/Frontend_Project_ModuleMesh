import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  dependencies: Record<string, string>;
};

export default defineConfig({
  base: process.env.HOST_BASE_PATH || '/',
  define: {
    __HOST_VERSIONS__: JSON.stringify({
      react: packageJson.dependencies.react,
      'react-dom': packageJson.dependencies['react-dom'],
      'react-router': packageJson.dependencies['react-router'],
    }),
  },
  plugins: [
    react(),
    federation({
      name: 'modulemesh_host',
      filename: 'remoteEntry.js',
      manifest: true,
      // No static remotes: every remote is registered at runtime from the registry so
      // users can add, disable or re-point applications without rebuilding the host.
      remotes: {},
      // Shared singletons are the libraries that rely on a single runtime instance or
      // React context. Remote-only stores (zustand) are deliberately NOT shared so each
      // application keeps its own isolated state.
      shared: {
        react: { singleton: true },
        'react/': { singleton: true },
        'react-dom': { singleton: true },
        'react-dom/': { singleton: true },
        'react-router': { singleton: true },
      },
    }),
  ],
  server: { port: 5000, strictPort: true, cors: true },
  preview: { port: 5000, strictPort: true, cors: true },
  build: { target: 'chrome89' },
});

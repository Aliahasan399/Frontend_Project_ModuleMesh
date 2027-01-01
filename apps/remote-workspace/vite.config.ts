import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';

// Each remote is a complete Vite application that can also be deployed on its own.
// The public origin is derived from REMOTE_ORIGIN so preview, staging and production
// can point at different hosts without rebuilding the source.
const port = Number(process.env.REMOTE_PORT ?? 5001);
const origin = process.env.REMOTE_ORIGIN ?? `http://localhost:${port}`;

export default defineConfig({
  base: `${origin}/`,
  server: { port, strictPort: true, cors: true, origin },
  preview: { port, strictPort: true, cors: true },
  build: { target: 'chrome89' },
  plugins: [
    react(),
    federation({
      name: 'remote_workspace',
      filename: 'remoteEntry.js',
      manifest: true,
      exposes: {
        './WorkspaceApp': './src/WorkspaceApp.tsx',
      },
      shared: {
        react: { singleton: true },
        'react/': { singleton: true },
        'react-dom': { singleton: true },
        'react-dom/': { singleton: true },
        'react-router': { singleton: true },
      },
    }),
  ],
});

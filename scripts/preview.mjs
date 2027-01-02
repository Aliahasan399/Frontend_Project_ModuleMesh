#!/usr/bin/env node
/**
 * Serves the production build outputs on separate ports:
 *   5000 host, 5001 workspace, 5002 incidents, 5003 insights.
 *
 * This is a tiny static file server, not a dev server: it exists so `pnpm preview` can
 * demonstrate the real built artifacts working together without adding a dependency.
 * Each response sets CORS headers for the host origin because Module Federation fetches
 * manifests and chunks cross-origin in development and preview.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const HOST_PORT = Number(process.env.PREVIEW_HOST_PORT ?? 5000);

const apps = [
  { id: 'host', dir: 'apps/host/dist', port: HOST_PORT },
  {
    id: 'remote-workspace',
    dir: 'apps/remote-workspace/dist',
    port: Number(process.env.PREVIEW_WORKSPACE_PORT ?? 5001),
  },
  {
    id: 'remote-incidents',
    dir: 'apps/remote-incidents/dist',
    port: Number(process.env.PREVIEW_INCIDENTS_PORT ?? 5002),
  },
  {
    id: 'remote-insights',
    dir: 'apps/remote-insights/dist',
    port: Number(process.env.PREVIEW_INSIGHTS_PORT ?? 5003),
  },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

function startApp(app) {
  const dist = join(root, app.dir);
  if (!existsSync(dist)) {
    console.error(
      `[preview] Missing build output for ${app.id}: ${app.dir}. Run "pnpm build" first.`,
    );
    process.exitCode = 1;
    return;
  }

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', `http://localhost:${app.port}`);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';

    // Resolve inside dist only: reject path traversal outside the build directory.
    const candidate = normalize(join(dist, pathname));
    if (candidate !== dist && !candidate.startsWith(dist + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }

    let filePath = candidate;
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      // SPA fallback for the host; remotes only serve real files.
      if (app.id === 'host' && !extname(pathname)) {
        filePath = join(dist, 'index.html');
      } else {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
        return;
      }
    }

    const headers = {
      'content-type': MIME[extname(filePath)] ?? 'application/octet-stream',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    };
    response.writeHead(200, headers);
    createReadStream(filePath).pipe(response);
  });

  server.on('error', (error) => {
    console.error(`[preview] ${app.id} could not listen on ${app.port}: ${error.message}`);
    process.exitCode = 1;
  });

  server.listen(app.port, () => {
    console.log(`[preview] ${app.id.padEnd(18)} http://localhost:${app.port}`);
  });
}

for (const app of apps) startApp(app);
console.log(`[preview] Host control center: http://localhost:${HOST_PORT}`);

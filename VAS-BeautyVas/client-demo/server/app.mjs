import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

import { salonEntry } from './entry.mjs';
import { renderSalon } from './view.mjs';

const defaultRoot = fileURLToPath(new URL('../public/', import.meta.url));

// The landing page publishes only these packaged files, not its containing directory.
const assets = new Map([
  ['/assets/branding.js', 'text/javascript; charset=utf-8'],
  ['/style.css', 'text/css; charset=utf-8'],
  ['/assets/atelier-hero.webp', 'image/webp'],
  ['/assets/atelier-mark.svg', 'image/svg+xml'],
  ['/assets/serif.woff', 'font/woff'],
  ['/assets/sans.woff', 'font/woff'],
  ['/assets/sans-bold.woff', 'font/woff'],
  ['/assets/license-cormorant-garamond.txt', 'text/plain; charset=utf-8'],
  ['/assets/license-manrope.txt', 'text/plain; charset=utf-8'],
]);

function notFound(res) {
  res.status(404).end('Not found');
}

function createServiceClient(serviceOrigin, fetchImpl) {
  return async (action, fields) => {
    const response = await fetchImpl(new URL('/api', serviceOrigin).href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
    });
    if (!response.ok) {
      // salonEntry may fall back to the directory only if the default branch is missing.
      throw Object.assign(new Error('Salon unavailable'), { status: response.status });
    }
    return response.json();
  };
}

export function createSalonApp({
  root = defaultRoot,
  serviceOrigin = process.env.VAS_SERVICE_URL || 'http://127.0.0.1:4173',
  salonPort = 4174,
  fetchImpl = globalThis.fetch,
} = {}) {
  const upstream = new URL(serviceOrigin);
  if (
    !['http:', 'https:'].includes(upstream.protocol) ||
    upstream.username ||
    upstream.password ||
    upstream.pathname !== '/' ||
    upstream.search ||
    upstream.hash
  ) {
    throw new Error(
      'VAS_SERVICE_URL должен содержать только адрес HTTP(S) сервиса VAS без логина и пароля.',
    );
  }
  serviceOrigin = upstream.origin;

  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' https: " + serviceOrigin,
    "connect-src 'none'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  const app = express();
  const allowedHosts = new Set([`127.0.0.1:${salonPort}`, `localhost:${salonPort}`]);
  const request = createServiceClient(serviceOrigin, fetchImpl);

  app.disable('x-powered-by');
  app.enable('case sensitive routing');
  app.enable('strict routing');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': policy,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
    });
    if (!allowedHosts.has(req.headers.host)) return notFound(res);
    next();
  });

  app.get(['/', '/index.html'], async (req, res) => {
    const branch = new URL(req.originalUrl, serviceOrigin).searchParams.get('branch');
    if (branch !== null && (branch.length > 50 || !/^[a-z0-9-]+$/.test(branch)))
      return notFound(res);
    const showcase = await salonEntry(request, branch);
    const template = await readFile(join(root, 'index.html'), 'utf8');
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderSalon(template, showcase, serviceOrigin));
  });

  for (const [path, contentType] of assets) {
    const file = join(root, path.slice(1));
    app.get(path, async (_req, res) => {
      const data = await readFile(file);
      res.set({ 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      res.end(data);
    });
  }

  app.use((_req, res) => notFound(res));
  app.use((_error, _req, res, _next) => notFound(res));
  return app;
}

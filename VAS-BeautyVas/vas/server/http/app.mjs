import express, { Router } from 'express';
import { fileURLToPath } from 'node:url';
import { sessionCookie } from '../auth/credentials.mjs';
import { dispatchAction } from './api.mjs';
import { checkEnvelope, checkActionBody, portfolioBodyLimit, publicError } from './protocol.mjs';

const publicDirectory = fileURLToPath(new URL('../../public/', import.meta.url));
const spaRoutes = /^\/(?:admin\/?|(?:s|salon)\/[a-z0-9-]+\/?)?$/;
const assetRoutes = /^\/(?:vendor\/)?[a-z0-9_-]+\.(?:mjs|js|css|html|webp|ico)$/;
const assetTypes = {
  mjs: 'text/javascript',
  js: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  webp: 'image/webp',
  ico: 'image/x-icon',
};

function createApiRouter(db) {
  const router = Router({ caseSensitive: true, strict: true });

  const parseJson = express.json({
    limit: portfolioBodyLimit,
    strict: false, // Existing clients receive our own object/array validation errors.
    inflate: false,
    verify(req, _res, buffer) {
      // The upload ceiling is bytes; ordinary actions historically use JS string length.
      req.bodyCharacters = buffer.toString('utf8').length;
    },
  });

  router.all('/api', (req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    // Derive the target from the request destination, never from the browser's Origin.
    const expected = req.host ? new URL(req.protocol + '://' + req.host).origin : '';
    checkEnvelope(
      req.method,
      req.get('Origin'),
      expected,
      req.get('Content-Type'),
      req.get('Content-Length'),
    );
    next();
  });

  router.post('/api', parseJson, async (req, res) => {
    if (!req.bodyCharacters) throw new SyntaxError('Некорректный запрос');
    checkActionBody(req.body, req.bodyCharacters);
    const result = await dispatchAction(db, req.body, {
      local: true,
      cookie: req.get('Cookie'),
      ownerHeader: req.get('oai-authenticated-user-id'),
      clientIp: req.get('cf-connecting-ip'),
    });
    if (result.cookie !== undefined)
      res.set('Set-Cookie', sessionCookie(result.cookie, req.secure));
    res.status(result.status).json(result.data);
  });

  router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const { status, data } = publicError(err);
    res.status(status).json(data);
  });
  return router;
}

function notFound(_req, res) {
  res.status(404).type('text').send('Not found');
}

function servePublicFile(req, res, next) {
  const file = spaRoutes.test(req.path) ? 'index.html' : req.path.slice(1);
  res.sendFile(
    file,
    {
      root: publicDirectory,
      dotfiles: 'deny',
      cacheControl: false,
      lastModified: false,
      acceptRanges: false,
      etag: false,
      headers: {
        'Content-Type': assetTypes[file.split('.').pop()],
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    },
    (err) => {
      if (err && !res.headersSent) return notFound(req, res);
      if (err) next(err);
    },
  );
}

/** Build the HTTP app without opening a socket or starting the SMTP worker. */
export function createApp({ db, port = 4173, preview = false }) {
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.enable('case sensitive routing');
  app.enable('strict routing');
  // Only the managed preview's local reverse proxy may supply the public scheme and host.
  if (preview) app.set('trust proxy', 'loopback');

  app.use((req, res, next) => {
    const expectedPort = port || req.socket.localPort;
    if (
      !preview &&
      !['127.0.0.1:' + expectedPort, 'localhost:' + expectedPort].includes(req.get('Host'))
    ) {
      return res.status(403).end();
    }
    next();
  });
  app.use(createApiRouter(db));
  app.get([spaRoutes, assetRoutes], servePublicFile);
  app.use(notFound);
  return app;
}

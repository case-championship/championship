import { isUtf8 } from 'node:buffer';
import express, { Router } from 'express';
import { fileURLToPath } from 'node:url';
import { publicBaseUrl } from '../email/templates.mjs';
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

  // Bound expensive operations before a password check or a database snapshot.
  const buckets = new Map();
  function limit(req,action=req.body.action) {
    const auth = ['login','setup','register','resendActivation','activateEmail'].includes(action);
    const key = (auth?'auth:':'api:') + (req.vasOrigin.startsWith('https:') ? req.ip : req.socket.remoteAddress);
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.until<=now) {
      if(buckets.size>=10000) {
        for(const [id,b] of buckets) if(b.until<=now) buckets.delete(id);
        if(buckets.size>=10000) buckets.delete(buckets.keys().next().value);
      }
      bucket={count:0,until:now+60000};
      buckets.set(key,bucket);
    }
    return ++bucket.count <= (auth ? 40 : 300);
  }

  const parseJson = express.json({
    limit: portfolioBodyLimit,
    strict: false, // Existing clients receive our own object/array validation errors.
    inflate: false,
    verify(req, _res, buffer) {
      // The upload ceiling is bytes; ordinary actions historically use JS string length.
      if (!isUtf8(buffer)) throw new SyntaxError();
      req.bodyCharacters = buffer.toString('utf8').length;
    },
  });

  router.use('/activate', (_req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
  // Express normally delegates HEAD to GET. A header probe must not consume a one-time link.
  router.head('/activate', (_req, res) => res.status(204).end());
  router.get('/activate', async (req, res) => {
    if (/prefetch|prerender/i.test([req.get('Purpose'), req.get('Sec-Purpose')].join(' ')))
      return res.status(204).end();
    if (!limit(req, 'activateEmail'))
      return res.status(429).set('Retry-After','60').end();
    if (typeof req.query.token !== 'string' || !/^[0-9a-f]{64}$/.test(req.query.token))
      return res.redirect(303, '/s/branch-1?activation=invalid');
    const result = await dispatchAction(
      db,
      { action: 'activateEmail', token: req.query.token },
      {
        local: true,
        cookie: req.get('Cookie'),
      },
    );
    if (result.status !== 200 || !result.cookie)
      return res.redirect(303, '/s/branch-1?activation=invalid');
    res.set('Set-Cookie', sessionCookie(result.cookie, req.vasOrigin.startsWith('https:')));
    return res.redirect(303, '/s/' + result.data.activationBranch + '?activation=success');
  });

  router.all('/api', (req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    // Derive the target from the request destination, never from the browser's Origin.
    if (req.get('Sec-Fetch-Site') === 'cross-site') return res.status(403).json({error:'Нет доступа'});
    const expected = req.vasOrigin;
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
    if (!limit(req)) return res.status(429).set('Retry-After','60').json({error:'Слишком много запросов. Подождите минуту.'});
    const result = await dispatchAction(db, req.body, {
      local: true,
      cookie: req.get('Cookie'),
      allowSetup: req.vasDirectLocal,
      clientIp: req.vasOrigin.startsWith('https:') ? req.ip : req.socket.remoteAddress,
    });
    if (result.cookie !== undefined)
      res.set('Set-Cookie', sessionCookie(result.cookie, req.vasOrigin.startsWith('https:')));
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
  const publicOrigin = new URL(publicBaseUrl());
  // A local reverse proxy must overwrite the two forwarding headers. Never derive an email URL
  // from arbitrary request headers. Direct local requests continue to work for Windows startup.
  const usePublicProxy = publicOrigin.protocol === 'https:';
  if (preview || usePublicProxy) app.set('trust proxy', 'loopback');

  app.set('json escape', true);
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
    const expectedPort = port || req.socket.localPort;
    const host = req.get('Host');
    const localHosts = ['127.0.0.1:' + expectedPort, 'localhost:' + expectedPort];
    const forwardedHost = req.get('X-Forwarded-Host');
    const forwardedProto = req.get('X-Forwarded-Proto');
    const peer = req.socket.remoteAddress || '';
    const localPeer = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer);
    req.vasDirectLocal = localPeer && !usePublicProxy && !preview && !forwardedHost && !forwardedProto;
    if (
      usePublicProxy &&
      localPeer &&
      forwardedProto === 'https' &&
      (host === publicOrigin.host || localHosts.includes(host)) &&
      (forwardedHost || host) === publicOrigin.host
    ) {
      req.vasOrigin = publicOrigin.origin;
      res.set('Strict-Transport-Security', 'max-age=31536000');
    } else if (localHosts.includes(host) && !forwardedHost && !forwardedProto) {
      req.vasOrigin = 'http://' + host;
    } else if (preview && !usePublicProxy && localPeer && req.host) {
      // Sites manages Host validation at its ingress when no explicit public URL is configured.
      try {
        req.vasOrigin = new URL(req.protocol + '://' + req.host).origin;
      } catch {
        return res.status(403).end();
      }
    } else {
      return res.status(403).end();
    }
    next();
  });
  app.use(createApiRouter(db));
  app.get([spaRoutes, assetRoutes], servePublicFile);
  app.use(notFound);
  return app;
}

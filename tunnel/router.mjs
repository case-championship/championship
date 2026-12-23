import { createApp } from '../vas-service/server/http/app.mjs';
import { api } from '../vas-service/server/http/api.mjs';
import { createSalonApp } from '../client-demo/server/app.mjs';

export function tunnelOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^[a-z0-9-]+\.(?:loca\.lt|localtunnel\.me)$/.test(url.hostname) ||
      url.pathname !== '/' || url.search || url.hash) {
    throw Error('LocalTunnel вернул неожиданный адрес.');
  }
  return url.origin;
}

// The landing page uses relative files in /demo/. All service routes keep their
// original paths, including /api, /activate and the service's own /style.css.
export function makeHandler(db, port, value) {
  const origin = tunnelOrigin(value);
  if (process.env.VAS_PUBLIC_URL !== origin) throw Error('Не настроен адрес для писем.');
  const publicHost = new URL(origin).host;
  const localHost = '127.0.0.1:' + port;
  const service = createApp({db, port});
  const salon = createSalonApp({
    serviceOrigin: origin,
    salonPort: port,
    // Render the catalogue locally, without sending service requests over the tunnel.
    fetchImpl: (_url, init) => api(new Request('http://' + localHost + '/api', init), db, true),
  });
  return (req, res) => {
    const host = req.headers.host;
    if (![publicHost, localHost, '127.0.0.1', 'localhost:' + port].includes(host) ||
        !req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) {
      res.writeHead(403).end();
      return;
    }
    for (const k of Object.keys(req.headers)) {
      if (k.startsWith('x-forwarded-') || ['forwarded','cf-connecting-ip','oai-authenticated-user-id'].includes(k))
        delete req.headers[k];
    }
    const path = req.url.split('?')[0];
    if (path === '/' || path === '/demo') {
      res.writeHead(302, {Location: '/demo/' + req.url.slice(path.length), 'Cache-Control':'no-store'}).end();
    } else if (path.startsWith('/demo/')) {
      req.headers.host = localHost;
      req.url = req.url.slice('/demo'.length);
      salon(req,res);
    } else {
      req.headers.host = publicHost;
      req.headers['x-forwarded-host'] = publicHost;
      req.headers['x-forwarded-proto'] = 'https';
      service(req,res);
    }
  };
}

const net = require('node:net');

// LocalTunnel preconnects a pool of sockets, sometimes minutes before a visit.
// Only start the HTTP header timer once a socket has actual request bytes.
function createForwarder(port) {
  const server = net.createServer({ noDelay: true }, tunnel => {
    tunnel.on('error', () => tunnel.destroy());
    tunnel.once('data', first => {
      tunnel.pause();
      const app = net.connect({ host: '127.0.0.1', port, noDelay: true });
      app.on('error', () => tunnel.destroy());
      tunnel.once('close', () => app.destroy());
      app.once('close', () => tunnel.end());
      app.once('connect', () => {
        if (tunnel.destroyed) return app.destroy();
        app.write(first);
        tunnel.pipe(app).pipe(tunnel);
      });
    });
  });
  server.maxConnections = 128;
  return server;
}

module.exports = { createForwarder };

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { createForwarder } from './forward.cjs';

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections?.();
  });
  return server.address().port;
}

test('Ожидание посетителя не расходует время на получение HTTP-заголовков', {timeout: 6000}, async t => {
  let connections = 0;
  const app = createServer({
    headersTimeout: 250, requestTimeout: 1500, connectionsCheckingInterval: 40,
  }, async (req, res) => {
    const body = [];
    for await (const chunk of req) body.push(chunk);
    res.end(Buffer.concat(body));
  });
  app.on('connection', () => connections++);
  const port = await listen(t, createForwarder(await listen(t, app)));
  const sockets = Array.from({length: 3}, () => connect(port, '127.0.0.1'));
  t.after(() => sockets.forEach(socket => socket.destroy()));
  await Promise.all(sockets.map(socket => once(socket, 'connect')));
  await delay(550);
  assert.equal(connections, 0);
  sockets[0].destroy();
  const body = Buffer.from('Запись на стрижку');
  const results = await Promise.all(sockets.slice(1).map(async socket => {
    const parts = [];
    socket.on('data', chunk => parts.push(chunk));
    const finished = once(socket, 'end');
    socket.write('POST / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Length: ' + body.length + '\r\n\r\n');
    socket.write(body.subarray(0, 3));
    await delay(15);
    socket.write(body.subarray(3));
    await finished;
    return Buffer.concat(parts).toString();
  }));
  assert.equal(connections, 2);
  for (const response of results) {
    assert.match(response, /^HTTP\/1\.1 200 OK/);
    assert.equal(response.split('\r\n\r\n')[1], body.toString());
  }
});

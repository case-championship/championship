// The tunnel process receives a loopback port, never the application's .env.
const localtunnel = require('localtunnel');
const { createForwarder } = require('./forward.cjs');
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535) process.exit(1);

const forwarder = createForwarder(port);
let tunnel;
function stop(code) {
  const instance = tunnel;
  tunnel = undefined;
  instance?.close();
  process.exit(code);
}
process.on('disconnect', () => stop(0));
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
const timeout = setTimeout(() => {
  console.error('Нет соединения с сервером LocalTunnel за 30 секунд.');
  stop(1);
}, 30000);

forwarder.on('error', () => stop(1));
forwarder.listen(0, '127.0.0.1', async () => {
  try {
    const instance = await localtunnel({
      host: 'https://localtunnel.me',
      port: forwarder.address().port,
      local_host: '127.0.0.1',
    });
    tunnel = instance;
    instance.on('error', () => {
      console.error('Сервер LocalTunnel отклонил соединение. Проверьте доступ к исходящему TCP-порту туннеля.');
      stop(1);
    });
    instance.once('close', () => process.exit(0));
    // The promise resolves on allocation. The url event follows the first TCP connection.
    instance.once('url', url => {
      clearTimeout(timeout);
      process.send({ url });
    });
  } catch {
    stop(1);
  }
});

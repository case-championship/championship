import { createSalonApp } from './server/app.mjs';

const port = Number(process.env.CLIENT_DEMO_PORT || 4174);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('CLIENT_DEMO_PORT должен быть целым числом от 1 до 65535.');
}

const app = createSalonApp({ salonPort: port });
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Сайт салона: http://127.0.0.1:${port}/`);
});

server.once('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Порт ${port} уже занят.` : error.message);
  process.exitCode = 1;
});

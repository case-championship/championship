import { tunnelOrigin } from './router.mjs';

// Check the public URLs without browser cookies or database credentials.
export async function checkPages(value, request = fetch, signal = AbortSignal.timeout(10000)) {
  const origin = tunnelOrigin(value);
  const get = path => request(origin + path, { redirect: 'manual', signal });
  async function check(path, marker) {
    try {
      let response = await get(path);
      if (path === '/' && response.status === 302) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || new URL(location, origin).href !== origin + '/demo/')
          return 'неожиданное перенаправление';
        response = await get('/demo/');
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        return 'HTTP ' + response.status;
      }
      const html = await response.text();
      if (html.includes(marker)) return 'OK';
      if (html.includes('Tunnel website ahead!')) return 'страница подтверждения LocalTunnel';
      return 'получена другая страница';
    } catch (error) {
      if (signal.aborted) return 'время ожидания истекло';
      return 'ошибка сети' + (error.cause?.code ? ' (' + error.cause.code + ')' : '');
    }
  }
  return Promise.all([
    check('/', 'assets/atelier-mark.svg'),
    check('/s/branch-1', '<title>VAS · Онлайн-запись</title>'),
  ]);
}

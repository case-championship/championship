import { validateActionBody } from './validation.mjs';
import { ensure } from '../booking/schedule.mjs';
import { portfolioBodyLimit } from './portfolio.mjs';
export { portfolioBodyLimit };

export function checkEnvelope(method, origin, expectedOrigin, type, length) {
  ensure(method === 'POST', 'Требуется POST', 405);
  ensure(!origin || origin === expectedOrigin, 'Нет доступа', 403);
  const media = (type || '').split(';').map((part) => part.trim().toLowerCase());
  ensure(media.shift() === 'application/json', 'Ожидается JSON', 415);
  ensure(
    media.every((p) => /^charset\s*=\s*(?:"utf-8"|utf-8)$/.test(p)),
    'Ожидается UTF-8',
    415,
  );
  ensure(length == null || /^\d+$/.test(length), 'Некорректная длина запроса');
  ensure(Number(length || 0) <= portfolioBodyLimit, 'Запрос слишком большой', 413);
}

export function checkActionBody(body, characterCount) {
  ensure(body?.action === 'portfolioSave' || characterCount < 50000, 'Запрос слишком большой', 413);
  validateActionBody(body);
}

/** Only errors intended for clients are returned; neither SQL nor request bodies go into logs. */
export function publicError(err) {
  const invalid = 'Некорректный запрос';
  if (err?.type === 'entity.too.large')
    return { status: 413, data: { error: 'Запрос слишком большой' } };
  if (
    err instanceof SyntaxError ||
    err?.type === 'entity.parse.failed' ||
    err?.type === 'entity.verify.failed'
  )
    return { status: 400, data: { error: invalid } };
  if (err?.type === 'charset.unsupported' || err?.type === 'encoding.unsupported') {
    return { status: 415, data: { error: 'Неподдерживаемая кодировка запроса' } };
  }
  if (err?.type === 'request.size.invalid' || err?.type === 'request.aborted')
    return { status: 400, data: { error: invalid } };
  if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 600) {
    return { status: err.status, data: { error: err.message } };
  }
  console.error('VAS: внутренняя ошибка при обработке запроса.');
  return { status: 500, data: { error: 'Сервис временно недоступен' } };
}

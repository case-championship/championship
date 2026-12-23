import { randomUUID } from 'node:crypto';
import { ensure } from '../booking/schedule.mjs';

const photoLimit = 350 * 1024;
// Enough for the encoded photograph, two UTF-8 text fields, and the request envelope.
export const portfolioBodyLimit = 500000;
const validId = (value) =>
  typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
function checkedText(value, label, limit, required = false) {
  ensure(typeof value === 'string' && !value.includes('\0'), 'Проверьте поле «' + label + '»');
  const s = value.trim();
  ensure(
    (!required || s.length > 0) && s.length <= limit,
    '«' + label + '»: ' + (required ? 'от 1 до ' : 'не более ') + limit + ' символов',
  );
  return s;
}
export const reviewComment = (value) => checkedText(value, 'Отзыв', 500);
function imageFile(value) {
  const prefix =
    typeof value === 'string' && value.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
  ensure(prefix, 'Загрузите фотографию JPEG, PNG или WebP');
  const mime = prefix[1],
    data = value.slice(prefix[0].length);
  ensure(
    data.length && data.length <= 4 * Math.ceil(photoLimit / 3),
    'Размер фотографии не должен превышать 350 КБ',
    413,
  );
  ensure(
    data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data),
    'Некорректный файл фотографии',
  );
  const bytes = Buffer.from(data, 'base64');
  ensure(bytes.length <= photoLimit, 'Размер фотографии не должен превышать 350 КБ', 413);
  ensure(bytes.toString('base64') === data, 'Некорректное кодирование фотографии');
  const ok =
    mime === 'image/png'
      ? bytes.length >= 33 &&
        bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
        bytes.toString('ascii', 12, 16) === 'IHDR'
      : mime === 'image/webp'
        ? bytes.length >= 20 &&
          bytes.toString('ascii', 0, 4) === 'RIFF' &&
          bytes.toString('ascii', 8, 12) === 'WEBP' &&
          ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16)) &&
          bytes.readUInt32LE(4) === bytes.length - 8
        : bytes.length >= 10 &&
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes[2] === 255 &&
          bytes.at(-2) === 255 &&
          bytes.at(-1) === 217;
  ensure(ok, 'Содержимое файла не соответствует формату фотографии');
  return { mime, bytes };
}
const images = async (c, masterId) =>
  (
    await c.query(
      'SELECT id,title,description,mime,photo FROM vas_app.portfolio_works WHERE master_id=$1 ORDER BY created_at DESC,id DESC',
      [masterId],
    )
  ).rows.map(({ id, title, description, mime, photo }) => ({
    id,
    title,
    description,
    image: 'data:' + mime + ';base64,' + photo.toString('base64'),
  }));

export async function masterPortfolio(c, master, rating, marks) {
  const id = master.id.slice(2);
  const comments = new Map(
    (
      await c.query(
        'SELECT c.rating_id,c.comment FROM vas_app.master_review_comments c JOIN public.master_ratings r ON r.id=c.rating_id WHERE r.master_id=$1',
        [id],
      )
    ).rows.map((r) => ['mr-' + r.rating_id, r.comment]),
  );
  // Expose an allowlist only: no reviewer names, email, phone, visit IDs or login data.
  const reviews = marks
    .sort((a, b) =>
      a.id.length !== b.id.length ? b.id.length - a.id.length : b.id.localeCompare(a.id, 'en'),
    )
    .map(({ id, punctuality, politeness, quality }) => ({
      id,
      punctuality,
      politeness,
      quality,
      comment: comments.get(id) || '',
    }));
  return {
    master: { id: master.id, name: master.name, job: master.job, rating },
    works: await images(c, id),
    reviews,
  };
}
export async function changePortfolio(c, master, b) {
  const owner = master.id.slice(2);
  // The caller cannot select a different owner. Writes always match both the work and master.
  ensure(!Object.hasOwn(b, 'master') || b.master === master.id, 'Доступны только ваши работы', 403);
  const existing = b.id !== undefined && b.id !== null;
  if (existing) ensure(validId(b.id), 'Работа не найдена', 404);
  if (b.action === 'portfolioDelete') {
    ensure(
      existing &&
        Boolean(
          (
            await c.query('DELETE FROM vas_app.portfolio_works WHERE master_id=$1 AND id=$2', [
              owner,
              b.id,
            ])
          ).rowCount,
        ),
      'Работа не найдена',
      404,
    );
  } else {
    const title = checkedText(b.title, 'Название', 80, true),
      description = checkedText(b.description ?? '', 'Описание', 500);
    const { mime, bytes } = imageFile(b.image);
    if (existing) {
      ensure(
        (
          await c.query(
            'UPDATE vas_app.portfolio_works SET title=$3,description=$4,mime=$5,photo=$6 WHERE master_id=$1 AND id=$2',
            [owner, b.id, title, description, mime, bytes],
          )
        ).rowCount,
        'Работа не найдена',
        404,
      );
    } else {
      // The slot constraint enforces the limit even if two devices publish at the same time.
      const saved = await c.query(
        `INSERT INTO vas_app.portfolio_works(id,master_id,slot,title,description,mime,photo)
        SELECT $1,$2,n,$3,$4,$5,$6 FROM generate_series(1,12) AS n
        WHERE NOT EXISTS (SELECT 1 FROM vas_app.portfolio_works w WHERE w.master_id=$2 AND w.slot=n)
        ORDER BY n LIMIT 1`,
        [randomUUID(), owner, title, description, mime, bytes],
      );
      ensure(saved.rowCount, 'В портфолио уже 12 работ. Уберите одну, чтобы добавить новую.', 409);
    }
  }
  return { works: await images(c, owner) };
}

import { statSync } from 'node:fs';
import { ensure } from '../booking/schedule.mjs';

// A local image must actually exist and match local.mjs's static WebP route.
// External images are only returned to the browser. The server never fetches a URL.
export function safeImageUrl(value) {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !value ||
    /[\s\u0000-\u001f\u007f\\]/u.test(value) ||
    /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)
  )
    return null;
  if (/^\/[a-z0-9_-]+\.webp$/.test(value)) {
    return statSync(new URL('../../public' + value, import.meta.url), {
      throwIfNoEntry: false,
    })?.isFile()
      ? value
      : null;
  }
  if (!/^https:\/\/[^/@?#]+(?:[/?#]|$)/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function imageInput(value) {
  if (value === null || value === '') return null;
  const url = safeImageUrl(value);
  ensure(url, 'Укажите HTTPS-ссылку на изображение или существующий файл /имя.webp.');
  return url;
}
export function phoneInput(value) {
  if (value === null || value === '') return null;
  ensure(
    typeof value === 'string' &&
      value.length <= 30 &&
      /^\+?[\d ()-]+$/.test(value.trim()) &&
      /^\d{7,15}$/.test(value.replace(/\D/g, '')),
    'Проверьте телефон филиала',
  );
  return value.trim();
}
export function relatedBranches(state, branch) {
  const brand = state.meta.branches.get(branch.id)?.salon_id;
  return brand == null
    ? [branch]
    : state.salons.filter((s) => state.meta.branches.get(s.id)?.salon_id === brand);
}
export function publicBranch(state, s, user = null) {
  if (!s) return null;
  const { id, name, address, phone, publishedOpen: open, publishedClose: close } = s;
  const info = {
    id,
    name,
    address,
    phone: phone || null,
    open,
    close,
    hasHours: open != null && close != null,
    logoUrl: safeImageUrl(s.logoUrl),
    bannerUrl: safeImageUrl(s.bannerUrl),
  };
  if (s.archived) info.archived = true;
  if (user?.role === 'admin' || (user?.role === 'host' && user.salon === id))
    info.canEditLogo = user.role === 'admin' || relatedBranches(state, s).length === 1;
  return info;
}

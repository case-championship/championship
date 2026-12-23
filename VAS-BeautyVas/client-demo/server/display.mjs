function clock(minutes) {
  const hour = String(Math.floor(minutes / 60)).padStart(2, '0');
  return hour + ':' + String(minutes % 60).padStart(2, '0');
}

export function cost(value) {
  return value.toLocaleString('ru-RU') + ' ₽';
}

export function branchHours(branch) {
  if (
    branch?.hasHours !== true ||
    !Number.isInteger(branch.open) ||
    !Number.isInteger(branch.close)
  ) {
    return 'Часы работы не указаны';
  }
  return clock(branch.open) + ' – ' + clock(branch.close);
}

export function branchPhoneHref(value) {
  const number = String(value || '')
    .trim()
    .replace(/[\s()-]/g, '');
  return /^\+?\d{7,15}$/.test(number) ? 'tel:' + number : null;
}

export function branchMedia(value) {
  if (typeof value !== 'string') return null;
  const src = value.trim();
  if (/^\/[a-z\d_-]+\.webp$/i.test(src)) return src;
  if (!/^https:\/\//i.test(src)) return null;
  try {
    const url = new URL(src);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

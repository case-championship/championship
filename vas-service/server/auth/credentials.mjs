import bcrypt from 'bcryptjs';
import { ensure } from '../booking/schedule.mjs';
const encode = (s) => new TextEncoder().encode(s);
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (s) => hex(await crypto.subtle.digest('SHA-256', encode(s)));
export async function passwordHash(password) {
  ensure(
    typeof password === 'string' && password.length >= 8 && encode(password).length <= 72,
    'Пароль должен содержать минимум 8 символов и не более 72 байт',
  );
  return bcrypt.hash(password, 12);
}
export async function matches(password, stored) {
  if (
    typeof stored !== 'string' ||
    typeof password !== 'string' ||
    !password.length ||
    encode(password).length > 72
  )
    return false;
  if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(stored)) return false;
  return bcrypt.compare(password, stored);
}
export const publicUser = (u) =>
  u
    ? {
        id: u.id,
        email: u.email,
        role: u.role,
        name: u.name,
        phone: u.phone,
        salon: u.salon,
        active: u.active,
        ...(u.role === 'client' ? { isActivated: u.isActivated !== false } : {}),
      }
    : null;
export const sessionCookie = (value, https) =>
  'beautyvas_sid=' +
  value +
  '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
  (value ? 604800 : 0) +
  (https ? '; Secure' : '');

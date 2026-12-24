import { clock, cost, duration } from '../../public/time.mjs';

const loopback = (host) =>
  host === 'localhost' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
const configError = () =>
  Error('VAS_PUBLIC_URL: укажите HTTPS-адрес сервиса без пути, параметров и данных входа.');

export function publicBaseUrl(env = process.env) {
  const value = env.VAS_PUBLIC_URL?.trim() || 'http://127.0.0.1:4173';
  // Reject credentials, paths and unusual delimiters before URL normalisation as well.
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(value)) throw configError();
  let url;
  try {
    url = new URL(value);
  } catch {
    throw configError();
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback(url.hostname)))
    throw configError();
  return url.origin;
}

const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const muted = 'color:#5d5750;font-size:14px;line-height:1.55';
const paragraph = (content) => `<p style="margin:12px 0;${muted}">${content}</p>`;
const button = (link, title) =>
  `<p style="margin:24px 0"><a style="display:inline-block;background:#35291d;color:#fff4d8;border-radius:8px;padding:13px 20px;text-decoration:none;font-weight:bold" href="${escape(link)}">${escape(title)}</a></p>`;

function frame(title, content) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title></head>
<body style="margin:0;background:#f7f4ed;color:#26231e;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f4ed"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #e8dfd0;border-radius:12px;text-align:left">
<tr><td style="padding:20px 24px;border-bottom:1px solid #eee6d9;color:#72561f;font-weight:bold;font-size:19px">VAS’ <span style="font-size:13px;font-weight:normal;color:#675d52"> / Онлайн-запись</span></td></tr>
<tr><td style="padding:4px 24px 20px"><h1 style="font:normal 27px/1.2 Georgia,serif;color:#29241c;margin:23px 0 16px">${escape(title)}</h1>${content}</td></tr>
</table></td></tr></table></body></html>`;
}

export function activationMessage(link, expiresAt) {
  const url = new URL(link);
  if (
    url.origin !== publicBaseUrl() ||
    url.username ||
    url.password ||
    url.hash ||
    url.pathname !== '/activate' ||
    [...url.searchParams].length !== 1 ||
    !url.searchParams.get('token')
  )
    throw Error('Некорректная ссылка активации');
  const expiry = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(expiresAt));
  const title = 'Подтвердите почту';
  const introduction =
    'Подтвердите свой адрес, чтобы активировать аккаунт и вернуться к записи на услугу.';
  const validity = `Ссылка действует один раз, до ${expiry} (МСК).`;
  const disclaimer = 'Если вы не регистрировались в VAS’, ничего делать не нужно.';
  return {
    subject: 'VAS’ · Подтверждение регистрации',
    text: [title, introduction, url.href, validity, disclaimer].join('\n\n'),
    html: frame(
      title,
      [
        paragraph(introduction),
        button(url.href, 'Подтвердить почту'),
        paragraph(escape(validity)),
        paragraph('Если кнопка не открывается, скопируйте ссылку в адресную строку:'),
        `<p style="font-size:12px;line-height:1.45;overflow-wrap:anywhere;word-break:break-all"><a style="color:#70551d" href="${escape(url.href)}">${escape(url.href)}</a></p>`,
        paragraph(disclaimer),
      ].join(''),
    ),
  };
}

export function appointmentMessage(branch, visits, moved, reminder = false) {
  const title = reminder
    ? 'Напоминание о записи'
    : moved
      ? 'Запись перенесена'
      : 'Запись подтверждена';
  const lead = reminder
    ? 'Напоминаем о предстоящем визите.'
    : moved
      ? 'Ваша запись перенесена. Новые дата и время:'
      : 'Ваша запись подтверждена.';
  const date = visits[0].day.split('-').reverse().join('.');
  const start = clock(Math.min(...visits.map((visit) => visit.start))) + ' (МСК, UTC+3)';
  const link = publicBaseUrl() + '/s/' + encodeURIComponent(branch.id);
  const text = [lead, 'Дата: ' + date, 'Время: ' + start, 'Салон: ' + branch.name];
  if (branch.address) text.push('Адрес: ' + branch.address);
  const html = [
    `<div style="background:#faf4e5;border-radius:8px;padding:15px 16px"><strong>${escape(date)} · ${escape(start)}</strong><p style="margin:8px 0 0">${escape(branch.name)}</p>${branch.address ? `<p style="margin:3px 0 0;${muted}">${escape(branch.address)}</p>` : ''}</div>`,
  ];
  let total = 0,
    allPriced = true;
  for (const visit of visits) {
    text.push('');
    if (visit.group) {
      text.push(visit.group.label + ':');
      html.push(`<h2 style="margin:20px 0 5px;font-size:16px">${escape(visit.group.label)}</h2>`);
    }
    for (const item of visit.items) {
      const time = clock(item.from) + '–' + clock(item.to);
      const details = [time];
      if (Number.isFinite(item.min)) details.push(duration(item.min));
      if (Number.isFinite(item.price)) {
        total += item.price;
        details.push(cost(item.price));
      } else {
        allPriced = false;
      }
      text.push(`${item.name} · ${item.who}\n${details.join(' · ')}`);
      html.push(
        `<div style="padding:14px 0;border-bottom:1px solid #eee6d9"><strong>${escape(item.name)}</strong><p style="margin:3px 0;${muted}">Мастер: ${escape(item.who)}</p><p style="margin:0;${muted}">${escape(details.join(' · '))}</p></div>`,
      );
    }
  }
  if (allPriced) {
    const price = cost(Math.round(total * 100) / 100);
    text.push('', 'Итого: ' + price);
    html.push(`<p style="margin:16px 0"><strong>Итого: ${escape(price)}</strong></p>`);
  }
  const help = 'Управлять записью можно в разделе «Мои записи» VAS’.';
  text.push('', help, link);
  html.push(paragraph(help), button(link, 'Открыть VAS’'));
  return { subject: 'VAS’ · ' + title, text: text.join('\n'), html: frame(title, html.join('')) };
}

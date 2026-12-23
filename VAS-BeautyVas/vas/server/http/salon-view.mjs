import { branchHours, branchMedia, branchPhoneHref } from '../../public/branch-info.mjs';
import { cost } from '../../public/time.mjs';

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function serviceCards(services, masters) {
  const groups = [...new Set(services.map((service) => service.category))].slice(0, 3);
  return groups
    .map((group) => {
      const items = services
        .filter((service) => service.category === group)
        .slice(0, 4)
        .map((service) => {
          const prices = masters
            .map((master) => master.rates[service.id]?.price)
            .filter(Number.isFinite);
          const minimum = Math.min(...prices);
          const price = (minimum === Math.max(...prices) ? '' : 'от ') + cost(minimum);
          return `<li><span>${escapeHtml(service.name)}</span><b>${price}</b></li>`;
        })
        .join('');
      return `<article class="service-card"><h3>${escapeHtml(group)}</h3><ul class="service-list">${items}</ul></article>`;
    })
    .join('');
}

function teamCards(masters) {
  return masters
    .map((master) => {
      const initials = master.name
        .split(' ')
        .map((word) => word[0])
        .slice(0, 2)
        .join('');
      return `<article class="team-card"><span class="team-index" aria-hidden="true">${escapeHtml(initials)}</span><h3>${escapeHtml(master.name)}</h3><p>${escapeHtml(master.job)}</p></article>`;
    })
    .join('');
}

function branchLogo(logoUrl, serviceOrigin) {
  const media = branchMedia(logoUrl);
  const src = media?.startsWith('/') ? serviceOrigin + media : media;
  return src
    ? `<img class="branch-logo" alt="" referrerpolicy="no-referrer" src="${escapeHtml(src)}">`
    : '';
}

function contactPhone(value) {
  const phone = String(value || '').trim();
  if (!phone) return '';
  const tel = branchPhoneHref(phone);
  const text = tel ? `<a href="${escapeHtml(tel)}">${escapeHtml(phone)}</a>` : escapeHtml(phone);
  return `<dt>Телефон</dt><dd>${text}</dd>`;
}

export function renderSalon(template, { salon, masters, services }, serviceOrigin) {
  const book = serviceOrigin + '/s/' + encodeURIComponent(salon.id);
  const fields = {
    name: escapeHtml(salon.name),
    address: escapeHtml(salon.address || 'Адрес не указан'),
    hours: escapeHtml(branchHours(salon)),
    logo: branchLogo(salon.logoUrl, serviceOrigin),
    phoneRow: contactPhone(salon.phone),
    book,
    register: book + '?auth=register',
    services: serviceCards(services, masters),
    team: teamCards(masters),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_tag, field) => fields[field] ?? '');
}

import { clock } from '../../public/time.mjs';
import { enqueueEmail, isMailAddress } from './mailer.mjs';

// Build from the confirmed transaction state, never from a recipient or price sent by a browser.
export async function visitNotice(connection, state, visits, scope, moved) {
  if (!scope.mailEnabled || !visits.length) return false;
  const visit = visits[0],
    owner = state.users.find((u) => u.id === (visit.owner || visit.client));
  if (!owner || owner.dependent || !isMailAddress(owner.email)) return false;
  const branch = state.salons.find((s) => s.id === visit.salon);
  const day = visit.day.split('-').reverse().join('.');
  const lines = [
    moved ? 'Ваша запись перенесена. Новые дата и время:' : 'Ваша запись подтверждена.',
    'Дата: ' + day,
    'Время: ' + clock(Math.min(...visits.map((v) => v.start))) + ' (МСК, UTC+3)',
    'Салон: ' + branch.name,
    ...(branch.address ? ['Адрес: ' + branch.address] : []),
    '',
  ];
  for (const v of visits) {
    if (v.group) lines.push(v.group.label + ':');
    for (const i of v.items)
      lines.push(clock(i.from) + '–' + clock(i.to) + ' · ' + i.name + ' · ' + i.who);
  }
  lines.push('', 'Управлять записью можно в разделе «Мои записи» VAS’.');
  await enqueueEmail(connection, {
    kind: 'appointment',
    to: owner.email,
    subject: 'VAS’ · ' + (moved ? 'Запись перенесена' : 'Запись подтверждена'),
    text: lines.join('\n'),
  });
  return true;
}

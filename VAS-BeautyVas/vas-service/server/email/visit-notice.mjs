import { enqueueEmail } from './mailer.mjs';
import { acceptsVisitMail } from './address.mjs';
import { planReminder } from './reminders.mjs';
import { appointmentMessage } from './templates.mjs';

// Build from the confirmed transaction state, never from a recipient or price sent by a browser.
export async function visitNotice(connection, state, visits, scope, moved) {
  if (!visits.length) return false;
  const visit = visits[0],
    owner = state.users.find((u) => u.id === (visit.owner || visit.client));
  await planReminder(connection, owner, visits);
  if (!scope.mailEnabled || !acceptsVisitMail(owner)) return false;
  const branch = state.salons.find((s) => s.id === visit.salon);
  await enqueueEmail(connection, {
    kind: 'appointment',
    to: owner.email,
    ...appointmentMessage(branch, visits, moved),
  });
  return true;
}

import { enqueueEmail, isMailAddress } from './mailer.mjs';
import { appointmentMessage } from './templates.mjs';

// Build from the confirmed transaction state, never from a recipient or price sent by a browser.
export async function visitNotice(connection, state, visits, scope, moved) {
  if (!scope.mailEnabled || !visits.length) return false;
  const visit = visits[0],
    owner = state.users.find((u) => u.id === (visit.owner || visit.client));
  if (!owner || owner.dependent || !isMailAddress(owner.email)) return false;
  const branch = state.salons.find((s) => s.id === visit.salon);
  await enqueueEmail(connection, {
    kind: 'appointment',
    to: owner.email,
    ...appointmentMessage(branch, visits, moved),
  });
  return true;
}

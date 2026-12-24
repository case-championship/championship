import { randomUUID } from 'node:crypto';
import { appointmentMessage } from './templates.mjs';
import { acceptsVisitMail, isMailAddress } from './address.mjs';

const HOUR = 60 * 60 * 1000;

// No immediate second email for a last-minute booking: its confirmation already gives all details.
export function reminderDue(start, now = Date.now()) {
  const lead = start - now;
  if (lead >= 24 * HOUR) return new Date(start - 24 * HOUR);
  if (lead >= 2 * HOUR) return new Date(start - 2 * HOUR);
  return null;
}

// Runs inside the same transaction as the booking, before saveVisits writes the appointment rows.
// A rollback (including a losing concurrent booking) therefore also rolls back the reminder.
export async function planReminder(c, owner, visits) {
  const first = visits[0];
  const key = first.group ? 'group:' + first.group.id : 'visit:' + first.id;
  const minute = Math.min(...visits.map((v) => v.start));
  const at = new Date(Date.parse(first.day + 'T00:00:00+03:00') + minute * 60000);
  const due = reminderDue(at.getTime());
  const eligible = acceptsVisitMail(owner);
  await c.query(
    `UPDATE vas_app.email_outbox SET failed_at=clock_timestamp(),last_error='replanned',subject=NULL,body=NULL,html_body=NULL
     WHERE kind='reminder' AND reminder_key=$1 AND sent_at IS NULL AND failed_at IS NULL
       AND ($2::timestamptz IS NULL OR reminder_start<>$2::timestamptz)`,
    [key, due && eligible ? at : null],
  );
  if (!eligible || !due) return;
  // No snapshot of private appointment details in the scheduled row. Render current details at delivery.
  await c.query(
    `INSERT INTO vas_app.email_outbox
       (id,kind,recipient,subject,body,expires_at,next_attempt_at,reminder_key,reminder_start,reminder_owner)
     VALUES ($1,'reminder',$2,'Напоминание о записи','',$3,$4,$5,$3,$6)
     ON CONFLICT (reminder_key,reminder_start) WHERE kind='reminder' DO UPDATE SET
       recipient=EXCLUDED.recipient,subject=EXCLUDED.subject,body=EXCLUDED.body,html_body=NULL,
       next_attempt_at=EXCLUDED.next_attempt_at,failed_at=NULL,last_error=NULL,attempts=0
     WHERE vas_app.email_outbox.sent_at IS NULL`,
    [randomUUID(), owner.email, at, due, key, owner.id.slice(2)],
  );
}

// Scope every lookup to the persisted owner. No API accepts reminder IDs or recipient overrides.
// FOR SHARE makes cancellation/transfer and the final eligibility check serialize on these rows.
export async function currentReminder(c, job) {
  const group = job.reminder_key.startsWith('group:');
  const key = job.reminder_key.slice(6);
  const join = group
    ? `JOIN vas_app.group_members gm ON gm.appointment_id=a.id AND gm.client_id=a.client_id
       JOIN vas_app.booking_groups g ON g.id=gm.group_id AND g.branch_id=m.branch_id
       JOIN public.clients u ON u.id=g.owner_id`
    : `JOIN public.clients u ON u.id=a.client_id`;
  const scope = group
    ? 'gm.group_id=$1'
    : 'i.visit_key=$1 AND NOT EXISTS (SELECT 1 FROM vas_app.group_members gm WHERE gm.appointment_id=a.id)';
  const result = await c.query(
    `SELECT a.id,a.starts_at,a.ends_at,a.status_id,u.email,i.visit_key,i.service_title,i.master_name,i.booked_price,
            COALESCE(l.slug,'branch-'||b.id) AS slug,b.address,s.name AS salon,
            to_char(a.starts_at AT TIME ZONE 'Europe/Moscow','YYYY-MM-DD') AS day,
            (extract(hour FROM a.starts_at AT TIME ZONE 'Europe/Moscow')::int*60 +
             extract(minute FROM a.starts_at AT TIME ZONE 'Europe/Moscow')::int) AS minute,
            ${group ? 'gm.label,gm.member_index' : "'' AS label,0 AS member_index"}
       FROM public.appointments a JOIN vas_app.appointment_info i ON i.appointment_id=a.id
       JOIN public.masters m ON m.id=a.master_id
       JOIN public.branches b ON b.id=m.branch_id JOIN public.salons s ON s.id=b.salon_id
       LEFT JOIN vas_app.branch_links l ON l.branch_id=b.id
       ${join}
       LEFT JOIN vas_app.client_options o ON o.client_id=u.id
      WHERE ${scope} AND u.id=$2 AND u.is_activated AND COALESCE(o.active,true) AND o.archived_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM vas_app.family_dependents d WHERE d.client_id=u.id)
        AND b.status_id=1 AND s.status_id=1
      ORDER BY member_index,i.position,a.id FOR SHARE OF a,u`,
    [key, job.reminder_owner],
  );
  const confirmed = result.rows.filter((r) => String(r.status_id) === '2');
  if (!confirmed.length) return null;
  const first = confirmed[0];
  const email = String(first.email || '')
    .trim()
    .toLowerCase();
  // A changed address needs fresh booking/verification, never silently send to another inbox.
  if (!isMailAddress(email) || email !== job.recipient.toLowerCase()) return null;
  const minStart = Math.min(...confirmed.map((r) => +r.starts_at));
  if (minStart <= Date.now() || +job.reminder_start > minStart || +job.expires_at <= Date.now())
    return null;
  // Do not mail an outdated schedule if the booking was edited outside the app. A partially
  // cancelled group may start later; send only surviving participants in that case.
  if (!result.rows.some((r) => +r.starts_at === +job.reminder_start)) return null;
  const byVisit = new Map();
  for (const r of confirmed) {
    if (!byVisit.has(r.visit_key))
      byVisit.set(r.visit_key, {
        day: r.day,
        start: r.minute,
        items: [],
        ...(group ? { group: { label: r.label } } : {}),
      });
    const duration = Math.round((r.ends_at - r.starts_at) / 60000);
    byVisit.get(r.visit_key).items.push({
      name: r.service_title,
      who: r.master_name,
      from: r.minute,
      to: r.minute + duration,
      min: duration,
      price: Number(r.booked_price),
    });
  }
  return appointmentMessage(
    { id: first.slug, name: first.salon, address: first.address },
    [...byVisit.values()],
    false,
    true,
  );
}

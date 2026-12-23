import { clock } from '../../public/time.mjs';

export const bookingKey = v => v.group ? 'group-' + v.group.id : 'visit-' + v.id;
export const visitTime = v => Date.parse(v.day + 'T' + clock(v.start) + ':00+03:00');
const minute = 60000;

export function remindAt(start, now = Date.now()) {
  const remaining = start - now;
  // A last-minute booking already gets its confirmation. Leave a gap before reminding.
  for (const lead of [1440,120,15]) {
    if (remaining > (lead + 5) * minute) return new Date(start - lead * minute);
  }
  return new Date(now + Math.floor(remaining / 2));
}

// Called inside the same transaction as the booking, move or cancellation.
export async function syncReminders(c, state, changes) {
  const keys = new Map();
  for (const [v,old] of changes) {
    if (!old || v.start !== old.start || v.day !== old.day || v.cancelled !== old.cancelled ||
        v.completed !== old.completed || (v.group && state.rescheduledGroup === v.group.id)) {
      const key = bookingKey(v);
      keys.set(key, Boolean(keys.get(key) || !old || v.start !== old.start || v.day !== old.day));
    }
  }
  for (const [key,rescheduled] of keys) {
    const active = state.visits.filter(v => bookingKey(v) === key && !v.cancelled && !v.completed);
    const start = Math.min(...active.map(visitTime));
    if (!active.length || start <= Date.now()) {
      await c.query('DELETE FROM vas_app.visit_reminders WHERE booking_key=$1 AND sent_at IS NULL', [key]);
      continue;
    }
    await c.query(
      `INSERT INTO vas_app.visit_reminders AS q(booking_key,channel,starts_at,next_attempt_at)
       VALUES($1,'email',$2,$3),($1,'telegram',$2,$3)
       ON CONFLICT(booking_key,channel) DO UPDATE SET starts_at=$2, next_attempt_at=$3,
       attempts=0, sent_at=NULL, skipped_at=NULL
       WHERE q.starts_at<>$2 AND (q.sent_at IS NULL OR $4)`,
      [key, new Date(start), remindAt(start),rescheduled],
    );
  }
}

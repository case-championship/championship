import { addDays } from '../../public/time.mjs';
import { dailyHours, ensure, shiftsOf } from './schedule.mjs';

// Invoked only inside the same SERIALIZABLE transaction used for reservations.
export async function setOvertime(c, state, user, input, now) {
  ensure(
    user && ['admin', 'host', 'employee', 'master'].includes(user.role),
    'Недостаточно прав',
    user ? 403 : 401,
  );
  const salon = state.salons.find((s) => !s.archived && s.id === input.slug);
  ensure(salon && (user.role === 'admin' || user.salon === salon.id), 'Салон недоступен', 403);
  const master = state.masters.find(
    (m) => m.id === input.master && m.salon === salon.id && m.active && !m.archived,
  );
  ensure(
    master && (user.role !== 'master' || user.masterId === master.id),
    'Мастер недоступен',
    403,
  );
  const { day, extraMinutes } = input;
  ensure(
    typeof day === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(Date.parse(day + 'T00:00:00Z')) &&
      addDays(day, 0) === day &&
      day >= now.date &&
      day <= addDays(now.date, 34),
    'Выберите день в пределах ближайших 35 дней',
  );
  ensure(
    Number.isInteger(extraMinutes) &&
      extraMinutes >= 0 &&
      extraMinutes <= 120 &&
      extraMinutes % 15 === 0,
    'Выберите от 0 до 120 дополнительных минут с шагом 15 минут',
  );
  const hours = dailyHours(shiftsOf(master), salon, day);
  const start = hours?.regularEnd,
    end = start + extraMinutes;
  if (extraMinutes) {
    ensure(hours, 'Дополнительное время можно открыть только после рабочей смены');
    ensure(end <= 1440, 'Дополнительное время не может переходить на следующие сутки');
    ensure(day > now.date || end > now.minute, 'Это время уже прошло');
  }
  const windows = (state.overtime[master.id] ??= {});
  const old = windows[day];
  if (!old && !extraMinutes) return;
  if (old && (!extraMinutes || end < old.end || start !== old.start)) {
    const blocked = state.visits.some(
      (v) =>
        !v.cancelled &&
        v.day === day &&
        v.salon === salon.id &&
        (day > now.date || v.end > now.minute) &&
        v.items.some(
          (x) =>
            x.master === master.id &&
            (!hours || x.from < hours.start || x.to > (extraMinutes ? end : hours.regularEnd)),
        ),
    );
    ensure(!blocked, 'На это время уже есть запись. Сначала перенесите или отмените её.', 409);
  }
  if (extraMinutes) {
    await c.query(
      `INSERT INTO vas_app.master_overtime(master_id,work_day,start_min,end_min)
     VALUES($1,$2,$3,$4) ON CONFLICT(master_id,work_day)
     DO UPDATE SET start_min=EXCLUDED.start_min,end_min=EXCLUDED.end_min`,
      [master.id.slice(2), day, start, end],
    );
    windows[day] = { day, start, end };
  } else {
    await c.query('DELETE FROM vas_app.master_overtime WHERE master_id=$1 AND work_day=$2', [
      master.id.slice(2),
      day,
    ]);
    delete windows[day];
  }
}

// Weekly/branch schedule changes must never move a dated approval onto a new shift.
export async function pruneStaleOvertime(c, state, master, salon) {
  const wins = state.overtime?.[master.id];
  if (!wins) return;
  const shifts = shiftsOf(master);
  for (const [day, window] of Object.entries(wins)) {
    if (master.active && dailyHours(shifts, salon, day)?.regularEnd === window.start) continue;
    await c.query('DELETE FROM vas_app.master_overtime WHERE master_id=$1 AND work_day=$2', [
      master.id.slice(2),
      day,
    ]);
    delete wins[day];
  }
}

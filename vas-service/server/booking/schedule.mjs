import { todayInfo, addDays, dayOf, overlaps, sum } from '../../public/time.mjs';
export function ensure(ok, msg = 'Проверьте данные', status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status, public: true });
}
// Canonical on new writes. Old profiles keep their original data until the next edit.
export function shiftsOf(m) {
  return Array.from({ length: 7 }, (_, weekday) => {
    const row = m.shifts?.find((x) => x.weekday === weekday);
    return row
      ? { weekday, work: row.work, start: row.start, end: row.end }
      : { weekday, work: (m.days || []).includes(weekday), start: m.start, end: m.end };
  });
}
export function legacyHours(shifts, salon) {
  const on = shifts.filter((r) => r.work);
  return {
    days: on.map((r) => r.weekday),
    start: on.length ? Math.min(...on.map((r) => r.start)) : salon.open,
    end: on.length ? Math.max(...on.map((r) => r.end)) : salon.close,
  };
}
export function lineItems(state, salon, items) {
  ensure(
    Array.isArray(items) && items.length > 0 && items.length <= 30,
    'Выберите от 1 до 30 услуг',
  );
  const used = new Set();
  return items.map((item) => {
    const svc = state.services.find((s) => s.salon === salon && s.active && !s.archived && s.id === item?.service);
    const master = state.masters.find(
      (m) => m.salon === salon && m.active && !m.archived && m.id === item?.master,
    );
    const rate = svc && master?.rates[svc.id];
    ensure(rate && !used.has(svc.id), 'Услуга или мастер недоступны. Обновите выбор.', 409);
    used.add(svc.id);
    ensure(
      rate.price === item.price && rate.min === item.min,
      'Цена или время изменились. Проверьте услуги заново.',
      409,
    );
    return {
      service: svc.id,
      name: svc.name,
      master: master.id,
      who: master.name,
      price: rate.price,
      min: rate.min,
    };
  });
}
export function segments(items, start) {
  return items.map((item) => {
    const from = start;
    start += item.min;
    return { ...item, from, to: start };
  });
}
export function availability(state, salon, items, user, skip = null, now = todayInfo()) {
  const shifts = new Map(
    state.masters
      .filter((m) => m.salon === salon.id && m.active && !m.archived)
      .map((m) => [m.id, shiftsOf(m)]),
  );
  const total = sum(items, 'min');
  const days = {};
  for (let i = 0; i < 35; i++) {
    const day = addDays(now.date, i),
      dow = dayOf(day);
    const slots = (days[day] = []);
    if (!items.every((x) => shifts.get(x.master)?.[dow]?.work)) continue;
    const visits = state.visits.filter((v) => !v.cancelled && v.id !== skip && v.day === day);
    const busy = visits.filter((v) => v.salon === salon.id).flatMap((v) => v.items);
    // Reserve the account for every active participant of its existing family bookings.
    // Inside a single new family request distinct participants are still scheduled together.
    const personal = user ? visits.filter((v) => v.client === user.id || v.owner === user.id) : [];
    for (let start = salon.open; start + total <= salon.close; start += 15) {
      if (!i && start <= now.minute) continue;
      if (personal.some((v) => overlaps(start, start + total, v.start, v.end))) continue;
      if (
        segments(items, start).every((part) => {
          const shift = shifts.get(part.master)[dow];
          return (
            part.from >= shift.start &&
            part.to <= shift.end &&
            !busy.some(
              (x) => x.master === part.master && overlaps(part.from, part.to, x.from, x.to),
            )
          );
        })
      )
        slots.push(start);
    }
  }
  return days;
}
export function upcoming(v, now = todayInfo()) {
  return !v.cancelled && (v.day > now.date || (v.day === now.date && v.start > now.minute));
}
export function checkHours(state, record, isMaster) {
  const now = todayInfo(),
    shifts = isMaster ? shiftsOf(record) : null;
  for (const v of state.visits) {
    if (v.cancelled || v.day < now.date || (v.day === now.date && v.end <= now.minute)) continue;
    if (isMaster) {
      const shift = shifts[dayOf(v.day)];
      for (const x of v.items.filter((t) => t.master === record.id))
        ensure(
          record.active && shift.work && x.from >= shift.start && x.to <= shift.end,
          'Изменения затрагивают запись на ' + v.day + '. Сначала перенесите её.',
          409,
        );
    } else if (v.salon === record.id)
      ensure(
        v.start >= record.open && v.end <= record.close,
        'За пределами нового графика есть запись на ' + v.day,
        409,
      );
  }
}

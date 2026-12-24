import { todayInfo, addDays, dayOf, overlaps, sum } from '../../public/time.mjs';
export function ensure(ok, msg = 'Проверьте данные', status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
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
    const svc = state.services.find((s) => s.salon === salon && s.active && s.id === item?.service);
    const master = state.masters.find(
      (m) => m.salon === salon && m.active && m.id === item?.master,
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
// The exact regular end is part of the approval. Moving the weekly shift does not
// silently move the approved extra time with it. An exception never creates a day-off shift.
export function dailyHours(shifts, salon, day, extra) {
  const shift = shifts?.[dayOf(day)];
  if (!shift?.work) return null;
  const start = Math.max(salon.open, shift.start);
  const regularEnd = Math.min(salon.close, shift.end);
  if (!(start < regularEnd)) return null;
  const end =
    extra &&
    extra.start === regularEnd &&
    Number.isInteger(extra.end) &&
    extra.end > regularEnd &&
    extra.end <= Math.min(1440, regularEnd + 120)
      ? extra.end
      : regularEnd;
  return { start, regularEnd, end };
}
export function singleAvailability(state, salon, items, user, skip = null, now = todayInfo()) {
  const shifts = new Map(
    state.masters
      .filter((m) => m.salon === salon.id && m.active && !m.archived)
      .map((m) => [m.id, shiftsOf(m)]),
  );
  const masters = [...new Set(items.map((x) => x.master))];
  const total = sum(items, 'min'),
    days = {},
    overtimeSlots = [];
  for (let i = 0; i < 35; i++) {
    const day = addDays(now.date, i),
      slots = (days[day] = []);
    const hours = new Map(
      masters.map((id) => [
        id,
        dailyHours(shifts.get(id), salon, day, state.overtime?.[id]?.[day]),
      ]),
    );
    if (!masters.length || masters.some((id) => !hours.get(id))) continue;
    const visits = state.visits.filter((v) => !v.cancelled && v.id !== skip && v.day === day);
    const busy = visits.filter((v) => v.salon === salon.id).flatMap((v) => v.items);
    const personal = user ? visits.filter((v) => v.client === user.id || v.owner === user.id) : [];
    const latest = hours.get(items.at(-1).master).end;
    for (let start = salon.open; start + total <= latest; start += 15) {
      if (!i && start <= now.minute) continue;
      if (personal.some((v) => overlaps(start, start + total, v.start, v.end))) continue;
      const parts = segments(items, start);
      if (
        !parts.every((part) => {
          const h = hours.get(part.master);
          return (
            part.from >= h.start &&
            part.to <= h.end &&
            !busy.some(
              (x) => x.master === part.master && overlaps(part.from, part.to, x.from, x.to),
            )
          );
        })
      )
        continue;
      slots.push(start);
      if (parts.some((part) => part.to > hours.get(part.master).regularEnd))
        overtimeSlots.push({ day, start });
    }
  }
  return { slots: days, overtimeSlots };
}
export function availability(...args) {
  return singleAvailability(...args).slots;
}
export function upcoming(v, now = todayInfo()) {
  return !v.cancelled && (v.day > now.date || (v.day === now.date && v.start > now.minute));
}
export function checkHours(state, record, isMaster) {
  const now = todayInfo(),
    shifts = isMaster ? shiftsOf(record) : null;
  for (const v of state.visits) {
    if (v.cancelled || v.day < now.date || (v.day === now.date && v.end <= now.minute)) continue;
    const salon = isMaster ? state.salons.find((s) => s.id === record.salon) : record;
    if (v.salon !== salon?.id) continue;
    for (const x of v.items) {
      if (isMaster && x.master !== record.id) continue;
      const master = isMaster ? record : state.masters.find((m) => m.id === x.master);
      // A wider opening-hours envelope can change where an approved exception starts.
      // Recheck segments with an exception even when the new envelope covers the visit.
      if (
        !isMaster &&
        !state.overtime?.[x.master]?.[v.day] &&
        v.start >= salon.open &&
        v.end <= salon.close
      )
        continue;
      const h =
        master &&
        dailyHours(
          isMaster ? shifts : shiftsOf(master),
          salon,
          v.day,
          state.overtime?.[x.master]?.[v.day],
        );
      ensure(
        master?.active && h && x.from >= h.start && x.to <= h.end,
        isMaster
          ? 'Изменения затрагивают запись на ' + v.day + '. Сначала перенесите её.'
          : 'За пределами нового графика есть запись на ' + v.day,
        409,
      );
    }
  }
}

import { addDays, dayOf, overlaps, todayInfo } from '../../public/time.mjs';
import { dailyHours, ensure, segments, shiftsOf } from './schedule.mjs';

const HORIZON = 35,
  DAY_MS = 86400000;
const stamp = (day, minute) => Date.parse(day + 'T00:00:00+03:00') + minute * 60000;
const put = (map, key, value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};
const future = (day, start, now) => day > now.date || (day === now.date && start > now.minute);
const collides = (list, a, b) => list?.some((x) => overlaps(a, b, x.from, x.to)) || false;

// Legacy dump has a named children's haircut. A newer catalogue may opt in/out explicitly.
// Qualification is still checked separately: only masters with a live tariff may be assigned.
export function isChildService(service) {
  if (typeof service?.isChild === 'boolean') return service.isChild;
  const label = [service?.name, service?.category].join(' ').toLowerCase().replaceAll('ё', 'е');
  return /(?:^|[^\p{L}])(?:детск(?:ая|ий|ое|ие|их|ую|ой|ого|им)|для\s+(?:детей|ребенка))(?=$|[^\p{L}])/u.test(
    label,
  );
}
function cancelledOnTime(v, now) {
  if (v.cancelled !== true || v.cancelledByRole !== 'client' || v.cancelledAt == null) return false;
  const ts = typeof v.cancelledAt === 'number' ? v.cancelledAt : Date.parse(v.cancelledAt);
  const original = stamp(v.day, v.start);
  // now has minute precision. Accept a cancellation already recorded within the current minute.
  return (
    Number.isFinite(ts) &&
    ts < original &&
    original - ts <= DAY_MS &&
    ts < stamp(now.date, now.minute) + 60000
  );
}
function dayIndex(state, salon, day, now, rows) {
  const busy = new Map(),
    personal = new Map(),
    released = new Map();
  for (const v of rows ?? state.visits.filter((v) => v.day === day)) {
    if (!v.cancelled) {
      const interval = { from: v.start, to: v.end };
      put(personal, v.client, interval);
      // A new group must not overlap any existing booking owned by this account,
      // including a guest whose visit outlasts (or survives cancellation of) the organizer's.
      if (v.owner && v.owner !== v.client) put(personal, v.owner, interval);
      if (v.salon === salon.id) for (const x of v.items) put(busy, x.master, x);
    } else if (v.salon === salon.id && cancelledOnTime(v, now)) {
      for (const x of v.items) {
        const ahead = stamp(day, x.from) - stamp(now.date, now.minute);
        if (ahead > 0 && ahead <= DAY_MS) put(released, x.master, x);
      }
    }
  }
  return { busy, personal, released, date: day, weekday: dayOf(day) };
}
// A different procedure can fill the gap: the selected master must offer its tariff,
// and its whole duration must fit starting exactly when the cancelled appointment began.
const isReleased = (index, x) =>
  index.released.get(x.master)?.some((y) => y.from === x.from && x.to <= y.to) || false;

function prepare(state, salon, members, together, user) {
  ensure(salon && !salon.archived, 'Салон недоступен', 404);
  ensure(
    Array.isArray(members) && members.length >= 2 && members.length <= 5,
    'В группе должно быть от 2 до 5 человек',
  );
  ensure(typeof together === 'boolean', 'Выберите формат визита');
  const qualified = state.masters
    .filter((m) => m.salon === salon.id && m.active && !m.archived)
    .map((m) => ({ m, shifts: shiftsOf(m) }));
  const people = members.map((p, i) => {
    ensure(p && (!p.kind || p.kind === 'adult' || p.kind === 'child'), 'Неизвестный тип участника');
    const service = state.services.find(
      (s) => s.id === p.service && s.salon === salon.id && s.active && !s.archived,
    );
    ensure(service, 'Услуга недоступна. Обновите выбор.', 409);
    const kind = p.kind || 'adult';
    ensure(kind !== 'child' || isChildService(service), 'Для ребёнка выберите детскую услугу');
    const choices = [];
    for (const { m, shifts } of qualified) {
      if (p.master != null && m.id !== p.master) continue;
      const rate = m.rates?.[service.id];
      if (
        !rate ||
        !Number.isInteger(rate.min) ||
        rate.min <= 0 ||
        !Number.isFinite(rate.price) ||
        rate.price < 0
      )
        continue;
      choices.push({
        master: m.id,
        who: m.name,
        service: service.id,
        name: service.name,
        price: rate.price,
        min: rate.min,
        kind,
        shifts,
        windows: state.overtime?.[m.id],
      });
    }
    // A selected master disappearing is a stale explicit choice. With automatic assignment a
    // service may have zero available qualified masters, a valid search with an empty result.
    ensure(p.master == null || choices.length, 'Мастер не оказывает выбранную услугу', 409);
    choices.sort(
      (a, b) =>
        a.price - b.price ||
        a.min - b.min ||
        String(a.master).localeCompare(String(b.master), 'en'),
    );
    return { client: p.clientId ?? (i === 0 ? user?.id : null), choices };
  });
  const clients = people.map((p) => p.client).filter(Boolean);
  ensure(
    new Set(clients).size === clients.length,
    'Каждый участник должен быть отдельным человеком',
  );
  return { salon, people, together, owner: user?.id ?? null };
}
function candidate(choice, day, from, person, owner, salon, selection) {
  const { shifts, windows, ...item } = choice,
    to = from + item.min,
    hours = dailyHours(shifts, salon, day.date, windows?.[day.date]);
  if (
    !hours ||
    from < hours.start ||
    to > hours.end ||
    collides(day.busy.get(item.master), from, to) ||
    collides(day.personal.get(person), from, to) ||
    (owner && person !== owner && collides(day.personal.get(owner), from, to))
  )
    return null;
  const part = { ...item, from, to, ...(to > hours.regularEnd ? { overtime: true } : {}) };
  if (selection != null) {
    if (typeof selection === 'string') {
      if (selection !== part.master) return null;
    } else if (
      typeof selection !== 'object' ||
      selection.master !== part.master ||
      ['service', 'price', 'min', 'from', 'to', 'kind'].some(
        (k) => k in selection && selection[k] !== part[k],
      )
    )
      return null;
  }
  return part;
}
// Exact bipartite matching. Each participant gets one distinct master, including the case
// where an early flexible member must give up the only qualified master for a later member.
function distinct(lists, fixedIndex = -1, fixed = null) {
  const assigned = new Array(lists.length),
    occupied = new Map();
  if (fixed) {
    occupied.set(fixed.master, fixedIndex);
    assigned[fixedIndex] = fixed;
  }
  const move = (i, seen) => {
    for (const choice of lists[i]) {
      if (seen.has(choice.master)) continue;
      seen.add(choice.master);
      const other = occupied.get(choice.master);
      if (other == null || (other !== fixedIndex && move(other, seen))) {
        occupied.set(choice.master, i);
        assigned[i] = choice;
        return true;
      }
    }
    return false;
  };
  const order = lists
    .map((_, i) => i)
    .filter((i) => i !== fixedIndex)
    .sort((a, b) => lists[a].length - lists[b].length || a - b);
  return order.every((i) => move(i, new Set())) ? assigned : null;
}
function findParts(ctx, idx, start, selection) {
  const choices = (i, from) =>
    ctx.people[i].choices
      .map((c) =>
        candidate(c, idx, from, ctx.people[i].client, ctx.owner, ctx.salon, selection?.[i]),
      )
      .filter(Boolean);
  if (ctx.together) {
    const lists = ctx.people.map((_, i) => choices(i, start));
    if (lists.some((l) => !l.length)) return null;
    if (idx.released.size) {
      // Try to use a released matching edge, but only when the rest of the group can also fit.
      for (let i = 0; i < lists.length; i++)
        for (const p of lists[i])
          if (isReleased(idx, p)) {
            const assigned = distinct(lists, i, p);
            if (assigned) return assigned;
          }
    }
    return distinct(lists);
  }
  // No gaps: a family can arrive once; order is the order in the form. Durations depend on
  // the actual master. Memoized search explores alternate durations instead of a greedy pick.
  const memo = new Map();
  const walk = (i, cursor, needReleased) => {
    if (i === ctx.people.length) return needReleased ? null : [];
    const key = i + ':' + cursor + ':' + needReleased;
    if (memo.has(key)) return memo.get(key);
    for (const part of choices(i, cursor)) {
      const rest = walk(i + 1, part.to, needReleased && !isReleased(idx, part));
      if (rest) {
        const result = [part, ...rest];
        memo.set(key, result);
        return result;
      }
    }
    memo.set(key, null);
    return null;
  };
  return (idx.released.size && walk(0, start, true)) || walk(0, start, false);
}

export function groupPlan(
  state,
  salon,
  members,
  together,
  user,
  day,
  start,
  now = todayInfo(),
  requestedAssignments = null,
) {
  const ctx = prepare(state, salon, members, together, user);
  if (
    typeof day !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day < now.date ||
    day > addDays(now.date, HORIZON - 1) ||
    !Number.isFinite(Date.parse(day + 'T00:00:00Z')) ||
    addDays(day, 0) !== day ||
    !Number.isInteger(start) ||
    start < salon.open ||
    start >= 1440 ||
    (start - salon.open) % 15 ||
    !future(day, start, now)
  )
    return null;
  if (
    requestedAssignments !== null &&
    (!Array.isArray(requestedAssignments) ||
      requestedAssignments.length !== members.length ||
      requestedAssignments.some(
        (x) =>
          x == null ||
          (typeof x !== 'string' && (typeof x !== 'object' || typeof x.master !== 'string')),
      ))
  )
    return null;
  const idx = dayIndex(state, salon, day, now);
  const parts = findParts(ctx, idx, start, requestedAssignments);
  if (!parts) return null;
  return {
    day,
    start,
    end: Math.max(...parts.map((x) => x.to)),
    together,
    ...(parts.some((x) => x.overtime) ? { overtime: true } : {}),
    priority: parts.some((x) => isReleased(idx, x)),
    total: Math.round(parts.reduce((n, x) => n + x.price, 0) * 100) / 100,
    members: parts,
  };
}

export function groupAvailability(state, salon, members, together, user = null, now = todayInfo()) {
  const ctx = prepare(state, salon, members, together, user),
    slots = {},
    options = {},
    prioritySlots = [],
    overtimeSlots = [],
    byDay = new Map();
  for (const v of state.visits) put(byDay, v.day, v);
  let nearest = null;
  for (let n = 0; n < HORIZON; n++) {
    const day = addDays(now.date, n),
      idx = dayIndex(state, salon, day, now, byDay.get(day) || []);
    slots[day] = [];
    options[day] = [];
    const lastEnd = ctx.people.reduce(
      (latest, p) =>
        p.choices.reduce(
          (n, c) => Math.max(n, dailyHours(c.shifts, salon, day, c.windows?.[day])?.end ?? 0),
          latest,
        ),
      0,
    );
    for (let start = salon.open; start < lastEnd; start += 15) {
      if (!future(day, start, now)) continue;
      const parts = findParts(ctx, idx, start);
      if (!parts) continue;
      const priority = parts.some((x) => isReleased(idx, x));
      slots[day].push(start);
      const overtime = parts.some((x) => x.overtime);
      options[day].push({
        start,
        priority,
        ...(overtime ? { overtime: true } : {}),
        members: parts,
      });
      if (overtime) overtimeSlots.push({ day, start });
      nearest ??= { day, start };
      if (priority) prioritySlots.push({ day, start });
    }
  }
  return { slots, options, nearest, prioritySlots, overtimeSlots };
}

// Additive metadata only. The original single-visitor scheduler is unmodified. Call with
// its real availability result: expired, conflicting or already rebooked starts cannot surface.
export function singleRecommendations(state, salon, items, slots, now = todayInfo()) {
  const picks = [];
  for (const day of [now.date, addDays(now.date, 1)]) {
    if (!slots?.[day]?.length) continue;
    const idx = dayIndex(state, salon, day, now);
    if (!idx.released.size) continue;
    for (const start of slots[day]) {
      if (!future(day, start, now)) continue;
      const parts = segments(items, start);
      if (
        parts.some((x) => isReleased(idx, x)) &&
        !parts.some((x) => collides(idx.busy.get(x.master), x.from, x.to))
      )
        picks.push({ day, start });
    }
  }
  return picks;
}

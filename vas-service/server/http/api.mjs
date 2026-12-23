import { telegramAccount } from '../reminders/telegram.mjs';
import { validateAction } from './validation.mjs';
import { transact } from '../db/repository.mjs';
import {
  token,
  digest,
  matches,
  passwordHash,
  sessionCookie,
  publicUser,
} from '../auth/credentials.mjs';
import {
  lineItems,
  segments,
  availability,
  upcoming,
  checkHours,
  ensure,
  shiftsOf,
  legacyHours,
} from '../booking/schedule.mjs';
import { sum, todayInfo } from '../../public/time.mjs';
import { familyAction } from '../booking/family.mjs';
import { singleRecommendations, isChildService } from '../booking/group-schedule.mjs';
import {
  safeImageUrl,
  imageInput,
  phoneInput,
  relatedBranches,
  publicBranch,
} from './branch-profile.mjs';
import { masterPortfolio, changePortfolio, reviewComment } from './portfolio.mjs';
import { checkEnvelope, checkActionBody, publicError, portfolioBodyLimit } from './protocol.mjs';
import {
  beginActivation,
  consumeActivation,
  duplicateRegistration,
  invalidLink,
  pendingLogin,
  resendActivation,
  requireMail,
} from '../email/activation.mjs';
import { visitNotice } from '../email/visit-notice.mjs';
import { isMailAddress } from '../email/mailer.mjs';
const uid = () => crypto.randomUUID();
const CONSENT_VERSION = 'personal-data-2026-12-23-v1';
const text = (s, max = 80, min = 1) => {
  ensure(
    typeof s === 'string' && s.trim().length >= min && s.trim().length <= max,
    'Проверьте заполнение полей',
  );
  return s.trim();
};
const num = (n, a = 0, b = 1439) => {
  ensure(Number.isInteger(n) && n >= a && n <= b, 'Допустимое значение от ' + a + ' до ' + b);
  return n;
};
const find = (list, id) => list.find((x) => x.id === id);
function save(rows, obj) {
  const old = find(rows, obj.id);
  if (old) Object.assign(old, obj);
  else rows.push(obj);
}
const openSalon = (state, id) => state.salons.find((s) => s.id === id && !s.archived) || null;
function uniqueEmail(input, state, old, masterId = null) {
  const email = text(input, 160).toLowerCase();
  ensure(isMailAddress(email), 'Проверьте адрес электронной почты');
  ensure(
    !state.users.some(
      (u) =>
        u.id !== old?.id &&
        u.email === email &&
        !(masterId && u.archived && u.role === 'master' && u.masterId === masterId),
    ),
    'Эта почта уже зарегистрирована',
    409,
  );
  return email;
}
async function account(data, state, old, role) {
  const email = uniqueEmail(data.email, state, old);
  const phone = text(data.phone ?? '', 26, 0);
  ensure(
    !phone || (/^\+?[\d\s()\-]+$/.test(phone) && /^\d{10,15}$/.test(phone.replace(/\D/g, ''))),
    'Проверьте номер телефона',
  );
  if (['employee', 'host'].includes(role))
    ensure(openSalon(state, data.salon), 'Выберите действующий салон');
  return {
    id: old?.id || (await state.nextId(role === 'client' ? 'c' : 'e')),
    name: text(data.name, 60, 2),
    phone,
    email,
    role,
    active: true,
    salon: ['employee', 'host'].includes(role) ? data.salon : null,
  };
}
function masterFor(state, u) {
  return (
    u?.role === 'master' && state.masters.find((m) => m.id === u.masterId && m.salon === u.salon)
  );
}
function accountEnabled(state, u) {
  return (
    u?.active &&
    !u.dependent &&
    !u.archived &&
    (!['employee', 'master', 'host'].includes(u.role) || openSalon(state, u.salon)) &&
    (u.role !== 'master' || masterFor(state, u)?.active)
  );
}
const cancellable = (v, today) => !v.completed && !v.completedMasters?.length && upcoming(v, today);
const tookPart = (v, u) => v.salon === u.salon && v.items.some((i) => i.master === u.masterId);
const marksBase = ['punctuality', 'politeness'];
const marksMaster = [...marksBase, 'quality'];
const ended = (v, today) => v.day < today.date || (v.day === today.date && v.end <= today.minute);
const completedVisit = (v, today) => v.completed === true && !v.cancelled && ended(v, today);
function addMark(index, id, marks, keys) {
  let total = index.get(id);
  if (!total) {
    total = { count: 0 };
    index.set(id, total);
  }
  total.count++;
  for (const key of keys)
    if (Number.isFinite(marks[key])) {
      total[key] = (total[key] || 0) + marks[key];
      total[key + 'N'] = (total[key + 'N'] || 0) + 1;
    }
}
function aggregate(index, id, keys) {
  const total = index.get(id),
    count = total?.count || 0;
  const result = { count, average: null };
  const round = (n) => Math.round(n * 10) / 10;
  for (const key of keys)
    result[key] = total?.[key + 'N'] ? round(total[key] / total[key + 'N']) : null;
  if (count)
    result.average = round(
      keys.reduce((n, k) => n + (total[k] || 0), 0) /
        keys.reduce((n, k) => n + (total[k + 'N'] || 0), 0),
    );
  return result;
}
function ratingIndexes(state, u, today) {
  const masters = new Map(),
    clients = new Map();
  for (const { client, salon, mark } of state.independent || []) {
    if (mark.direction === 'master') addMark(masters, mark.master, mark, marksMaster);
    else if (
      u &&
      (u.role === 'admin' ||
        u.id === client ||
        (['employee', 'host'].includes(u.role) && u.salon === salon) ||
        (u.role === 'master' && u.masterId === mark.master))
    )
      addMark(clients, client, mark, marksBase);
  }
  // Only keep the client aggregates the current viewer is allowed to see.
  for (const v of state.visits) {
    if (!completedVisit(v, today)) continue;
    for (const mark of v.reviews || []) {
      if (mark.direction === 'master') addMark(masters, mark.master, mark, marksMaster);
      if (
        mark.direction === 'client' &&
        u &&
        (u.role === 'admin' ||
          (u.role === 'client' && v.client === u.id) ||
          (['employee', 'host'].includes(u.role) && v.salon === u.salon) ||
          (u.role === 'master' &&
            v.salon === u.salon &&
            mark.master === u.masterId &&
            tookPart(v, u)))
      ) {
        addMark(clients, v.client, mark, marksBase);
      }
    }
  }
  return { masters, clients };
}
// The underlying rating row is the authority for the target; the request never chooses a client, master or branch.
function* ratingRecords(state, u) {
  if (u?.role !== 'admin' && u?.role !== 'employee') return;
  const allowed = (salon) => u.role === 'admin' || salon === u.salon;
  for (const v of state.visits)
    if (allowed(v.salon))
      for (const mark of v.reviews || [])
        yield { client: v.client, salon: v.salon, mark, visit: v, independent: null };
  for (const item of state.independent || [])
    if (allowed(item.salon)) yield { ...item, visit: null, independent: item };
}
function ratingEntries(state, u) {
  const masters = new Map(state.masters.map((m) => [m.id, m.name])),
    users = new Map(state.users.map((x) => [x.id, x.name]));
  const salons = new Map(state.salons.map((x) => [x.id, x]));
  return Array.from(ratingRecords(state, u), ({ client, salon, mark, visit }) => ({
    id: mark.id,
    direction: mark.direction,
    master: mark.master,
    masterName: masters.get(mark.master),
    client,
    clientName: users.get(client),
    salon,
    salonName: salons.get(salon)?.name,
    salonAddress: salons.get(salon)?.address || null,
    // Historical records without a stored appointment link have no verified visit/date.
    visitId: mark.linked && visit ? visit.id : null,
    day: mark.linked && visit ? visit.day : null,
    punctuality: mark.punctuality,
    politeness: mark.politeness ?? null,
    ...(mark.direction === 'master' ? { quality: mark.quality } : {}),
  }));
}
function personnelFields(m) {
  return { employmentStart: m.employmentStart || '', contactPhone: m.contactPhone || '' };
}
function validatedPhone(value) {
  const phone = text(value, 26, 0);
  ensure(
    !phone || (/^\+?[\d\s()\-]+$/.test(phone) && /^\d{10,15}$/.test(phone.replace(/\D/g, ''))),
    'Проверьте служебный телефон: от 10 до 15 цифр',
  );
  return phone;
}
function validatedDate(value) {
  ensure(typeof value === 'string', 'Укажите дату в формате ГГГГ-ММ-ДД');
  if (value === '') return '';
  const day = new Date(value + 'T00:00:00Z');
  ensure(
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      value.slice(0, 4) !== '0000' &&
      Number.isFinite(day.getTime()) &&
      day.toISOString().slice(0, 10) === value,
    'Укажите существующую дату в формате ГГГГ-ММ-ДД',
  );
  return value;
}
function submittedShifts(b, old, salon) {
  let incoming;
  if (Object.hasOwn(b, 'shifts')) {
    ensure(Array.isArray(b.shifts) && b.shifts.length === 7, 'Передайте расписание на семь дней');
    incoming = b.shifts;
  } else if (old && !['start', 'end', 'days'].some((k) => Object.hasOwn(b, k))) {
    incoming = shiftsOf(old);
  } else {
    ensure(Array.isArray(b.days), 'Выберите рабочие дни');
    const days = [...new Set(b.days.map((x) => num(x, 0, 6)))].sort((a, b) => a - b);
    const start = num(b.start),
      end = num(b.end);
    ensure(start < end, 'Проверьте границы смены');
    // Old editors only know a weekly envelope. Saving the same envelope must not flatten
    // custom daily hours. A conflicting legacy edit needs the weekday-aware editor.
    const prev = old?.shifts && shiftsOf(old),
      summary = prev && legacyHours(prev, salon);
    if (
      prev &&
      summary.start === start &&
      summary.end === end &&
      days.join() === summary.days.join()
    )
      incoming = prev;
    else {
      if (prev)
        ensure(
          new Set(prev.filter((r) => r.work).map((r) => r.start + ':' + r.end)).size <= 1,
          'У мастера разные часы по дням. Откройте обновлённый редактор расписания.',
          409,
        );
      incoming = shiftsOf({ days, start, end });
    }
  }
  const seen = new Set();
  const rows = incoming
    .map((r) => {
      ensure(
        r && typeof r === 'object' && !Array.isArray(r) && typeof r.work === 'boolean',
        'Проверьте формат смены',
      );
      const weekday = num(r.weekday, 0, 6),
        start = num(r.start),
        end = num(r.end);
      ensure(!seen.has(weekday), 'День недели встречается несколько раз');
      seen.add(weekday);
      ensure(start < end, 'Начало смены должно быть раньше окончания');
      ensure(
        !r.work || (start >= salon.open && end <= salon.close),
        'Рабочая смена выходит за часы работы салона',
      );
      return { weekday, work: r.work, start, end };
    })
    .sort((a, b) => a.weekday - b.weekday);
  return rows;
}
function view(state, u, id, canSetup) {
  const host = u?.role === 'host',
    staff = host || u?.role === 'employee',
    admin = u?.role === 'admin',
    personal = u?.role === 'master',
    today = todayInfo();
  const salon = openSalon(state, staff || personal ? u.salon : id);
  const ratings = ratingIndexes(state, u, today);
  const access = new Map(),
    accessId = new Map();
  if (staff || admin)
    for (const x of state.users)
      if (x.role === 'master' && !x.archived && (admin || x.salon === u.salon)) {
        access.set(x.masterId, { email: x.email, active: x.active });
        accessId.set(x.masterId, x.id);
      }
  function userDetails(x) {
    const value = publicUser(x);
    if (x?.role === 'client')
      return { ...value, rating: aggregate(ratings.clients, x.id, marksBase) };
    if (x?.role === 'master')
      return { ...value, name: masterFor(state, x).name, masterId: x.masterId };
    return value;
  }
  const out = {
    user: userDetails(u),
    salon: publicBranch(state, salon, u),
    setup: canSetup && !state.users.some((x) => x.role === 'admin'),
    today,
  };
  if (admin || u?.role === 'employee') out.ratingEntries = ratingEntries(state, u);
  if (admin || host) {
    out.salons = (admin ? state.salons.filter((s) => !s.archived) : [salon]).map((s) =>
      publicBranch(state, s, u),
    );
    const localCustomers = host
      ? new Set(state.visits.filter((v) => v.salon === u.salon).map((v) => v.owner || v.client))
      : null;
    out.users = state.users
      .filter(
        (x) =>
          !x.archived &&
          !x.dependent &&
          (admin
            ? ['employee', 'client', 'host'].includes(x.role)
            : (x.role === 'employee' && x.salon === u.salon) ||
              (x.role === 'client' && localCustomers.has(x.id))),
      )
      .map(userDetails);
    out.masterAccounts = state.masters
      .filter((m) => !m.archived && openSalon(state, m.salon) && (admin || m.salon === u.salon))
      .map((m) => ({
        id: m.id,
        salon: m.salon,
        name: m.name,
        active: m.active,
        ...personnelFields(m),
        account: access.get(m.id) || null,
        accountId: accessId.get(m.id) || null,
      }));
  }
  if (salon) {
    const catalog = state.services.filter((s) => s.salon === salon.id && !s.archived),
      serviceIds = new Set(catalog.map((s) => s.id));
    out.masters = state.masters
      .filter(
        (x) =>
          !x.archived &&
          x.salon === salon.id &&
          (staff || x.active) &&
          (!personal || x.id === u.masterId),
      )
      .map((m) => {
        const shifts = shiftsOf(m);
        // Explicit projection; staff fields must not leak via /s/:id or showcase.
        return {
          id: m.id,
          salon: m.salon,
          name: m.name,
          job: m.job,
          active: m.active,
          rates: Object.fromEntries(Object.entries(m.rates).filter(([id]) => serviceIds.has(id))),
          shifts,
          ...legacyHours(shifts, salon),
          rating: aggregate(ratings.masters, m.id, marksMaster),
          ...(staff || personal || admin ? personnelFields(m) : {}),
          ...(staff
            ? { account: access.get(m.id) || null, accountId: accessId.get(m.id) || null }
            : {}),
        };
      });
    out.services = catalog
      .filter((x) => staff || (x.active && out.masters.some((m) => m.rates[x.id])))
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ ...s, childEligible: isChildService(s) }));
  }
  if (personal) out.masterProfile = out.masters[0];
  if (staff || personal || admin || u?.role === 'client')
    out.visits = state.visits
      .filter((v) =>
        admin
          ? Boolean(v.group)
          : staff
            ? v.salon === u.salon
            : personal
              ? tookPart(v, u)
              : (v.owner || v.client) === u.id,
      )
      .map((v) => {
        const c = find(state.users, v.client),
          owner = v.owner ? find(state.users, v.owner) : c,
          completed = completedVisit(v, today);
        const direction = staff || personal ? 'client' : 'master';
        // The master sees only their own appointment segments and price, including
        // split visits with a different specialist in the middle.
        const items = personal ? v.items.filter((x) => x.master === u.masterId) : v.items;
        const start = personal ? Math.min(...items.map((x) => x.from)) : v.start;
        const end = personal ? Math.max(...items.map((x) => x.to)) : v.end;
        const total = personal ? sum(items, 'price') : v.total;
        const myPartCompleted =
          personal && (completed || Boolean(v.completedMasters?.includes(u.masterId)));
        const participants = new Map(items.map((x) => [x.master, x.who]));
        const reviewTargets = Array.from(participants, ([master, name]) => {
          const reviewed = Boolean(
            v.reviews?.some((r) => r.direction === direction && r.master === master),
          );
          return { master, name, canReview: completed && !reviewed, reviewed };
        });
        // Explicit allow-list: exclude contained reviews, other participants and completion records.
        const { id, client, salon, day, cancelled } = v;
        return {
          id,
          client,
          salon,
          day,
          start,
          end,
          total,
          items,
          cancelled,
          completed,
          status: v.status,
          ...(v.group
            ? {
                group: { ...v.group },
                ownerName: owner?.name,
                clientName: v.group.index === 0 ? owner?.name : v.group.label,
              }
            : {}),
          canComplete:
            (staff || (personal && !myPartCompleted)) &&
            !cancelled &&
            !completed &&
            ended(v, today),
          reviewTargets,
          location: publicBranch(state, find(state.salons, v.salon)),
          upcoming: personal ? !cancelled && !ended({ day, end }, today) : upcoming(v, today),
          ...(personal
            ? {
                myPartCompleted,
                ownMinutes: sum(items, 'min'),
                canCancel: cancellable(v, today),
                hasOtherMasters: items.length < v.items.length,
              }
            : {}),
          ...(staff || personal
            ? {
                clientName: c?.name || 'Клиент',
                clientRating: aggregate(ratings.clients, v.client, marksBase),
              }
            : {}),
          ...(staff || admin || (personal && v.group)
            ? { contact: [owner?.name, owner?.phone, owner?.email].filter(Boolean).join(' · ') }
            : {}),
        };
      })
      .sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
  return out;
}
async function run(state, b, sid, scope, connection) {
  const now = Date.now();
  const session = state.sessions.find(
    (s) => s.id === sid && s.expires > now && s.owner === scope.owner,
  );
  const u = state.users.find(
    (x) => x.id === session?.userId && x.isActivated !== false && accountEnabled(state, x),
  );
  const { action, id } = b;
  const role = (...rs) => ensure(u && rs.includes(u.role), 'Недостаточно прав', u ? 403 : 401);
  const out = (user = u) => {
    const data = view(state, user, b.slug || state.salons.find((s) => !s.archived)?.id, scope.setup);
    if (user?.role === 'client') data.reminders = {email:scope.mailEnabled, telegram:Boolean(scope.telegram?.username)};
    return data;
  };
  if (action === 'state') return {data: out()};
  if (['telegramStatus','telegramLink','telegramDisconnect'].includes(action)) {
    role('client');
    return {data: await telegramAccount(connection,u,action,scope.telegram)};
  }
  if (action === 'masterPortfolio') {
    const salon = openSalon(state, b.slug);
    const master =
      salon &&
      state.masters.find(
        (m) => m.id === b.master && m.salon === salon.id && m.active && !m.archived,
      );
    ensure(master, 'Профиль мастера недоступен', 404);
    const today = todayInfo(now),
      marks = [];
    for (const v of state.visits)
      if (v.salon === salon.id && completedVisit(v, today))
        for (const m of v.reviews)
          if (m.direction === 'master' && m.master === master.id) marks.push(m);
    for (const r of state.independent)
      if (r.salon === salon.id && r.mark.direction === 'master' && r.mark.master === master.id)
        marks.push(r.mark);
    const index = new Map();
    for (const m of marks) addMark(index, master.id, m, marksMaster);
    return {
      data: await masterPortfolio(
        connection,
        master,
        aggregate(index, master.id, marksMaster),
        marks,
      ),
    };
  }
  if (action === 'portfolioSave' || action === 'portfolioDelete') {
    role('master');
    const master = masterFor(state, u);
    ensure(
      master?.active && !master.archived && b.slug === master.salon,
      'Доступны только работы вашего профиля',
      403,
    );
    return { data: await changePortfolio(connection, master, b) };
  }
  if (action === 'directory') {
    const salons = state.salons
      .filter((s) => !s.archived)
      .map((salon) => {
        const { id } = salon;
        const active = state.masters.filter((m) => m.salon === id && m.active && !m.archived);
        const services = state.services
          .filter(
            (s) => s.salon === id && s.active && !s.archived && active.some((m) => m.rates[s.id]),
          )
          .map(({ name, category }) => ({ name, category }));
        return { ...publicBranch(state, salon), services };
      });
    return { data: { salons, user: publicUser(u) } };
  }
  if (action === 'showcase') {
    const catalog = view(state, null, b.slug, false);
    const examples = state.salons.filter((s) => !s.archived).map(({ id, name }) => ({ id, name }));
    ensure(catalog.salon && examples.some((s) => s.id === b.slug), 'Салон не найден', 404);
    return { data: { ...catalog, examples } };
  }
  state.sessions = state.sessions.filter((s) => s.expires > now);
  state.limits = state.limits.filter((x) => x.expires > now);
  if (action === 'logout') {
    state.sessions = state.sessions.filter((x) => x.id !== sid);
    return { data: out(null), cookie: '' };
  }
  const establishSession = async (user) => {
    const cookie = token();
    state.sessions = state.sessions.filter((s) => s.id !== sid);
    state.sessions.push({
      id: await digest(cookie),
      userId: user.id,
      owner: scope.owner,
      expires: now + 604800000,
    });
    return { data: out(user), cookie };
  };
  if (action === 'resendActivation') {
    requireMail(scope);
    return resendActivation(connection, state, b.challengeId, now);
  }
  if (action === 'activateEmail') {
    const activated = await consumeActivation(connection, state, b.token, u);
    if (!activated) return invalidLink();
    const result = await establishSession(activated.user);
    result.data.activationBranch = activated.branch;
    return result;
  }
  if (['login', 'register', 'setup'].includes(action)) {
    const email = text(b.email, 160).toLowerCase();
    ensure(isMailAddress(email), 'Проверьте адрес электронной почты');
    const limiter = await digest(scope.originKey + '|' + email);
    let limit = find(state.limits, limiter);
    ensure(!limit || limit.count < 10, 'Слишком много попыток. Подождите 10 минут.', 429);
    let user;
    if (action === 'register') {
      requireMail(scope);
      ensure(
        b.consent === true && b.consentVersion === CONSENT_VERSION,
        'Для регистрации подтвердите актуальное согласие на обработку персональных данных.',
        400,
      );
      const name = text(b.name, 60, 2),
        phone = text(b.phone ?? '', 26, 0);
      ensure(
        !phone || (/^\+?[\d\s()\-]+$/.test(phone) && /^\d{10,15}$/.test(phone.replace(/\D/g, ''))),
        'Проверьте номер телефона',
      );
      const hash = await passwordHash(b.password);
      // A limit across destination addresses prevents one browser origin from filling the mail queue.
      const key = await digest('register-mail|' + scope.originKey),
        shared = find(state.limits, key);
      ensure(
        !shared || shared.count < 25,
        'Слишком много регистраций. Попробуйте через 10 минут.',
        429,
      );
      if (shared) shared.count++;
      else state.limits.push({ id: key, count: 1, expires: now + 600000 });
      if (state.users.some((x) => x.email === email)) return duplicateRegistration(email);
      const client = {
        id: await state.nextId('c'),
        role: 'client',
        active: true,
        isActivated: false,
        salon: null,
        name,
        phone,
        email,
        hash,
      };
      state.users.push(client);
      state.acceptedConsent = { client: client.id, version: CONSENT_VERSION, at: new Date(now) };
      return beginActivation(connection, state, client, b.slug, now);
    }
    if (action === 'login') {
      const candidates = state.users.filter((x) => x.email === email && accountEnabled(state, x));
      // Legacy clients and employees have independent email indexes. Do not select by table order
      // or allow a requested role to resolve identical working credentials to a privileged account.
      const verified = [];
      for (const candidate of candidates)
        if (await matches(b.password, candidate.hash)) verified.push(candidate);
      if (verified.length !== 1) {
        if (limit) limit.count++;
        else state.limits.push({ id: limiter, count: 1, expires: now + 600000 });
        return { error: 'Неверная почта или пароль', status: 401 };
      }
      user = verified[0];
      if (b.expectedRole !== undefined) {
        ensure(
          ['admin', 'employee', 'host', 'master'].includes(b.expectedRole),
          'Неизвестная роль для входа',
          400,
        );
        ensure(
          user.role === b.expectedRole,
          'Эта учётная запись не подходит для выбранной роли. Используйте общую форму входа.',
          403,
        );
      }
      if (user.role === 'client' && user.isActivated === false) {
        state.limits = state.limits.filter((x) => x.id !== limiter);
        return pendingLogin(connection, user, now);
      }
    } else {
      ensure(
        scope.setup && !state.users.some((x) => x.role === 'admin'),
        'Настройка недоступна',
        403,
      );
      user = await account(b, state, null, 'admin');
      user.hash = await passwordHash(b.password);
      state.users.push(user);
    }
    state.limits = state.limits.filter((x) => x.id !== limiter);
    return establishSession(user);
  }
  // Scope is derived only from the authenticated account, never a request-supplied salon.
  const localHost = u?.role === 'host';
  if (localHost && Object.hasOwn(b, 'salon'))
    ensure(b.salon === u.salon, 'Доступен только ваш салон', 403);
  if (['groupSlots', 'groupBook', 'groupCancel'].includes(action)) {
    const result = await familyAction(state, b, u, now);
    if (action === 'groupBook')
      result.emailQueued = await visitNotice(
        connection,
        state,
        result.confirmedVisits.map((id) => find(state.visits, id)),
        scope,
        Boolean(b.id),
      );
    return { data: action === 'groupSlots' ? result : { ...out(), ...result } };
  }
  if (action === 'ratingModerate') {
    role('admin', 'employee');
    ensure(typeof id === 'string' && /^(?:mr|cr)-[0-9]{1,19}$/.test(id), 'Оценка не найдена', 404);
    const row = Array.from(ratingRecords(state, u)).find((x) => x.mark.id === id);
    ensure(row, 'Оценка не найдена', 404);
    const { mark, salon, visit, independent } = row,
      keys = mark.direction === 'master' ? marksMaster : marksBase;
    const previous = Object.fromEntries(keys.map((k) => [k, mark[k] ?? null]));
    let next = null;
    if (b.operation === 'update') {
      ensure(
        mark.direction === 'master' || !Object.hasOwn(b, 'quality'),
        'Для клиента нет оценки качества работы',
        400,
      );
      next = Object.fromEntries(
        keys.map((k) => [
          k,
          k === 'politeness' && mark.direction === 'client' && previous[k] === null && b[k] === null
            ? null
            : num(b[k], 1, 5),
        ]),
      );
      Object.assign(mark, next);
    } else if (b.operation === 'delete') {
      ensure(b.confirm === true, 'Подтвердите удаление оценки', 400);
      if (visit) visit.reviews.splice(visit.reviews.indexOf(mark), 1);
      else state.independent.splice(state.independent.indexOf(independent), 1);
    } else ensure(false, 'Неизвестное действие с оценкой', 400);
    state.ratingChange = {
      id,
      direction: mark.direction,
      actor: u.id,
      salon,
      operation: b.operation,
      previous,
      next,
    };
    return { data: out() };
  }
  if (action === 'archive') {
    role('admin', 'host');
    ensure(b.confirm === true, 'Подтвердите удаление', 400);
    ensure(
      ['salon', 'employee', 'client', 'masterAccount', 'host', 'master', 'service'].includes(
        b.type,
      ) &&
        typeof id === 'string' &&
        id.length > 0 &&
        id.length <= 180,
      'Неизвестный объект для удаления',
      400,
    );
    if (localHost)
      ensure(
        ['employee', 'masterAccount', 'master', 'service'].includes(b.type),
        'Недостаточно прав',
        403,
      );
    const salonArchive = b.type === 'salon',
      catalog = b.type === 'master' || b.type === 'service';
    const target = find(
      salonArchive
        ? state.salons
        : b.type === 'master'
          ? state.masters
          : b.type === 'service'
            ? state.services
            : state.users,
      id,
    );
    if (!salonArchive && !catalog && target?.role === 'admin')
      ensure(false, 'Нельзя удалить глобального администратора', 403);
    ensure(
      target &&
        !target.dependent &&
        (salonArchive ||
          catalog ||
          target.role === (b.type === 'masterAccount' ? 'master' : b.type)) &&
        (!localHost || target.salon === u.salon),
      'Объект не найден',
      404,
    );
    if (target.archived) return { data: out() };
    const today = todayInfo(now);
    if (salonArchive || b.type === 'client' || catalog) {
      const conflict = state.visits.some(
        (v) =>
          !v.cancelled &&
          !ended(v, today) &&
          (salonArchive
            ? v.salon === id
            : catalog
              ? v.salon === target.salon && v.items.some((i) => i[b.type] === id)
              : (v.owner || v.client) === id),
      );
      ensure(
        !conflict,
        'Есть предстоящая или текущая запись. Сначала отмените её или дождитесь окончания визита.',
        409,
      );
    }
    target.archived = true;
    target.archivedAt = now;
    if (catalog) target.active = false;
    const affected = salonArchive
      ? state.users.filter((x) => ['master', 'employee', 'host'].includes(x.role) && x.salon === id)
      : b.type === 'master'
        ? state.users.filter(
            (x) => x.role === 'master' && x.salon === target.salon && x.masterId === id,
          )
        : b.type === 'service'
          ? []
          : [target];
    const revoked = new Set();
    for (const x of affected) {
      x.archived = true;
      x.archivedAt ??= now;
      x.active = false;
      revoked.add(x.id);
    }
    state.sessions = state.sessions.filter((s) => !revoked.has(s.userId));
    return { data: out() };
  }
  if (action === 'salon') {
    role('admin', 'host');
    if (localHost)
      ensure(
        id === u.salon && (!b.code || b.code === u.salon),
        'Вы можете редактировать только свой салон',
        403,
      );
    ensure(!id || openSalon(state, id), 'Салон недоступен', 404);
    const slug = id || text(b.code, 50, 2).toLowerCase();
    ensure(
      /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug),
      'Для ссылки используйте латинские буквы, цифры и дефис',
    );
    ensure(id || !find(state.salons, slug), 'Такая ссылка уже занята');
    ensure(id || !/^branch-\d+$/.test(slug), 'Выберите другую ссылку для салона');
    const old = find(state.salons, id),
      has = (k) => Object.hasOwn(b, k);
    const salon = {
      id: slug,
      name: old && !has('name') ? old.name : text(b.name, 45),
      address: old && !has('address') ? old.address : text(b.address, 120),
      phone: has('phone') ? phoneInput(b.phone) : (old?.phone ?? null),
      logoUrl: has('logoUrl') ? imageInput(b.logoUrl) : (old?.logoUrl ?? null),
    };
    if (has('bannerUrl')) salon.bannerUrl = imageInput(b.bannerUrl);
    else if (old) salon.bannerUrl = old.bannerUrl; // For a new branch leave it omitted: PostgreSQL supplies its default.
    if (has('open') || has('close')) {
      ensure(
        has('open') && has('close') && (b.open === null) === (b.close === null),
        'Укажите обе границы времени работы',
      );
      salon.publishedOpen = b.open === null ? null : num(b.open);
      salon.publishedClose = b.close === null ? null : num(b.close, 0, 1440);
      ensure(
        salon.publishedOpen == null || salon.publishedOpen < salon.publishedClose,
        'Проверьте время работы',
      );
    } else {
      salon.publishedOpen = old?.publishedOpen ?? null;
      salon.publishedClose = old?.publishedClose ?? null;
    }
    salon.open = salon.publishedOpen ?? 540;
    salon.close = salon.publishedClose ?? 1080;
    if (old) {
      const linked = relatedBranches(state, old);
      if (salon.name !== old.name) {
        ensure(
          !localHost || linked.length === 1,
          'Название общее для нескольких филиалов. Обратитесь к администратору.',
          403,
        );
        for (const row of linked) row.name = salon.name;
      }
      if (has('logoUrl') && salon.logoUrl !== old.logoUrl) {
        // A host may echo an unchanged public (normalized) URL, but never update a shared brand.
        if (localHost && linked.length > 1) {
          ensure(
            salon.logoUrl === safeImageUrl(old.logoUrl),
            'Логотип общий для нескольких филиалов. Обратитесь к администратору.',
            403,
          );
          salon.logoUrl = old.logoUrl;
        } else for (const row of linked) row.logoUrl = salon.logoUrl;
      }
    }
    if (!old || salon.open !== old.open || salon.close !== old.close)
      checkHours(state, salon, false);
    save(state.salons, salon);
    return () => ({ data: out() });
  } else if (action === 'masterAccount') {
    role('employee', 'admin', 'host');
    const m = find(state.masters, b.master);
    ensure(
      m && !m.archived && openSalon(state, m.salon) && (u.role === 'admin' || m.salon === u.salon),
      'Мастер недоступен',
      404,
    );
    const old = state.users.find((x) => x.role === 'master' && !x.archived && x.masterId === m.id);
    ensure(
      !(b.createOnly === false && !old) &&
        (b.expectedAccountId === undefined || b.expectedAccountId === (old?.id || null)),
      'Доступ мастера изменился. Обновите список.',
      409,
    );
    ensure(
      !(b.createOnly === true && old),
      'Другой сотрудник уже создал вход для мастера. Обновите список.',
      409,
    );
    ensure(!old || old.salon === m.salon, 'Профиль доступа не соответствует салону', 409);
    ensure(b.active === undefined || typeof b.active === 'boolean', 'Проверьте статус доступа');
    const email = uniqueEmail(b.email, state, old, m.id);
    const changePass = b.password !== undefined && b.password !== '';
    ensure(old || changePass, 'Задайте пароль для нового входа');
    if (!old && changePass) {
      const last = state.users
        .filter(
          (x) => x.archived && x.role === 'master' && x.masterId === m.id && x.email === email,
        )
        .sort((x, y) => (y.archivedAt || 0) - (x.archivedAt || 0))[0];
      if (last?.hash)
        ensure(
          !(await matches(b.password, last.hash)),
          'Для нового входа задайте пароль, отличающийся от прежнего',
          400,
        );
    }
    const previous = state.users.find(
      (x) => x.archived && x.role === 'master' && x.masterId === m.id && x.email === email,
    );
    const data = {
      id: old?.id || previous?.id || (await state.nextId('e')),
      archived: false,
      archivedAt: null,
      masterId: m.id,
      role: 'master',
      salon: m.salon,
      name: m.name,
      phone: '',
      email,
      active: b.active ?? old?.active ?? true,
    };
    if (changePass) data.hash = await passwordHash(b.password);
    save(state.users, data);
    // Includes all devices, not just the employee's current browser.
    state.sessions = state.sessions.filter((s) => s.userId !== data.id);
  } else if (action === 'account') {
    role('admin', 'host');
    const old = find(state.users, id);
    if (localHost)
      ensure(
        b.role === 'employee' &&
          b.salon === u.salon &&
          (!id || (old?.role === 'employee' && old.salon === u.salon)),
        'Можно управлять только сотрудниками своего салона',
        403,
      );
    ensure(!old?.archived && !old?.dependent, 'Пользователь недоступен', 404);
    ensure(
      ['employee', 'client', 'host'].includes(b.role) && (!id || (old && old.role === b.role)),
      'Пользователь не найден',
    );
    const data = await account(b, state, old, b.role);
    // Accounts provisioned by an administrator retain their existing login semantics.
    if (!old && b.role === 'client') data.isActivated = true;
    data.active = b.active !== false;
    if (!old || b.password) data.hash = await passwordHash(b.password);
    save(state.users, data);
    state.sessions = state.sessions.filter((s) => s.userId !== data.id);
  } else if (action === 'master' || action === 'service') {
    role('employee', 'host');
    const rows = action === 'master' ? state.masters : state.services;
    const old = find(rows, id);
    ensure(!id || (old?.salon === u.salon && !old.archived), 'Запись не найдена', 404);
    const data = {
      id: id || (action === 'master' ? await state.nextId('m') : uid()),
      salon: u.salon,
      name: text(b.name, 65),
      active: b.active !== false,
    };
    if (action === 'master') {
      data.job = text(b.job, 60);
      const salon = openSalon(state, u.salon);
      data.shifts = submittedShifts(b, old, salon);
      Object.assign(data, legacyHours(data.shifts, salon));
      data.contactPhone = Object.hasOwn(b, 'contactPhone')
        ? validatedPhone(b.contactPhone)
        : old?.contactPhone || '';
      data.employmentStart = Object.hasOwn(b, 'employmentStart')
        ? validatedDate(b.employmentStart)
        : old?.employmentStart || '';
      data.rates = {};
      for (const [key, r] of Object.entries(b.rates || {})) {
        ensure(
          state.services.some((s) => s.id === key && s.salon === u.salon && !s.archived) && r,
          'Услуга недоступна',
        );
        ensure(
          Number.isFinite(r.price) &&
            r.price >= 0 &&
            r.price <= 1000000 &&
            Math.abs(r.price * 100 - Math.round(r.price * 100)) < 1e-6,
          'Проверьте цену услуги',
        );
        data.rates[key] = { price: r.price, min: num(r.min, 5, 720) };
      }
      checkHours(state, data, true);
    } else {
      ensure(
        !state.services.some(
          (x) =>
            x.salon === u.salon &&
            x.id !== data.id &&
            !x.archived &&
            x.name.toLowerCase() === data.name.toLowerCase(),
        ),
        'Такая услуга уже есть в филиале',
        409,
      );
      data.category = text(b.category, 30);
      data.order = old?.order ?? state.services.length;
    }
    save(rows, data);
    if (action === 'master' && !data.active) {
      const linked = state.users.find(
        (x) =>
          x.role === 'master' && !x.archived && x.masterId === data.id && x.salon === data.salon,
      );
      if (linked) state.sessions = state.sessions.filter((s) => s.userId !== linked.id);
    }
  } else if (action === 'complete' || action === 'review') {
    if (action === 'complete') role('employee', 'master', 'host');
    else role('client', 'employee', 'master', 'host');
    const v = find(state.visits, id);
    ensure(
      v &&
        (u.role === 'client'
          ? (v.owner || v.client) === u.id
          : u.role === 'master'
            ? tookPart(v, u)
            : v.salon === u.salon),
      'Запись недоступна',
      403,
    );
    if (u.role === 'master' && b.master !== undefined)
      ensure(b.master === u.masterId, 'Доступны только ваши процедуры', 403);
    ensure(!v.cancelled && ended(v, todayInfo(now)), 'Визит отменён или ещё не закончился', 409);
    if (action === 'complete') {
      ensure(!v.completed, 'Визит уже завершён', 409);
      if (u.role === 'master') {
        const parts = (v.completedMasters ??= []);
        ensure(!parts.includes(u.masterId), 'Ваши процедуры уже завершены', 409);
        parts.push(u.masterId);
        if (v.items.every((item) => parts.includes(item.master))) v.completed = true;
      } else v.completed = true;
      if (v.completed) v.status = 'Завершена';
    } else {
      ensure(v.completed === true, 'Сначала нужно отметить визит как завершённый', 409);
      ensure(
        typeof b.master === 'string' && v.items.some((x) => x.master === b.master),
        'Этот мастер не участвовал в визите',
        400,
      );
      const direction = u.role === 'client' ? 'master' : 'client';
      ensure(
        !v.reviews?.some((r) => r.direction === direction && r.master === b.master),
        'Оценка уже сохранена',
        409,
      );
      const keys = direction === 'master' ? marksMaster : marksBase;
      ensure(
        direction === 'master' || !Object.hasOwn(b, 'quality'),
        'Для клиента оцениваются только пунктуальность и вежливость',
        400,
      );
      const mark = { direction, master: b.master, linked: true };
      if (Object.hasOwn(b, 'comment')) {
        ensure(direction === 'master', 'Текстовый отзыв можно оставить только о мастере');
        mark.comment = reviewComment(b.comment);
      }
      for (const key of keys) mark[key] = num(b[key], 1, 5);
      mark.id = await state.nextId(direction === 'master' ? 'mr' : 'cr');
      (v.reviews ??= []).push(mark);
    }
  } else if (action === 'cancel') {
    role('client', 'employee', 'master', 'host');
    const visit = find(state.visits, id);
    ensure(
      visit &&
        (u.role === 'client'
          ? (visit.owner || visit.client) === u.id
          : u.role === 'master'
            ? tookPart(visit, u)
            : visit.salon === u.salon),
      'Запись недоступна',
      403,
    );
    // Check the start of the entire visit, not the beginning of this master's part.
    ensure(cancellable(visit, todayInfo(now)), 'Эту запись уже нельзя отменить', 409);
    state.cancelActor = u.role;
    visit.cancelled = true;
    visit.status = 'Отменена';
  } else if (['slots', 'book'].includes(action)) {
    if (localHost) ensure(b.slug === u.salon, 'Запись доступна только в вашем салоне', 403);
    const salon = openSalon(state, b.slug);
    ensure(salon, 'Салон недоступен для записи', 404);
    const old = find(state.visits, id);
    if (id)
      ensure(
        old &&
          old.salon === salon.id &&
          cancellable(old, todayInfo(now)) &&
          ((u?.role === 'client' && (old.owner || old.client) === u.id) ||
            (localHost && old.salon === u.salon)),
        'Запись недоступна для переноса',
        403,
      );
    ensure(!old?.group, 'Совместную запись можно перенести только целиком', 409);
    let customer = u?.role === 'client' ? u : null;
    if (localHost) {
      if (old && Object.hasOwn(b, 'client'))
        ensure(b.client === old.client, 'Нельзя изменить клиента при переносе', 403);
      const customerId = old?.client || b.client;
      customer = find(state.users, customerId);
      ensure(
        customer?.role === 'client' &&
          customer.active &&
          !customer.archived &&
          state.visits.some((v) => v.salon === u.salon && v.client === customer.id),
        'Выберите клиента из записей своего салона',
        403,
      );
    } else if (Object.hasOwn(b, 'client'))
      ensure(customer && b.client === customer.id, 'Нельзя выбрать чужого клиента', 403);
    const items = old?.items || lineItems(state, b.slug, b.items);
    const slots = availability(state, salon, items, customer, old?.id);
    if (action === 'slots')
      return { data: { slots, prioritySlots: singleRecommendations(state, salon, items, slots) } };
    role('client', 'host');
    ensure(
      typeof b.day === 'string' && Object.hasOwn(slots, b.day) && slots[b.day].includes(b.start),
      'Это время уже недоступно. Выберите другое.',
      409,
    );
    const visit = {
      id: old?.id || uid(),
      client: customer.id,
      salon: b.slug,
      day: b.day,
      start: b.start,
      end: b.start + sum(items, 'min'),
      total: sum(items, 'price'),
      items: segments(items, b.start),
      status: old?.status || 'Подтверждена',
      cancelled: false,
    };
    save(state.visits, visit);
    const emailQueued = await visitNotice(connection, state, [visit], scope, Boolean(old));
    return { data: { ...out(), confirmed: visit.id, emailQueued } };
  } else ensure(false, 'Неизвестный запрос', 404);
  return { data: out() };
}
const readOnlyActions = new Set([
  'telegramStatus',
  'state',
  'showcase',
  'directory',
  'slots',
  'groupSlots',
  'masterPortfolio',
]);
const notifyAfterCommit = new Set(['register', 'resendActivation', 'book', 'groupBook']);

/** A single business transaction, independent of the HTTP transport. */
export async function dispatchAction(db, body, { cookie, local = false, ownerHeader, clientIp, allowSetup = local }) {
  validateAction(body);
  const tokenValue = cookie?.match(/(?:^|; *)beautyvas_sid=([a-f0-9]{64})(?=;|$)/)?.[1] || '';
  const sessionId = await digest(tokenValue);
  const owner = local ? 'local' : ownerHeader || '';
  const scope = {
    mailEnabled: db.mailer?.enabled === true,
    telegram: db.telegram,
    owner,
    setup: Boolean(owner && allowSetup),
    originKey: clientIp || owner,
  };
  const result = await transact(
    db,
    (state, connection) => run(state, body, sessionId, scope, connection),
    readOnlyActions.has(body.action),
  );
  // A committed booking never depends on SMTP uptime.
  if (!result.error && notifyAfterCommit.has(body.action)) {
    Promise.resolve()
      .then(() => db.mailer?.kick?.())
      .catch(() => {});
  }
  return {
    status: result.status ?? 200,
    data: result.error ? { error: result.error } : result.data,
    cookie: result.cookie,
  };
}

/** Fetch-compatible entry point for existing tools/tests; production uses the Express router. */
export async function api(req, db, local = false) {
  const url = new URL(req.url);
  const get = (name) => req.headers.get(name);
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
  };
  try {
    checkEnvelope(
      req.method,
      get('origin'),
      url.origin,
      get('content-type'),
      get('content-length'),
    );
    ensure(get('sec-fetch-site') !== 'cross-site', 'Нет доступа', 403);
    const parts = [];
    let length=0;
    for await (const chunk of req.body || []) {
      length += chunk.byteLength;
      ensure(length <= portfolioBodyLimit, 'Запрос слишком большой', 413);
      parts.push(chunk);
    }
    let raw;
    try {
      raw = new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));
    } catch {throw new SyntaxError();}
    const body = JSON.parse(raw);
    checkActionBody(body, raw.length);
    const result = await dispatchAction(db, body, {
      local,
      cookie: get('cookie'),
      ownerHeader: get('oai-authenticated-user-id'),
      clientIp: local ? undefined : get('cf-connecting-ip'),
    });
    if (result.cookie !== undefined)
      headers['Set-Cookie'] = sessionCookie(result.cookie, url.protocol === 'https:');
    return new Response(JSON.stringify(result.data), { status: result.status, headers });
  } catch (err) {
    const { status, data } = publicError(err);
    return new Response(JSON.stringify(data), { status, headers });
  }
}

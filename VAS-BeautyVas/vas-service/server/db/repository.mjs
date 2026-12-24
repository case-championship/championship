import { shiftsOf, legacyHours, ensure } from '../booking/schedule.mjs';
import { clock } from '../../public/time.mjs';

// The UI books at a branch. PostgreSQL bigint keys stay strings, including above 2^53.
const minutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const instant = (n) => (n == null ? null : new Date(n).toISOString());
const fullName = (r) => [r.first_name, r.last_name].filter(Boolean).join(' ');
const splitName = (name) => {
  const [first, ...last] = name.trim().split(/\s+/);
  return [first, last.join(' ')];
};
const archive = (r) =>
  r.archived_at ? { archived: true, archivedAt: r.archived_at.valueOf() } : {};
const key = (a, b) => a + ':' + b;
const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
const num = (id) => id.slice(2);
const roleOf = (r) =>
  r.role_id === '1'
    ? 'admin'
    : r.role_id !== '2'
      ? 'unknown'
      : r.master_id
        ? 'master'
        : r.is_host
          ? 'host'
          : 'employee';
function category(name) {
  if (/ногт|маникюр|педикюр/i.test(name)) return 'Ногти';
  if (/бров|ресниц/i.test(name)) return 'Брови и ресницы';
  if (/макияж/i.test(name)) return 'Макияж';
  if (/лица|массаж|спа/i.test(name)) return 'Спа и массаж';
  return 'Волосы';
}
const snapshot = `
 SELECT b.*,s.name,s.logo_url,s.status_id AS salon_status,l.slug,d.banner_url FROM public.branches b
 JOIN public.salons s ON s.id=b.salon_id LEFT JOIN vas_app.branch_links l ON l.branch_id=b.id
 LEFT JOIN vas_app.branch_display d ON d.branch_id=b.id ORDER BY b.id;
 SELECT m.*,s.name AS job,m.start_work_date::text AS since,o.active,o.archived_at FROM public.masters m
 JOIN public.specializations s ON s.id=m.specialization_id LEFT JOIN vas_app.master_options o ON o.master_id=m.id ORDER BY m.id;
 SELECT * FROM public.master_schedules;
 SELECT ms.*,m.branch_id,i.master_id IS NOT NULL AS hidden FROM public.master_services ms JOIN public.masters m ON m.id=ms.master_id
 LEFT JOIN vas_app.inactive_rates i USING(master_id,service_id) ORDER BY ms.service_id;
 SELECT * FROM public.services ORDER BY id;
 SELECT * FROM vas_app.branch_services;
 SELECT c.*,o.active,o.archived_at,f.owner_id AS dep_owner,f.slot AS dep_slot,f.kind AS dep_kind
 FROM public.clients c LEFT JOIN vas_app.client_options o ON c.id=o.client_id LEFT JOIN vas_app.family_dependents f ON c.id=f.client_id ORDER BY c.id;
 SELECT e.*,o.active,o.archived_at,o.is_host,o.master_id FROM public.employees e LEFT JOIN vas_app.employee_options o ON e.id=o.employee_id ORDER BY e.id;
 SELECT a.*,st.name AS status_name,to_char(a.starts_at AT TIME ZONE 'Europe/Moscow','YYYY-MM-DD') AS day,
 to_char(a.starts_at AT TIME ZONE 'Europe/Moscow','HH24:MI') AS start,
 extract(epoch FROM a.ends_at-a.starts_at)/60 AS duration,
 i.visit_key,i.booked_price,i.service_title,i.master_name,i.master_finished,
 gm.group_id,gm.member_index,gm.kind AS member_kind,gm.label AS member_label,g.mode AS group_mode,g.together,g.member_count,g.owner_id AS group_owner,
 rel.released_at,rel.cancelled_by_role
 FROM public.appointments a JOIN public.appointment_statuses st ON st.id=a.status_id LEFT JOIN vas_app.appointment_info i ON i.appointment_id=a.id
 LEFT JOIN vas_app.group_members gm ON gm.appointment_id=a.id AND gm.client_id=a.client_id LEFT JOIN vas_app.booking_groups g ON g.id=gm.group_id
 LEFT JOIN vas_app.cancellation_releases rel ON rel.appointment_id=a.id ORDER BY a.starts_at,a.id;
 SELECT r.*,l.appointment_id FROM public.master_ratings r LEFT JOIN vas_app.review_links l ON l.master_rating_id=r.id ORDER BY r.id;
 SELECT r.*,l.appointment_id,COALESCE(l.client_politeness,d.politeness) AS client_politeness
 FROM public.client_punctuality_ratings r LEFT JOIN vas_app.review_links l ON l.client_rating_id=r.id
 LEFT JOIN vas_app.client_rating_details d ON d.client_rating_id=r.id ORDER BY r.id;
 SELECT * FROM vas_app.sessions; SELECT * FROM vas_app.login_limits;
 SELECT master_id, work_day::text AS day, start_min, end_min FROM vas_app.master_overtime
 WHERE work_day BETWEEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Moscow')::date
 AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Moscow')::date + 34 ORDER BY master_id, work_day`;
export async function readState(c) {
  const [
    branches,
    people,
    shifts,
    rates,
    services,
    options,
    clients,
    employees,
    appointments,
    ratings,
    feedback,
    sessions,
    limits,
    extraHours,
  ] = (await c.query(snapshot)).map((t) => t.rows);
  const branchesById = byId(branches),
    servicesById = byId(services);
  const branchId = (id) => branchesById.get(id)?.slug || 'branch-' + id;
  // Keep the legacy booking window internal. Missing database hours are not published as facts.
  const salons = branches.map((b) => ({
    id: branchId(b.id),
    name: b.name,
    address: b.address,
    phone: b.phone,
    logoUrl: b.logo_url,
    bannerUrl: b.banner_url,
    publishedOpen: b.opening_time == null ? null : minutes(b.opening_time),
    publishedClose: b.closing_time == null ? null : minutes(b.closing_time),
    open: minutes(b.opening_time || '09:00'),
    close: minutes(b.closing_time || '18:00'),
    ...(b.status_id === '1' && b.salon_status === '1' ? {} : { archived: true }),
  }));
  const salonsById = byId(salons);
  const masters = people.map((m) => ({
    id: 'm-' + m.id,
    salon: branchId(m.branch_id),
    name: fullName(m),
    job: m.job,
    employmentStart: m.since || '',
    contactPhone: m.phone || '',
    active: m.active !== false,
    shifts: [],
    rates: {},
    ...archive(m),
  }));
  const masterById = byId(masters);
  for (const s of shifts) {
    const m = masterById.get('m-' + s.master_id),
      salon = salonsById.get(m.salon);
    m.shifts.push({
      weekday: s.weekday % 7,
      work: s.works,
      start: s.start_time ? minutes(s.start_time) : salon.open,
      end: s.end_time ? minutes(s.end_time) : salon.close,
    });
  }
  for (const m of masters) {
    const { open: start, close: end } = salonsById.get(m.salon);
    m.shifts = shiftsOf({ ...m, start, end });
    Object.assign(m, legacyHours(m.shifts, { open: start, close: end }));
  }
  const scoped = new Map(),
    serviceIds = new Map(),
    rateByPair = new Map();
  function attach(o) {
    const pair = key(o.branch_id, o.service_id);
    if (scoped.has(pair)) return scoped.get(pair);
    const id = o.public_key || 's-' + o.branch_id + '-' + o.service_id;
    const name = o.title_override || servicesById.get(o.service_id).name;
    const item = {
      id,
      salon: branchId(o.branch_id),
      name,
      category: o.category || category(name),
      order: o.display_order ?? Number(o.service_id),
      active: o.active !== false,
      ...archive(o),
    };
    scoped.set(pair, item);
    serviceIds.set(id, o.service_id);
    return item;
  }
  for (const o of options) attach(o);
  for (const r of rates) {
    const svc = attach(r);
    rateByPair.set(key(r.master_id, r.service_id), r);
    if (!r.hidden)
      masterById.get('m-' + r.master_id).rates[svc.id] = {
        price: Number(r.price),
        min: r.duration_minutes,
      };
  }
  const users = [
    ...clients.map((r) => ({ ...r, kind: 'client' })),
    ...employees.map((r) => ({ ...r, kind: roleOf(r) })),
  ].map((r) => ({
    id: (r.kind === 'client' ? 'c-' : 'e-') + r.id,
    role: r.kind,
    salon: r.branch_id ? branchId(r.branch_id) : null,
    name: fullName(r),
    email: (r.email || '').trim().toLowerCase(),
    phone: r.phone || '',
    hash: r.password_hash,
    ...(r.kind === 'client' ? { isActivated: r.is_activated !== false } : {}),
    active: r.active !== false && r.kind !== 'unknown' && !r.dep_owner,
    ...(r.dep_owner
      ? { dependent: true, ownerId: 'c-' + r.dep_owner, depSlot: r.dep_slot, depKind: r.dep_kind }
      : {}),
    ...(r.master_id ? { masterId: 'm-' + r.master_id } : {}),
    ...archive(r),
  }));
  const visits = new Map(),
    parts = new Map(),
    byAppointment = new Map(),
    completed = new Map();
  for (const a of appointments) {
    const id = a.visit_key || 'a-' + a.id,
      client = 'c-' + a.client_id,
      master = 'm-' + a.master_id;
    const m = masterById.get(master),
      r = rateByPair.get(key(a.master_id, a.service_id));
    const svc = scoped.get(key(r.branch_id, a.service_id));
    const from = minutes(a.start),
      min = Math.ceil(Number(a.duration)),
      to = from + min;
    const price = Number(a.booked_price ?? r.price);
    if (!visits.has(id)) {
      visits.set(id, {
        id,
        client,
        salon: m.salon,
        day: a.day,
        status: a.status_name,
        start: from,
        end: to,
        total: 0,
        cancelled: true,
        completed: true,
        items: [],
        completedMasters: [],
        reviews: [],
      });
      parts.set(id, []);
    }
    const v = visits.get(id);
    if (a.group_id) {
      v.owner = 'c-' + a.group_owner;
      v.group = {
        id: a.group_id,
        mode: a.group_mode,
        together: a.together,
        count: a.member_count,
        index: a.member_index,
        role: a.member_kind,
        label: a.member_label,
      };
    }
    if (a.status_id === '4' && a.released_at) {
      v.cancelledAt = a.released_at.valueOf();
      v.cancelledByRole = a.cancelled_by_role;
    }
    if (v.client !== client || v.salon !== m.salon || v.day !== a.day)
      throw Error('Проверьте состав визита ' + id);
    v.items.push({
      service: svc.id,
      master,
      name: a.service_title || svc.name,
      who: a.master_name || m.name,
      price,
      min,
      from,
      to,
    });
    v.end = to;
    v.total = Math.round((v.total + price) * 100) / 100;
    v.cancelled &&= ['4', '5'].includes(a.status_id);
    v.completed &&= a.status_id === '3';
    if (a.master_finished && !v.completedMasters.includes(master)) v.completedMasters.push(master);
    parts.get(id).push(a);
    byAppointment.set(a.id, v);
    if (a.status_id === '3') {
      const k = key(master, client);
      if (!completed.has(k)) completed.set(k, new Set());
      completed.get(k).add(v);
    }
  }
  // The source has no visit FK on ratings. Only match an unambiguous completed visit.
  const independent = [];
  for (const [direction, rows] of [
    ['master', ratings],
    ['client', feedback],
  ]) {
    // Never assign several separate legacy reviews to the same appointment by inference.
    const pairCounts = new Map();
    for (const r of rows) {
      const k = key(r.master_id, r.client_id);
      pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
    }
    for (const r of rows) {
      const master = 'm-' + r.master_id,
        client = 'c-' + r.client_id;
      const mark = {
        id: (direction === 'master' ? 'mr-' : 'cr-') + r.id,
        direction,
        master,
        ...(direction === 'master'
          ? {
              punctuality: r.punctuality_rating,
              politeness: r.politeness_rating,
              quality: r.work_quality_rating,
            }
          : { punctuality: r.rating, politeness: r.client_politeness }),
      };
      const possible = completed.get(key(master, client)),
        linked = byAppointment.get(r.appointment_id);
      const explicit = linked?.client === client && linked.items.some((i) => i.master === master);
      mark.linked = Boolean(explicit);
      const v = explicit
        ? linked
        : !r.appointment_id &&
            pairCounts.get(key(r.master_id, r.client_id)) === 1 &&
            possible?.size === 1
          ? [...possible][0]
          : null;
      if (v) v.reviews.push(mark);
      else independent.push({ client, salon: masterById.get(master).salon, mark });
    }
  }
  const overtime = {};
  for (const row of extraHours) {
    const dates = (overtime['m-' + row.master_id] ??= {});
    dates[row.day] = { day: row.day, start: row.start_min, end: row.end_min };
  }
  const state = {
    overtime,
    salons,
    services: [...scoped.values()],
    masters,
    users,
    visits: [...visits.values()],
    independent,
    sessions: sessions.map((s) => ({
      id: s.token_hash,
      userId: s.client_id ? 'c-' + s.client_id : 'e-' + s.employee_id,
      owner: s.scope,
      expires: s.expires_at.valueOf(),
    })),
    limits: limits.map((r) => ({
      id: r.key_hash,
      count: r.failures,
      expires: r.expires_at.valueOf(),
    })),
  };
  // Internal IDs and original rows never go into the response.
  state.meta = {
    branches: new Map(branches.map((b) => [branchId(b.id), b])),
    serviceIds,
    servicesById,
    options,
    parts,
  };
  return state;
}

const changed = function* (oldRows, rows) {
  const old = byId(oldRows);
  for (const row of rows) {
    const prior = old.get(row.id);
    if (!prior || JSON.stringify(row) !== JSON.stringify(prior)) yield [row, prior];
  }
};
async function saveCatalog(c, before, state) {
  const sql = (q, ...params) => c.query(q, params);
  const { branches, serviceIds, servicesById } = state.meta;
  const nullableClock = (m) => (m == null ? null : clock(m));
  for (const [b, old] of changed(before.salons, state.salons)) {
    let row = branches.get(b.id);
    if (!old) {
      const brand = (
        await sql(
          'INSERT INTO public.salons(name,status_id,logo_url) VALUES($1,1,$2) RETURNING id',
          b.name,
          b.logoUrl,
        )
      ).rows[0];
      row = (
        await sql(
          'INSERT INTO public.branches(address,phone,opening_time,closing_time,salon_id,status_id) VALUES($1,$2,$3,$4,$5,1) RETURNING *',
          b.address,
          b.phone,
          nullableClock(b.publishedOpen),
          nullableClock(b.publishedClose),
          brand.id,
        )
      ).rows[0];
      await sql('INSERT INTO vas_app.branch_links(branch_id,slug) VALUES($1,$2)', row.id, b.id);
      branches.set(b.id, row);
    } else {
      if (b.name !== old.name)
        await sql('UPDATE public.salons SET name=$2 WHERE id=$1', row.salon_id, b.name);
      if (b.logoUrl !== old.logoUrl)
        await sql('UPDATE public.salons SET logo_url=$2 WHERE id=$1', row.salon_id, b.logoUrl);
      // Do not rewrite other fields (in particular nullable hours or SQL time seconds).
      const changes = [];
      for (const [field, column, encode] of [
        ['address', 'address', (v) => v],
        ['phone', 'phone', (v) => v],
        ['publishedOpen', 'opening_time', nullableClock],
        ['publishedClose', 'closing_time', nullableClock],
        ['archived', 'status_id', (v) => (v ? 2 : 1)],
      ])
        if (b[field] !== old[field]) changes.push([column, encode(b[field])]);
      if (changes.length)
        await sql(
          'UPDATE public.branches SET ' +
            changes.map(([col], i) => col + '=$' + (i + 2)).join(',') +
            ' WHERE id=$1',
          row.id,
          ...changes.map(([, v]) => v),
        );
    }
    if ((old || Object.hasOwn(b, 'bannerUrl')) && (!old || b.bannerUrl !== old.bannerUrl)) {
      await sql(
        'INSERT INTO vas_app.branch_display(branch_id,banner_url) VALUES($1,$2) ON CONFLICT(branch_id) DO UPDATE SET banner_url=EXCLUDED.banner_url',
        row.id,
        b.bannerUrl,
      );
    } else if (!old) {
      // The trigger inserts the current SQL default, including defaults customized by the DB owner.
      b.bannerUrl = (
        await sql('SELECT banner_url FROM vas_app.branch_display WHERE branch_id=$1', row.id)
      ).rows[0].banner_url;
    }
  }
  for (const [s, old] of changed(before.services, state.services)) {
    const bid = branches.get(s.salon).id;
    let sid = serviceIds.get(s.id),
      alias = null;
    if (!old) {
      const found = (await sql('SELECT id FROM public.services WHERE name=$1', s.name)).rows[0];
      if (found)
        ensure(
          !before.services.some((x) => x.salon === s.salon && serviceIds.get(x.id) === found.id),
          'Услуга с таким названием уже есть в этом филиале',
          409,
        );
      sid =
        found?.id ||
        (await sql('INSERT INTO public.services(name) VALUES($1) RETURNING id', s.name)).rows[0].id;
      serviceIds.set(s.id, sid);
    } else if (servicesById.get(sid).name !== s.name) {
      // A shared service must not be renamed for another branch.
      const shared = [...serviceIds.values()].filter((x) => x === sid).length > 1;
      if (shared) alias = s.name;
      else await sql('UPDATE public.services SET name=$2 WHERE id=$1', sid, s.name);
    }
    await sql(
      `INSERT INTO vas_app.branch_services(branch_id,service_id,public_key,category,title_override,display_order,active,archived_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(branch_id,service_id) DO UPDATE SET category=$4,title_override=$5,display_order=$6,active=$7,archived_at=$8`,
      bid,
      sid,
      s.id,
      s.category,
      alias,
      s.order,
      s.active,
      instant(s.archivedAt),
    );
  }
  for (const [m, old] of changed(before.masters, state.masters)) {
    const id = num(m.id),
      [first, last] = splitName(m.name);
    if (!old || ['name', 'employmentStart', 'job', 'contactPhone'].some((k) => m[k] !== old[k])) {
      const job =
        (await sql('SELECT id FROM public.specializations WHERE name=$1', m.job)).rows[0] ||
        (await sql('INSERT INTO public.specializations(name) VALUES($1) RETURNING id', m.job))
          .rows[0];
      const params = [
        id,
        first,
        last,
        m.employmentStart || null,
        m.contactPhone || null,
        job.id,
        branches.get(m.salon).id,
      ];
      await sql(
        old
          ? 'UPDATE public.masters SET first_name=$2,last_name=$3,start_work_date=$4,phone=$5,specialization_id=$6,branch_id=$7 WHERE id=$1'
          : 'INSERT INTO public.masters(id,first_name,last_name,start_work_date,phone,specialization_id,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
        ...params,
      );
    }
    await sql(
      'INSERT INTO vas_app.master_options(master_id,active,archived_at) VALUES($1,$2,$3) ON CONFLICT(master_id) DO UPDATE SET active=$2,archived_at=$3',
      id,
      m.active,
      instant(m.archivedAt),
    );
    const previous = old ? shiftsOf(old) : [];
    for (const shift of shiftsOf(m)) {
      if (JSON.stringify(shift) === JSON.stringify(previous[shift.weekday])) continue;
      await sql(
        `INSERT INTO public.master_schedules(master_id,weekday,works,start_time,end_time) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(master_id,weekday) DO UPDATE SET works=$3,start_time=$4,end_time=$5`,
        id,
        shift.weekday || 7,
        shift.work,
        clock(shift.start),
        clock(shift.end),
      );
    }
    for (const [k, r] of Object.entries(m.rates)) {
      if (old?.rates[k]?.price === r.price && old.rates[k].min === r.min) continue;
      await sql(
        `INSERT INTO public.master_services(master_id,service_id,price,duration_minutes) VALUES($1,$2,$3,$4)
       ON CONFLICT(master_id,service_id) DO UPDATE SET price=$3,duration_minutes=$4`,
        id,
        serviceIds.get(k),
        r.price,
        r.min,
      );
      await sql(
        'DELETE FROM vas_app.inactive_rates WHERE master_id=$1 AND service_id=$2',
        id,
        serviceIds.get(k),
      );
    }
    for (const k of Object.keys(old?.rates || {})) {
      if (!m.rates[k])
        await sql(
          'INSERT INTO vas_app.inactive_rates(master_id,service_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          id,
          serviceIds.get(k),
        );
    }
  }
}
async function saveAccounts(c, before, state) {
  for (const [u, old] of changed(before.users, state.users)) {
    const client = u.role === 'client',
      id = num(u.id),
      [first, last] = splitName(u.name);
    const params = [id, first, last, u.phone || (client ? '' : null), u.email || null, u.hash];
    if (!old || ['name', 'email', 'phone', 'hash', 'salon'].some((k) => u[k] !== old[k])) {
      if (client) {
        await c.query(
          old
            ? 'UPDATE public.clients SET first_name=$2,last_name=$3,phone=$4,email=$5,password_hash=$6 WHERE id=$1'
            : 'INSERT INTO public.clients(id,first_name,last_name,phone,email,password_hash) VALUES($1,$2,$3,$4,$5,$6)',
          params,
        );
        if (!old && u.isActivated === true)
          await c.query('UPDATE public.clients SET is_activated=true WHERE id=$1', [id]);
      } else {
        params.push(
          u.role === 'admin' ? 1 : 2,
          u.salon ? state.meta.branches.get(u.salon).id : null,
        );
        await c.query(
          old
            ? 'UPDATE public.employees SET first_name=$2,last_name=$3,phone=$4,email=$5,password_hash=$6,role_id=$7,branch_id=$8 WHERE id=$1'
            : 'INSERT INTO public.employees(id,first_name,last_name,phone,email,password_hash,role_id,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          params,
        );
      }
    }
    if (u.dependent && !old)
      await c.query(
        'INSERT INTO vas_app.family_dependents(client_id,owner_id,slot,kind) VALUES($1,$2,$3,$4)',
        [id, num(u.ownerId), u.depSlot, u.depKind],
      );
    if (client)
      await c.query(
        'INSERT INTO vas_app.client_options(client_id,active,archived_at) VALUES($1,$2,$3) ON CONFLICT(client_id) DO UPDATE SET active=$2,archived_at=$3',
        [id, u.active, instant(u.archivedAt)],
      );
    else
      await c.query(
        `INSERT INTO vas_app.employee_options(employee_id,active,archived_at,is_host,master_id) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(employee_id) DO UPDATE SET active=$2,archived_at=$3,is_host=$4,master_id=$5`,
        [
          id,
          u.active,
          instant(u.archivedAt),
          u.role === 'host',
          u.masterId ? num(u.masterId) : null,
        ],
      );
  }
  if (state.newActivation) {
    const a = state.newActivation;
    await c.query(
      `UPDATE public.clients SET activation_token_hash=$2,activation_expires_at=$3,
         activation_challenge_id=$4,activation_email=$5,activation_branch_slug=$6,
         activation_last_sent_at=$7,activation_window_start=$7,activation_send_count=1
       WHERE id=$1 AND NOT is_activated`,
      [num(a.client), a.hash, a.expiresAt, a.challengeId, a.email, a.branch, a.sentAt],
    );
  }
  if (state.acceptedConsent) {
    const { client, version, at } = state.acceptedConsent;
    await c.query(
      'INSERT INTO vas_app.client_consents(client_id,consent_version,consented_at) VALUES($1,$2,COALESCE($3,clock_timestamp()))',
      [num(client), version, at || null],
    );
  }
  if (state.verifiedEmail) {
    const { client, email } = state.verifiedEmail;
    await c.query('INSERT INTO vas_app.verified_emails(client_id,email) VALUES($1,$2)', [
      num(client),
      email,
    ]);
  }
}
async function saveVisits(c, before, state) {
  const sql = (q, ...params) => c.query(q, params);
  for (const [v, old] of changed(before.visits, state.visits)) {
    const original = state.meta.parts.get(v.id) || [];
    const moved = old && (old.day !== v.day || old.start !== v.start);
    const indices = v.items.map((_, i) => i);
    // Move the far end first so adjacent intervals never collide mid-transaction.
    if (moved && (v.day > old.day || (v.day === old.day && v.start > old.start))) indices.reverse();
    for (const i of indices) {
      const item = v.items[i],
        prior = original[i];
      const time = (t) => v.day + ' ' + clock(t) + ':00+03';
      const finished = v.completedMasters?.includes(item.master) || false;
      const status = v.cancelled ? 4 : v.completed ? 3 : prior?.status_id || 2;
      let aid = prior?.id;
      if (!old) {
        aid = (
          await sql(
            `INSERT INTO public.appointments(client_id,master_id,service_id,starts_at,ends_at,status_id)
         VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
            num(v.client),
            num(item.master),
            state.meta.serviceIds.get(item.service),
            time(item.from),
            time(item.to),
            status,
          )
        ).rows[0].id;
      } else if (moved)
        await sql(
          'UPDATE public.appointments SET starts_at=$2,ends_at=$3 WHERE id=$1',
          aid,
          time(item.from),
          time(item.to),
        );
      else if (v.cancelled !== old.cancelled || !!v.completed !== !!old.completed)
        await sql('UPDATE public.appointments SET status_id=$2 WHERE id=$1', aid, status);
      if (!old && v.group) {
        await sql(
          'INSERT INTO vas_app.group_members(group_id,member_index,client_id,appointment_id,visit_key,kind,label) VALUES($1,$2,$3,$4,$5,$6,$7)',
          v.group.id,
          v.group.index,
          num(v.client),
          aid,
          v.id,
          v.group.role,
          v.group.label,
        );
      }
      if (
        old &&
        !old.cancelled &&
        v.cancelled &&
        state.cancelActor &&
        ['1', '2'].includes(prior?.status_id)
      )
        await sql(
          'INSERT INTO vas_app.cancellation_releases(appointment_id,cancelled_by_role) VALUES($1,$2) ON CONFLICT(appointment_id) DO UPDATE SET released_at=clock_timestamp(),cancelled_by_role=EXCLUDED.cancelled_by_role',
          aid,
          state.cancelActor,
        );
      if (!prior?.visit_key || finished !== prior.master_finished)
        await sql(
          `INSERT INTO vas_app.appointment_info(appointment_id,visit_key,position,booked_price,service_title,master_name,master_finished)
       VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(appointment_id) DO UPDATE SET master_finished=$7`,
          aid,
          v.id,
          i + 1,
          item.price,
          item.name,
          item.who,
          finished,
        );
    }
    for (const r of (v.reviews || []).slice(old?.reviews?.length || 0)) {
      const aid = original[v.items.findIndex((i) => i.master === r.master)].id;
      if (r.direction === 'master') {
        const row = await sql(
          'INSERT INTO public.master_ratings(id,master_id,client_id,punctuality_rating,politeness_rating,work_quality_rating) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
          r.id.slice(3),
          num(r.master),
          num(v.client),
          r.punctuality,
          r.politeness,
          r.quality,
        );
        if (r.comment)
          await sql(
            'INSERT INTO vas_app.master_review_comments(rating_id,comment) VALUES($1,$2)',
            row.rows[0].id,
            r.comment,
          );
        await sql(
          'INSERT INTO vas_app.review_links(appointment_id,master_rating_id) VALUES($1,$2) ON CONFLICT(appointment_id) DO UPDATE SET master_rating_id=$2',
          aid,
          row.rows[0].id,
        );
      } else {
        const row = await sql(
          'INSERT INTO public.client_punctuality_ratings(id,master_id,client_id,rating) VALUES($1,$2,$3,$4) RETURNING id',
          r.id.slice(3),
          num(r.master),
          num(v.client),
          r.punctuality,
        );
        await sql(
          'INSERT INTO vas_app.review_links(appointment_id,client_rating_id,client_politeness) VALUES($1,$2,$3) ON CONFLICT(appointment_id) DO UPDATE SET client_rating_id=$2,client_politeness=$3',
          aid,
          row.rows[0].id,
          r.politeness,
        );
      }
    }
  }
}
async function saveRatingChange(c, state) {
  const { id, direction, actor, salon, operation, previous, next } = state.ratingChange;
  const rid = id.slice(3),
    branchId = state.meta.branches.get(salon).id;
  let saved;
  if (direction === 'master') {
    saved = next
      ? await c.query(
          'UPDATE public.master_ratings SET punctuality_rating=$2,politeness_rating=$3,work_quality_rating=$4 WHERE id=$1',
          [rid, next.punctuality, next.politeness, next.quality],
        )
      : await c.query('DELETE FROM public.master_ratings WHERE id=$1', [rid]);
  } else if (next) {
    saved = await c.query('UPDATE public.client_punctuality_ratings SET rating=$2 WHERE id=$1', [
      rid,
      next.punctuality,
    ]);
    if (saved.rowCount) {
      const linked = await c.query(
        'UPDATE vas_app.review_links SET client_politeness=$2 WHERE client_rating_id=$1',
        [rid, next.politeness],
      );
      if (!linked.rowCount && next.politeness !== null)
        await c.query(
          `INSERT INTO vas_app.client_rating_details(client_rating_id,politeness) VALUES($1,$2)
         ON CONFLICT(client_rating_id) DO UPDATE SET politeness=EXCLUDED.politeness`,
          [rid, next.politeness],
        );
    }
  } else {
    await c.query(
      'UPDATE vas_app.review_links SET client_politeness=NULL WHERE client_rating_id=$1',
      [rid],
    );
    saved = await c.query('DELETE FROM public.client_punctuality_ratings WHERE id=$1', [rid]);
  }
  ensure(saved.rowCount === 1, 'Оценка больше недоступна', 404);
  await c.query(
    `INSERT INTO vas_app.rating_moderation_audit(actor_id,branch_id,direction,rating_id,operation,before_marks,after_marks)
   VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [num(actor), branchId, direction, rid, operation, previous, next],
  );
}
async function saveGroupMove(c, state) {
  // Non-deferrable EXCLUDE constraints remain enabled. Temporarily release only this group's own
  // rows inside this transaction, then revalidate every final appointment. No reader can observe
  // the intermediate status. A conflict at any point rolls back the entire family move.
  const visits = state.visits.filter((v) => v.group?.id === state.rescheduledGroup);
  const rows = visits.map((v) => state.meta.parts.get(v.id)[0]);
  const freed = await c.query(
    'UPDATE public.appointments SET status_id=4 WHERE id=ANY($1::bigint[]) AND status_id IN (1,2)',
    [rows.map((r) => r.id)],
  );
  ensure(freed.rowCount === visits.length, 'Статус группы изменился. Обновите записи.', 409);
  for (const [i, v] of visits.entries()) {
    const item = v.items[0],
      row = rows[i],
      time = (m) => v.day + ' ' + clock(m) + ':00+03';
    await c.query(
      'UPDATE public.appointments SET starts_at=$2,ends_at=$3,master_id=$4,service_id=$5,status_id=$6 WHERE id=$1',
      [
        row.id,
        time(item.from),
        time(item.to),
        num(item.master),
        state.meta.serviceIds.get(item.service),
        row.status_id,
      ],
    );
    await c.query(
      'UPDATE vas_app.appointment_info SET booked_price=$2,service_title=$3,master_name=$4 WHERE appointment_id=$1',
      [row.id, item.price, item.name, item.who],
    );
  }
}
async function saveChanges(c, before, state) {
  await saveCatalog(c, before, state);
  await saveAccounts(c, before, state);
  // Moderation can only change an existing review, never a visit or its participants.
  if (state.newGroup) {
    const g = state.newGroup;
    await c.query(
      'INSERT INTO vas_app.booking_groups(id,owner_id,branch_id,mode,together,member_count) VALUES($1,$2,$3,$4,$5,$6)',
      [g.id, num(g.owner), state.meta.branches.get(g.salon).id, g.mode, g.together, g.count],
    );
  }
  if (state.ratingChange) await saveRatingChange(c, state);
  else if (state.rescheduledGroup) await saveGroupMove(c, state);
  else await saveVisits(c, before, state);
  for (const s of before.sessions)
    if (!state.sessions.some((x) => x.id === s.id))
      await c.query('DELETE FROM vas_app.sessions WHERE token_hash=$1', [s.id]);
  for (const [s] of changed(before.sessions, state.sessions)) {
    const client = s.userId.startsWith('c-');
    await c.query(
      'INSERT INTO vas_app.sessions(token_hash,client_id,employee_id,scope,expires_at) VALUES($1,$2,$3,$4,$5)',
      [
        s.id,
        client ? num(s.userId) : null,
        client ? null : num(s.userId),
        s.owner,
        instant(s.expires),
      ],
    );
  }
  for (const r of before.limits)
    if (!state.limits.some((x) => x.id === r.id))
      await c.query('DELETE FROM vas_app.login_limits WHERE key_hash=$1', [r.id]);
  for (const [r] of changed(before.limits, state.limits))
    await c.query(
      'INSERT INTO vas_app.login_limits(key_hash,failures,expires_at) VALUES($1,$2,$3) ON CONFLICT(key_hash) DO UPDATE SET failures=$2,expires_at=$3',
      [r.id, r.count, instant(r.expires)],
    );
}
export async function transact(db, operation, readOnly = false) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const c = await db.connect();
    try {
      await c.query(
        readOnly
          ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'
          : 'BEGIN ISOLATION LEVEL SERIALIZABLE',
      );
      const state = await readState(c);
      const before = readOnly ? null : structuredClone(state);
      state.nextId = async (kind) => {
        const table = {
          c: 'clients',
          e: 'employees',
          m: 'masters',
          mr: 'master_ratings',
          cr: 'client_punctuality_ratings',
        }[kind];
        const row = await c.query("SELECT nextval(pg_get_serial_sequence($1,'id')) AS id", [
          'public.' + table,
        ]);
        return kind + '-' + row.rows[0].id;
      };
      const result = await operation(state, c);
      if (!readOnly) await saveChanges(c, before, state);
      // A catalog mutation can project its response after PostgreSQL computed defaults.
      const response = typeof result === 'function' ? result() : result;
      await c.query('COMMIT');
      return response;
    } catch (error) {
      await c.query('ROLLBACK').catch(() => {});
      if (['40001', '40P01', '23P01', '23505'].includes(error.code)) {
        if (attempt < 4) continue;
        throw Object.assign(Error('Данные изменились. Обновите страницу и повторите выбор.'), {
          status: 409,
        });
      }
      throw error;
    } finally {
      c.release();
    }
  }
}

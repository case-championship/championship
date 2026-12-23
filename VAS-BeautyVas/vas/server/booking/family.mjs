import { ensure, upcoming } from './schedule.mjs';
import { groupAvailability, groupPlan, isChildService } from './group-schedule.mjs';
import { todayInfo } from '../../public/time.mjs';

const canCancel = (v, now) => !v.completed && !v.completedMasters?.length && upcoming(v, now);
const kindAt = (mode, i) =>
  mode === 'child' ? (i === 0 ? 'parent' : 'child') : i === 0 ? 'owner' : 'guest';
const labelAt = (kind, i) =>
  ({
    parent: 'Родитель',
    child: i === 1 ? 'Ребёнок' : 'Ребёнок ' + i,
    owner: 'Организатор',
    guest: 'Участник ' + (i + 1),
  })[kind];
const groupRole = (u, v) =>
  u &&
  (u.role === 'client'
    ? u.id === v.owner
    : u.role === 'admin' || (['employee', 'host'].includes(u.role) && u.salon === v.salon));
function getGroup(state, id, u) {
  ensure(u, 'Войдите в аккаунт', 401);
  const rows = state.visits
    .filter((v) => v.group?.id === id)
    .sort((a, b) => a.group.index - b.group.index);
  ensure(rows.length && groupRole(u, rows[0]), 'Группа недоступна', 403);
  ensure(
    rows.every(
      (v, i) =>
        v.group.index === i &&
        v.owner === rows[0].owner &&
        v.salon === rows[0].salon &&
        v.items.length === 1,
    ) && rows.length === rows[0].group.count,
    'Неполный состав группы. Обратитесь в салон.',
    409,
  );
  return rows;
}
function validateSelection(value, plan) {
  ensure(
    Array.isArray(value) && value.length === plan.members.length,
    'Выберите предложенное время для всех участников',
    400,
  );
  const keys = ['service', 'master', 'price', 'min', 'from', 'to'];
  ensure(
    value.every((m, i) => m && keys.every((k) => m[k] === plan.members[i][k])),
    'Условия записи изменились. Подберите время повторно.',
    409,
  );
}
export async function familyAction(state, b, u, now = Date.now()) {
  const today = todayInfo(now),
    { action, mode, together } = b;
  const existing = b.id != null ? getGroup(state, b.id, u) : null;
  if (action === 'groupCancel') {
    ensure(existing, 'Укажите группу', 400);
    const active = existing.filter((v) => canCancel(v, today));
    ensure(active.length, 'Нет будущих записей, которые можно отменить', 409);
    state.cancelActor = u.role;
    for (const v of active) {
      v.cancelled = true;
      v.status = 'Отменена';
    }
    return { cancelledVisits: active.map((v) => v.id) };
  }
  if (action === 'groupBook' && !existing)
    ensure(u?.role === 'client', 'Для записи войдите как клиент', u ? 403 : 401);
  const salon = state.salons.find((s) => s.id === b.slug && !s.archived);
  ensure(salon, 'Салон недоступен для записи', 404);
  ensure(
    ['family', 'child'].includes(mode) && typeof together === 'boolean',
    'Проверьте режим семейной записи',
  );
  ensure(
    Array.isArray(b.members) && b.members.length >= 2 && b.members.length <= 5,
    'Для совместной записи нужно от 2 до 5 участников',
  );
  if (mode === 'child') ensure(together, 'Родитель и дети записываются в одно время');
  const owner = existing
    ? state.users.find((x) => x.id === existing[0].owner)
    : u?.role === 'client'
      ? u
      : null;
  if (existing) {
    ensure(
      existing.every((v) => v.salon === salon.id && canCancel(v, today)),
      'Перенести можно только целую группу до начала всех визитов',
      409,
    );
    ensure(
      existing.length === b.members.length &&
        mode === existing[0].group.mode &&
        together === existing[0].group.together,
      'При переносе нельзя менять состав и режим группы',
      409,
    );
  }
  const members = b.members.map((raw, i) => {
    ensure(
      raw &&
        typeof raw === 'object' &&
        !Array.isArray(raw) &&
        typeof raw.service === 'string' &&
        (raw.master == null || typeof raw.master === 'string'),
      'Проверьте услугу и мастера участника',
    );
    const service = state.services.find(
      (s) => s.id === raw.service && s.salon === salon.id && s.active && !s.archived,
    );
    ensure(service, 'Услуга недоступна в этом филиале', 409);
    const role = kindAt(mode, i);
    if (mode === 'child')
      ensure(
        isChildService(service) === (role === 'child'),
        'Выберите детскую услугу для ребёнка и обычную для родителя',
      );
    if (existing)
      ensure(
        existing[i].items[0].service === service.id,
        'При переносе нельзя менять услуги участников',
        409,
      );
    const clientId = existing
      ? existing[i].client
      : i === 0
        ? owner?.id
        : owner
          ? state.users.find(
              (x) => x.dependent && x.ownerId === owner.id && x.depSlot === i && x.depKind === role,
            )?.id
          : null;
    return {
      kind: role === 'child' ? 'child' : 'adult',
      service: service.id,
      master: raw.master ?? null,
      clientId: clientId ?? null,
    };
  });
  const scheduleState = existing
    ? { ...state, visits: state.visits.filter((v) => v.group?.id !== b.id) }
    : state;
  if (action === 'groupSlots')
    return groupAvailability(scheduleState, salon, members, together, owner, today);
  ensure(action === 'groupBook' && owner, 'Неизвестный запрос', 400);
  ensure(
    typeof b.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.day) && Number.isInteger(b.start),
    'Выберите день и время',
  );
  ensure(
    Array.isArray(b.selection) && b.selection.length === members.length,
    'Выберите предложенное время для всех участников',
    400,
  );
  const plan = groupPlan(
    scheduleState,
    salon,
    members,
    together,
    owner,
    b.day,
    b.start,
    today,
    b.selection,
  );
  ensure(plan, 'Выбранное время уже недоступно. Подберите другое окно.', 409);
  validateSelection(b.selection, plan);
  const groupId = existing ? b.id : crypto.randomUUID(),
    ids = [];
  if (existing) state.rescheduledGroup = groupId;
  else
    state.newGroup = {
      id: groupId,
      owner: owner.id,
      salon: salon.id,
      mode,
      together,
      count: members.length,
    };
  for (let i = 0; i < plan.members.length; i++) {
    const choice = plan.members[i],
      role = kindAt(mode, i),
      label = labelAt(role, i);
    let customer = members[i].clientId;
    if (!customer) {
      // Domain participant, not a login: no email, phone or password, nor child's real name.
      customer = await state.nextId('c');
      state.users.push({
        id: customer,
        role: 'client',
        active: false,
        dependent: true,
        ownerId: owner.id,
        depSlot: i,
        depKind: role,
        salon: null,
        name: label,
        email: '',
        phone: '',
        hash: '!',
      });
    }
    const item = Object.fromEntries(
      ['service', 'master', 'name', 'who', 'price', 'min', 'from', 'to'].map((k) => [k, choice[k]]),
    );
    const id = existing ? existing[i].id : crypto.randomUUID();
    const visit = {
      id,
      client: customer,
      owner: owner.id,
      salon: salon.id,
      day: b.day,
      start: item.from,
      end: item.to,
      total: item.price,
      items: [item],
      status: existing ? existing[i].status : 'Подтверждена',
      cancelled: false,
      completed: false,
      completedMasters: [],
      reviews: [],
      group: { id: groupId, mode, together, count: members.length, index: i, role, label },
    };
    if (existing) Object.assign(existing[i], visit);
    else state.visits.push(visit);
    ids.push(id);
  }
  return { confirmed: ids[0], confirmedGroup: groupId, confirmedVisits: ids };
}

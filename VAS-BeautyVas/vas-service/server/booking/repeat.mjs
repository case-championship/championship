// A suggestion is not a reservation. All names, prices and durations come from the live
// catalogue; the normal slots/book flow still performs every availability and tariff check.
export function repeatSuggestion(state, user, salon, today) {
  if (!salon || !user || user.role !== 'client') return null;
  const services = new Map(
    state.services
      .filter((s) => s.salon === salon.id && s.active && !s.archived)
      .map((s) => [s.id, s]),
  );
  const masters = new Map(
    state.masters
      .filter((m) => m.salon === salon.id && m.active && !m.archived)
      .map((m) => [m.id, m]),
  );
  const past = state.visits
    .filter(
      (v) =>
        v.client === user.id &&
        v.salon === salon.id &&
        !v.group &&
        v.completed === true &&
        !v.cancelled &&
        (v.day < today.date || (v.day === today.date && v.end <= today.minute)),
    )
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) || b.start - a.start || String(b.id).localeCompare(String(a.id)),
    );
  for (const visit of past) {
    if (!visit.items?.length || visit.items.length > 30) continue;
    const seen = new Set(),
      items = [];
    for (const original of visit.items) {
      const service = services.get(original.service),
        master = masters.get(original.master),
        rate = master?.rates?.[original.service];
      if (
        !service ||
        !rate ||
        seen.has(service.id) ||
        !Number.isInteger(rate.min) ||
        rate.min <= 0 ||
        !Number.isFinite(rate.price) ||
        rate.price < 0
      )
        break;
      seen.add(service.id);
      items.push({
        service: service.id,
        master: master.id,
        name: service.name,
        who: master.name,
        price: rate.price,
        min: rate.min,
      });
    }
    if (items.length === visit.items.length) return { day: visit.day, items };
  }
  return null;
}

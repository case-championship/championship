// Device-local, short-lived selection only. No account data, link, credentials or quoted prices.
const draftTtl = 30 * 60 * 1000;
const draftId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const draftKey = branch => 'vas.booking.activation.v1:' + branch;
function selection(input) {
  if (!input || !['solo', 'family', 'child'].includes(input.mode)) return null;
  const solo = input.mode === 'solo';
  const lines = input.members;
  if (!Array.isArray(lines) || lines.length < (solo ? 1 : 2) || lines.length > (solo ? 30 : 5)) return null;
  const members = [];
  for (const row of lines) {
    if (!row || !(draftId(row.service) || (!solo && row.service === ''))) return null;
    if (!draftId(row.master) && (solo || row.master != null)) return null;
    members.push({service: row.service, master: row.master || null});
  }
  return {
    mode: input.mode, members, together: input.mode === 'child' || input.together === true,
    step: Number.isInteger(input.step) ? Math.min(solo ? 3 : 2, Math.max(1, input.step)) : 1,
    day: typeof input.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.day) ? input.day : '',
    start: Number.isInteger(input.start) && input.start >= 0 && input.start < 1440 ? input.start : null
  };
}
export function saveActivationDraft(branch, input) {
  if (!draftId(branch)) return;
  try {
    const draft = selection(input);
    if (!draft) { localStorage.removeItem(draftKey(branch)); return; }
    localStorage.setItem(draftKey(branch), JSON.stringify({until: Date.now() + draftTtl, draft}));
  } catch { /* Booking stays usable with browser storage disabled. */ }
}
export function popActivationDraft(branch) {
  if (!draftId(branch)) return null;
  try {
    const key = draftKey(branch), value = localStorage.getItem(key);
    if (!value) return null;
    localStorage.removeItem(key);
    const {until, draft} = JSON.parse(value);
    const now = Date.now();
    return Number.isFinite(until) && until > now && until <= now + draftTtl ? selection(draft) : null;
  } catch { return null; }
}

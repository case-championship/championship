// One ASCII mailbox, never a recipient list, display name, quoted string, or address header.
export function isMailAddress(value) {
  if (typeof value !== 'string' || value.length > 254 || value.includes('..')) return false;
  const [local, domain, extra] = value.split('@');
  if (extra !== undefined || !local || local.length > 64 || !domain || domain.length > 253)
    return false;
  if (
    local.startsWith('.') ||
    local.endsWith('.') ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)
  )
    return false;
  const labels = domain.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
  );
}

export function acceptsVisitMail(owner) {
  return (
    owner?.role === 'client' &&
    owner.isActivated === true &&
    owner.active === true &&
    !owner.archived &&
    !owner.dependent &&
    isMailAddress(owner.email) &&
    /^c-\d+$/.test(owner.id)
  );
}

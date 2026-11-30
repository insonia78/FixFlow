export function formatDate(value) {
  if (!value) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function operationalPercent(equipment) {
  return equipment.length
    ? Math.round((equipment.filter((item) => item.status === 'Operational').length / equipment.length) * 100)
    : 0;
}

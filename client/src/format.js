// An instant from the API, in the reader's own time zone and language
export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// A fine as the API sends it, a number, shown to two places. Null means not returned yet.
export function formatFine(amount) {
  return typeof amount === 'number' ? amount.toFixed(2) : '—';
}

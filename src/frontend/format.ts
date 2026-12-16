const DAY = 86_400_000;

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function fmtShort(isoOrDate: string): string {
  return new Date(isoOrDate.length === 10 ? `${isoOrDate}T00:00:00Z` : isoOrDate).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function spanDays(a: string, b: string): number {
  return Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / DAY));
}

/** Whole days from today (UTC) until a YYYY-MM-DD date. */
export function daysUntil(date: string): number {
  const today = new Date();
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((Date.parse(`${date}T00:00:00Z`) - t) / DAY);
}

export function statusAppearance(category: string): 'success' | 'inprogress' | 'default' {
  if (category === 'done') return 'success';
  if (category === 'indeterminate') return 'inprogress';
  return 'default';
}

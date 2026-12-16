/**
 * MEL deferral rules (decision support; operators' own MEL governs).
 *
 * Rectification intervals for MEL categories:
 *   A  as stated in the MEL item (must be entered)
 *   B  3 consecutive calendar days
 *   C  10 consecutive calendar days
 *   D  120 consecutive calendar days
 * Counted from the day after discovery, so a C item deferred on 1 Dec
 * is due by the end of 11 Dec.
 */

export type MelCategory = 'A' | 'B' | 'C' | 'D';

export const MEL_DAYS: Record<Exclude<MelCategory, 'A'>, number> = { B: 3, C: 10, D: 120 };

const DAY = 86_400_000;

/** Parse "MEL C", "c", "Cat C" -> 'C'. Undefined for none/unknown. */
export function parseCategory(value: string | undefined | null): MelCategory | undefined {
  if (!value) return undefined;
  const m = value.toUpperCase().match(/\b(?:MEL\s*|CAT(?:EGORY)?\s*)?([ABCD])\b/);
  return m ? (m[1] as MelCategory) : undefined;
}

export function formatCategory(c: MelCategory): string {
  return `MEL ${c}`;
}

/** Due date (YYYY-MM-DD) for a deferral raised at `deferredAt`. A has no default. */
export function dueDateFor(category: MelCategory, deferredAt: string | Date): string | undefined {
  if (category === 'A') return undefined;
  const d = new Date(deferredAt);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return new Date(start + MEL_DAYS[category] * DAY).toISOString().slice(0, 10);
}

/** Whole calendar days from `today` until `due` (negative when overdue). */
export function daysUntil(due: string, today: Date = new Date()): number {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((Date.parse(`${due.slice(0, 10)}T00:00:00Z`) - t) / DAY);
}

export type DeferralState = 'overdue' | 'due-today' | 'due-soon' | 'ok';

/** Overdue, due today, due within 3 days, or fine. */
export function deferralState(due: string, today: Date = new Date()): DeferralState {
  const d = daysUntil(due, today);
  if (d < 0) return 'overdue';
  if (d === 0) return 'due-today';
  if (d <= 3) return 'due-soon';
  return 'ok';
}

/** "2 days overdue", "Due today", "Due in 4 days". */
export function deferralLabel(due: string, today: Date = new Date()): string {
  const d = daysUntil(due, today);
  if (d < -1) return `${-d} days overdue`;
  if (d === -1) return '1 day overdue';
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due in ${d} days`;
}

/**
 * "Today" in the viewer's own timezone, as the UTC midnight that daysUntil
 * and deferralState expect. Call it in the browser so a deferral due
 * tomorrow is not shown as due today in the evening.
 */
export function localToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** Local calendar date (YYYY-MM-DD) plus n days. */
export function localDay(offsetDays = 0, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

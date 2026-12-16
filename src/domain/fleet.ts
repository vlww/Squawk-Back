/**
 * Fleet-wide views over the per-aircraft caches. Pure functions: used by
 * the Squawk Back home (Eagle Eye) and the Squawk Box Rovo actions.
 */
import { analyzeFixes, type FixAnalysis } from './fixes';
import { daysUntil, deferralLabel, deferralState, type DeferralState } from './mel';
import type { CachedSquawk, TailCache } from '../shared/types';

const DAY = 86_400_000;

export interface ChronicSummary {
  key: string;
  tail: string;
  ata: string;
  summary: string;
  status: string;
  open: boolean;
  occurrences: number;
  spanDays: number;
  firstReported: string;
  lastReported: string;
  members: string[];
  fixes: FixAnalysis;
}

export interface PossibleRepeat {
  key: string;
  tail: string;
  ata: string;
  summary: string;
  reportedAt: string;
  matches: string[];
}

export interface DeferralRow {
  key: string;
  tail: string;
  ata: string;
  summary: string;
  category: string;
  due: string;
  daysLeft: number;
  state: DeferralState;
  label: string;
}

export function chronicDefects(fleet: TailCache[], opts: { tail?: string; ata?: string } = {}, today = new Date()): ChronicSummary[] {
  const out: ChronicSummary[] = [];
  for (const t of fleet) {
    if (opts.tail && t.tail !== opts.tail) continue;
    const byKey = new Map(t.squawks.map((s) => [s.key, s]));
    for (const c of t.chronics) {
      const members = c.members.map((k) => byKey.get(k)).filter((s): s is CachedSquawk => !!s);
      const ata = c.ata || members[0]?.ata || '';
      if (opts.ata && ata !== opts.ata) continue;
      if (!members.length) continue;
      const first = members[0];
      const last = members[members.length - 1];
      out.push({
        key: c.key,
        tail: t.tail,
        ata,
        summary: c.summary,
        status: c.status,
        open: c.statusCategory !== 'done',
        occurrences: members.length,
        spanDays: Math.max(1, Math.round((Date.parse(last.reportedAt) - Date.parse(first.reportedAt)) / DAY)),
        firstReported: first.reportedAt,
        lastReported: last.reportedAt,
        members: members.map((m) => m.key),
        fixes: analyzeFixes(members, ata, today),
      });
    }
  }
  return out.sort((a, b) => Number(b.open) - Number(a.open) || b.occurrences - a.occurrences || b.lastReported.localeCompare(a.lastReported));
}

/** Write-ups that matched an earlier one but are not (yet) a chronic defect. */
export function possibleRepeats(fleet: TailCache[], opts: { tail?: string; ata?: string } = {}): PossibleRepeat[] {
  const out: PossibleRepeat[] = [];
  for (const t of fleet) {
    if (opts.tail && t.tail !== opts.tail) continue;
    for (const s of t.squawks) {
      if (s.chronicKey || !s.matches?.length) continue;
      if (opts.ata && s.ata !== opts.ata) continue;
      out.push({ key: s.key, tail: t.tail, ata: s.ata, summary: s.summary, reportedAt: s.reportedAt, matches: s.matches.map((m) => m.key) });
    }
  }
  return out;
}

export function openDeferrals(fleet: TailCache[], withinDays?: number, today = new Date()): DeferralRow[] {
  const out: DeferralRow[] = [];
  for (const t of fleet) {
    for (const s of t.squawks) {
      if (!s.deferralCategory || !s.deferralDue || s.statusCategory === 'done') continue;
      const daysLeft = daysUntil(s.deferralDue, today);
      if (withinDays !== undefined && daysLeft > withinDays) continue;
      out.push({
        key: s.key,
        tail: t.tail,
        ata: s.ata,
        summary: s.summary,
        category: s.deferralCategory,
        due: s.deferralDue,
        daysLeft,
        state: deferralState(s.deferralDue, today),
        label: deferralLabel(s.deferralDue, today),
      });
    }
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.tail.localeCompare(b.tail));
}

export interface HeatCell {
  tail: string;
  ata: string;
  count: number;
  /** Most recent write-up in this cell (ISO). */
  last: string;
  chronicKeys: string[];
  openChronic: boolean;
}

export interface FleetHealth {
  aircraft: number;
  writeUps: number;
  writeUps30d: number;
  repeatRate30d: number;
  openChronic: number;
  overdueDeferrals: number;
  dueSoonDeferrals: number;
  tails: Array<{ tail: string; writeUps30d: number; openChronic: number; overdue: number; score: number }>;
  chapters: Array<{ ata: string; writeUps30d: number; openChronic: number }>;
  heat: { tails: string[]; atas: string[]; cells: HeatCell[]; max: number };
}

export function fleetHealth(fleet: TailCache[], today = new Date()): FleetHealth {
  const since = today.getTime() - 30 * DAY;
  const chronics = chronicDefects(fleet, {}, today);
  const deferrals = openDeferrals(fleet, undefined, today);
  let writeUps = 0;
  let recent = 0;
  let recentRepeats = 0;
  const tailRows: FleetHealth['tails'] = [];
  const chapter = new Map<string, { writeUps30d: number; openChronic: number }>();
  const cells = new Map<string, HeatCell>();

  for (const t of fleet) {
    let tRecent = 0;
    for (const s of t.squawks) {
      writeUps++;
      const isRecent = Date.parse(s.reportedAt) >= since;
      if (isRecent) {
        recent++;
        tRecent++;
        if (s.chronicKey || s.matches?.length) recentRepeats++;
        const c = chapter.get(s.ata) ?? { writeUps30d: 0, openChronic: 0 };
        c.writeUps30d++;
        chapter.set(s.ata, c);
      }
      if (!s.ata) continue;
      const id = `${t.tail}|${s.ata}`;
      const cell = cells.get(id) ?? { tail: t.tail, ata: s.ata, count: 0, last: s.reportedAt, chronicKeys: [], openChronic: false };
      cell.count++;
      if (s.reportedAt > cell.last) cell.last = s.reportedAt;
      if (s.chronicKey && !cell.chronicKeys.includes(s.chronicKey)) cell.chronicKeys.push(s.chronicKey);
      cells.set(id, cell);
    }
    const tChronic = chronics.filter((c) => c.tail === t.tail && c.open).length;
    const tOverdue = deferrals.filter((d) => d.tail === t.tail && d.state === 'overdue').length;
    tailRows.push({ tail: t.tail, writeUps30d: tRecent, openChronic: tChronic, overdue: tOverdue, score: tChronic * 5 + tOverdue * 3 + tRecent });
  }
  for (const c of chronics) {
    if (!c.open) continue;
    const ch = chapter.get(c.ata) ?? { writeUps30d: 0, openChronic: 0 };
    ch.openChronic++;
    chapter.set(c.ata, ch);
    const cell = cells.get(`${c.tail}|${c.ata}`);
    if (cell) cell.openChronic = true;
  }

  const tails = fleet.map((t) => t.tail).sort();
  const atas = [...new Set([...cells.values()].map((c) => c.ata))].sort();
  const cellList = [...cells.values()];
  return {
    aircraft: fleet.length,
    writeUps,
    writeUps30d: recent,
    repeatRate30d: recent ? Math.round((recentRepeats / recent) * 100) : 0,
    openChronic: chronics.filter((c) => c.open).length,
    overdueDeferrals: deferrals.filter((d) => d.state === 'overdue').length,
    dueSoonDeferrals: deferrals.filter((d) => d.state === 'due-today' || d.state === 'due-soon').length,
    tails: tailRows.sort((a, b) => b.score - a.score),
    chapters: [...chapter.entries()].map(([ata, v]) => ({ ata, ...v })).sort((a, b) => b.openChronic - a.openChronic || b.writeUps30d - a.writeUps30d),
    heat: { tails, atas, cells: cellList, max: Math.max(1, ...cellList.map((c) => c.count)) },
  };
}

/** Squawks on one tail and chapter, oldest first. */
export function squawksFor(fleet: TailCache[], tail: string, ata?: string): CachedSquawk[] {
  const t = fleet.find((f) => f.tail === tail);
  if (!t) return [];
  return t.squawks.filter((s) => !ata || s.ata === ata).sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt));
}

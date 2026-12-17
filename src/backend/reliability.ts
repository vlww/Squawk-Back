/**
 * View model for the Squawk Back home (Eagle Eye). Built from the per-aircraft
 * cache in Forge storage, so it loads without a Jira search.
 */
import { chronicDefects, fleetHealth, openDeferrals, type FleetHealth } from '../domain/fleet';
import type { DeferralState } from '../domain/mel';
import { getFleet } from './cache';
import { ATA_TITLES, LINK_TYPE } from './constants';
import { getSetup } from './store';

export interface FleetChronicRow {
  key: string;
  occurrences: number;
  failedFixes: number;
  next?: string;
  tail: string;
  ata: string;
  summary: string;
  headline: string;
  escalate: boolean;
  open: boolean;
  lastReported: string;
  /** Each write-up in the chronic defect, oldest first, for the recurrence strip. */
  events: RecurrenceEvent[];
}

export interface RecurrenceEvent {
  key: string;
  at: string;
  /** Corrective action recorded on this write-up, if any. */
  fix?: string;
}

export interface FleetDeferralRow {
  key: string;
  /** Due date (YYYY-MM-DD). The browser works out overdue/due-soon in the viewer's own timezone. */
  due: string;
  tail: string;
  ata: string;
  summary: string;
  category: string;
  label: string;
  state: DeferralState;
}

export interface FleetCell {
  ata: string;
  count: number;
  /** Most recent write-up (ISO), for the tooltip. */
  last?: string;
  /** Where a click goes: the chronic defect if there is one, else a search. */
  href: string;
  chronic: 'open' | 'closed' | 'none';
}

export interface FleetRow {
  tail: string;
  href: string;
  writeUps30d: number;
  cells: FleetCell[];
}

export type FleetView =
  | { mode: 'not-ready' }
  | { mode: 'no-access' }
  | { mode: 'empty'; projectKey: string }
  | {
      mode: 'ready';
      projectKey: string;
      updatedAt: string;
      stats: Pick<FleetHealth, 'aircraft' | 'writeUps' | 'writeUps30d' | 'repeatRate30d' | 'openChronic' | 'overdueDeferrals' | 'dueSoonDeferrals'>;
      links: { repeats: string; chronic: string; all: string; deferralBase: string; deferralField: string };
      atas: Array<{ ata: string; title: string; href: string; openChronic: number }>;
      rows: FleetRow[];
      max: number;
      chronics: FleetChronicRow[];
      deferrals: FleetDeferralRow[];
    };

const cf = (id: string) => `cf[${id.replace('customfield_', '')}]`;
const q = (v: string) => `"${v.replace(/"/g, '')}"`;
const search = (jql: string) => `/issues/?jql=${encodeURIComponent(jql)}`;
const browse = (key: string) => `/browse/${encodeURIComponent(key)}`;

export async function getFleetView(today = new Date()): Promise<FleetView> {
  const setup = await getSetup();
  if (!setup) return { mode: 'not-ready' };
  const fleet = await getFleet(setup, 'user');
  if (!fleet.some((t) => t.squawks.length)) return { mode: 'empty', projectKey: setup.projectKey };

  const health = fleetHealth(fleet, today);
  const f = setup.fieldIds;
  const base = `project = ${setup.projectKey} AND issuetype = ${setup.squawkTypeId}`;
  const order = ` ORDER BY ${cf(f.reported)} DESC`;
  const open = 'statusCategory != Done';

  const cellIndex = new Map(health.heat.cells.map((c) => [`${c.tail}|${c.ata}`, c]));
  const chronics = chronicDefects(fleet, {}, today);
  const byKey = new Map(fleet.flatMap((t) => t.squawks.map((s) => [s.key, s] as const)));

  const rows: FleetRow[] = health.heat.tails.map((tail) => ({
    tail,
    href: search(`${base} AND ${cf(f.tail)} = ${q(tail)}${order}`),
    writeUps30d: health.tails.find((t) => t.tail === tail)?.writeUps30d ?? 0,
    cells: health.heat.atas.map((ata) => {
      const cell = cellIndex.get(`${tail}|${ata}`);
      const chronic = chronics.find((c) => c.tail === tail && c.ata === ata && c.open) ?? chronics.find((c) => c.tail === tail && c.ata === ata);
      return {
        ata,
        count: cell?.count ?? 0,
        last: cell?.last,
        chronic: chronic ? (chronic.open ? 'open' : 'closed') : 'none',
        href: chronic ? browse(chronic.key) : search(`${base} AND ${cf(f.tail)} = ${q(tail)} AND ${cf(f.ata)} = ${q(ata)}${order}`),
      };
    }),
  }));

  const chapterStats = new Map(health.chapters.map((c) => [c.ata, c]));
  const deferrals = openDeferrals(fleet, undefined, today);
  const updatedAt = fleet.map((t) => t.updatedAt).sort().at(-1) ?? today.toISOString();

  return {
    mode: 'ready',
    projectKey: setup.projectKey,
    updatedAt,
    stats: {
      aircraft: health.aircraft,
      writeUps: health.writeUps,
      writeUps30d: health.writeUps30d,
      repeatRate30d: health.repeatRate30d,
      openChronic: health.openChronic,
      overdueDeferrals: health.overdueDeferrals,
      dueSoonDeferrals: health.dueSoonDeferrals,
    },
    links: {
      all: search(`${base}${order}`),
      repeats: search(`${base} AND issueLinkType = ${q(LINK_TYPE.name)} AND ${cf(f.reported)} >= -30d${order}`),
      chronic: search(`project = ${setup.projectKey} AND issuetype = ${setup.chronicTypeId} AND ${open} ORDER BY updated DESC`),
      deferralBase: `${base} AND ${open}`,
      deferralField: cf(f.deferralDue),
    },
    atas: health.heat.atas.map((ata) => ({
      ata,
      title: ATA_TITLES[ata] ?? '',
      href: search(`${base} AND ${cf(f.ata)} = ${q(ata)}${order}`),
      openChronic: chapterStats.get(ata)?.openChronic ?? 0,
    })),
    rows,
    max: health.heat.max,
    chronics: chronics
      .map((c) => ({
        key: c.key,
        occurrences: c.occurrences,
        failedFixes: c.fixes.failedFixes,
        next: c.fixes.considerNext[0],
        tail: c.tail,
        ata: c.ata,
        summary: c.summary,
        headline: c.fixes.headline,
        escalate: c.fixes.escalate,
        open: c.open,
        lastReported: c.lastReported,
        events: c.members.flatMap((k) => {
          const m = byKey.get(k);
          return m ? [{ key: k, at: m.reportedAt, fix: m.correctiveAction || undefined }] : [];
        }),
      })),
    deferrals: deferrals.map((d) => ({
      key: d.key,
      due: d.due,
      tail: d.tail,
      ata: d.ata,
      summary: d.summary,
      category: d.category,
      label: d.label,
      state: d.state,
    })),
  };
}

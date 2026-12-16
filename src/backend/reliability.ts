/**
 * View model for the Fleet Reliability page. Built from the per-aircraft
 * cache in Forge storage, so it loads without a Jira search.
 */
import { chronicDefects, fleetHealth, openDeferrals, type FleetHealth } from '../domain/fleet';
import type { DeferralState } from '../domain/mel';
import { getFleet } from './cache';
import { ATA_TITLES, LINK_TYPE } from './constants';
import { getSetup } from './store';

export interface FleetChronicRow {
  key: string;
  tail: string;
  ata: string;
  summary: string;
  headline: string;
  escalate: boolean;
  open: boolean;
  lastReported: string;
}

export interface FleetDeferralRow {
  key: string;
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
  | { mode: 'empty'; projectKey: string }
  | {
      mode: 'ready';
      projectKey: string;
      updatedAt: string;
      stats: Pick<FleetHealth, 'aircraft' | 'writeUps' | 'writeUps30d' | 'repeatRate30d' | 'openChronic' | 'overdueDeferrals' | 'dueSoonDeferrals'>;
      links: { repeats: string; chronic: string; overdue: string; dueSoon: string; all: string };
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
  const fleet = await getFleet(setup);
  if (!fleet.some((t) => t.squawks.length)) return { mode: 'empty', projectKey: setup.projectKey };

  const health = fleetHealth(fleet, today);
  const f = setup.fieldIds;
  const base = `project = ${setup.projectKey} AND issuetype = ${setup.squawkTypeId}`;
  const order = ` ORDER BY ${cf(f.reported)} DESC`;
  const open = 'statusCategory != Done';
  // Explicit dates (UTC, as the MEL rules count days) so the search matches the tile.
  const day0 = today.toISOString().slice(0, 10);
  const day3 = new Date(today.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);

  const cellIndex = new Map(health.heat.cells.map((c) => [`${c.tail}|${c.ata}`, c]));
  const chronics = chronicDefects(fleet, {}, today);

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
        chronic: chronic ? (chronic.open ? 'open' : 'closed') : 'none',
        href: chronic ? browse(chronic.key) : search(`${base} AND ${cf(f.tail)} = ${q(tail)} AND ${cf(f.ata)} = ${q(ata)}${order}`),
      };
    }),
  }));

  const chapterStats = new Map(health.chapters.map((c) => [c.ata, c]));
  const deferrals = openDeferrals(fleet, 7, today);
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
      overdue: search(`${base} AND ${open} AND ${cf(f.deferralDue)} < ${q(day0)} ORDER BY ${cf(f.deferralDue)} ASC`),
      dueSoon: search(`${base} AND ${open} AND ${cf(f.deferralDue)} >= ${q(day0)} AND ${cf(f.deferralDue)} <= ${q(day3)} ORDER BY ${cf(f.deferralDue)} ASC`),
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
      .filter((c) => c.open)
      .slice(0, 6)
      .map((c) => ({
        key: c.key,
        tail: c.tail,
        ata: c.ata,
        summary: c.summary,
        headline: c.fixes.headline,
        escalate: c.fixes.escalate,
        open: c.open,
        lastReported: c.lastReported,
      })),
    deferrals: deferrals.slice(0, 8).map((d) => ({
      key: d.key,
      tail: d.tail,
      ata: d.ata,
      summary: d.summary,
      category: d.category,
      label: d.label,
      state: d.state,
    })),
  };
}

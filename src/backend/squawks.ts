import { normalizeAta, normalizeTail, type SquawkRecord } from '../engine';
import { PROP_REPEAT, type FieldIds } from './constants';
import { searchAll, type Actor } from './jira';
import type { SetupState } from './store';

/** What the app stores on each squawk about its repeat status. */
export interface RepeatProperty {
  /** Earlier write-ups this one matched, best first. */
  matches: Array<{ key: string; score: number }>;
  /** The Chronic Defect this write-up belongs to, if any. */
  chronicKey?: string;
  checkedAt: string;
}

export interface Squawk extends SquawkRecord {
  key: string;
  summary: string;
  status: string;
  statusCategory: string;
  station?: string;
  deferralCategory?: string;
  deferralDue?: string;
  correctiveAction?: string;
  created: string;
  parentKey?: string;
  repeat?: RepeatProperty;
  links: Array<{ type: string; key: string }>;
}

export function issueFields(f: FieldIds): string[] {
  return [
    'summary', 'status', 'created', 'issuetype', 'parent', 'issuelinks',
    f.tail, f.ata, f.station, f.deferralCategory, f.deferralDue, f.reported, f.correctiveAction,
  ];
}

const str = (v: unknown): string | undefined => {
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'object' && v && 'value' in v) return String((v as any).value);
  const s = String(v).trim();
  return s.length ? s : undefined;
};

export function toSquawk(issue: any, setup: SetupState): Squawk {
  const f = issue.fields ?? {};
  const ids = setup.fieldIds;
  const created: string = f.created;
  const links: Squawk['links'] = (f.issuelinks ?? []).map((l: any) => ({
    type: l.type?.name,
    key: (l.outwardIssue ?? l.inwardIssue)?.key,
  }));
  return {
    id: issue.key,
    key: issue.key,
    summary: f.summary ?? '',
    text: f.summary ?? '',
    tail: normalizeTail(str(f[ids.tail]) ?? ''),
    ata: str(f[ids.ata]) ? normalizeAta(str(f[ids.ata])!) : '',
    station: str(f[ids.station])?.toUpperCase(),
    deferralCategory: str(f[ids.deferralCategory]),
    deferralDue: str(f[ids.deferralDue]),
    correctiveAction: str(f[ids.correctiveAction]),
    reportedAt: toIso(str(f[ids.reported]) ?? created),
    created,
    status: f.status?.name ?? '',
    statusCategory: f.status?.statusCategory?.key ?? '',
    parentKey: f.parent?.key,
    repeat: issue.properties?.[PROP_REPEAT],
    links,
  };
}

/** Jira returns "2026-12-01T09:30:00.000+0000"; Date.parse wants "+00:00". */
export function toIso(v: string): string {
  const fixed = v.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const t = Date.parse(fixed);
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

/** Jira datetime field format. */
export function jiraDateTime(iso: string): string {
  return new Date(iso).toISOString().replace('Z', '+0000');
}

/**
 * Squawks in the tech log, optionally for one tail and/or created recently.
 * Tail numbers are stored normalized (upper case), so JQL can match exactly.
 */
export async function loadSquawks(
  setup: SetupState,
  opts: { createdWithinDays?: number; tail?: string } = {},
  as: Actor = 'app',
): Promise<Squawk[]> {
  let jql = `project = ${setup.projectId} AND issuetype = ${setup.squawkTypeId}`;
  if (opts.tail) jql += ` AND cf[${cfNumber(setup.fieldIds.tail)}] = "${opts.tail.replace(/["\\]/g, '')}"`;
  if (opts.createdWithinDays) jql += ` AND created >= -${Math.ceil(opts.createdWithinDays)}d`;
  jql += ' ORDER BY created ASC';
  const issues = await searchAll(jql, issueFields(setup.fieldIds), [PROP_REPEAT], 2000, as);
  return issues.map((i) => toSquawk(i, setup));
}

function cfNumber(fieldId: string): string {
  return fieldId.replace('customfield_', '');
}

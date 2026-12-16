import { similarity } from '../engine';
import { ATA_TITLES, DISCLAIMER, PROP_REPEAT } from './constants';
import { enc, jira } from './jira';
import { issueFields, loadSquawks, toSquawk, type Squawk } from './squawks';
import { getConfig, getSetup } from './store';

export interface TrailItem {
  key: string;
  summary: string;
  reportedAt: string;
  station?: string;
  ata: string;
  status: string;
  statusCategory: string;
  correctiveAction?: string;
  deferralCategory?: string;
  deferralDue?: string;
  /** Similarity to the squawk being viewed (0–1). */
  score?: number;
  current?: boolean;
}

export type Trail =
  | { mode: 'not-ready' }
  | { mode: 'other' }
  | {
      mode: 'squawk' | 'chronic';
      tail: string;
      ata: string;
      ataTitle?: string;
      repeatStatus: 'chronic' | 'repeat' | 'none';
      chronic?: { key: string; summary: string; status: string; statusCategory: string };
      /** The repeat group, oldest first (includes the current squawk). */
      group: TrailItem[];
      /** Other write-ups on this tail, newest first. */
      tailHistory: TrailItem[];
      openDeferrals: TrailItem[];
      windowDays: number;
      threshold: number;
      disclaimer: string;
    };

export async function getTrail(issueKey: string): Promise<Trail> {
  const setup = await getSetup();
  if (!setup) return { mode: 'not-ready' };
  const issue = await jira(
    'GET',
    `/rest/api/3/issue/${enc(issueKey)}?fields=${issueFields(setup.fieldIds).join(',')},project&properties=${PROP_REPEAT}`,
  );
  const typeId = String(issue.fields?.issuetype?.id);
  const isChronic = typeId === setup.chronicTypeId;
  if (String(issue.fields?.project?.id) !== setup.projectId || (!isChronic && typeId !== setup.squawkTypeId)) {
    return { mode: 'other' };
  }

  const self = toSquawk(issue, setup);
  const config = await getConfig();
  const all = await loadSquawks(setup);
  const tailSquawks = all.filter((s) => s.tail === self.tail);
  const background = tailSquawks.map((s) => s.text);

  const chronicKey = isChronic ? self.key : self.repeat?.chronicKey ?? (self.parentKey && all.length ? self.parentKey : undefined);
  const groupMembers = chronicKey
    ? all.filter((s) => s.repeat?.chronicKey === chronicKey || s.parentKey === chronicKey)
    : !isChronic && self.repeat?.matches?.length
      ? [self, ...all.filter((s) => self.repeat!.matches.some((m) => m.key === s.key))]
      : isChronic
        ? []
        : [self];

  const group = groupMembers
    .sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt))
    .map((s) => item(s, isChronic ? undefined : s.key === self.key ? undefined : similarity(self.text, s.text, background), s.key === self.key));

  const inGroup = new Set(groupMembers.map((g) => g.key));
  const tailHistory = tailSquawks
    .filter((s) => !inGroup.has(s.key) && s.key !== self.key)
    .sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt))
    .slice(0, 12)
    .map((s) => item(s));

  const openDeferrals = tailSquawks
    .filter((s) => s.deferralCategory && s.statusCategory !== 'done')
    .sort((a, b) => (a.deferralDue ?? '').localeCompare(b.deferralDue ?? ''))
    .map((s) => item(s));

  let chronic: { key: string; summary: string; status: string; statusCategory: string } | undefined;
  if (isChronic) {
    chronic = { key: self.key, summary: self.summary, status: self.status, statusCategory: self.statusCategory };
  } else if (chronicKey) {
    const c = await jira('GET', `/rest/api/3/issue/${enc(chronicKey)}?fields=summary,status`);
    chronic = { key: c.key, summary: c.fields.summary, status: c.fields.status?.name, statusCategory: c.fields.status?.statusCategory?.key };
  }

  return {
    mode: isChronic ? 'chronic' : 'squawk',
    tail: self.tail,
    ata: self.ata,
    ataTitle: ATA_TITLES[self.ata],
    repeatStatus: chronic ? 'chronic' : group.length > 1 ? 'repeat' : 'none',
    chronic,
    group: group.length > 1 || isChronic ? group : [],
    tailHistory,
    openDeferrals,
    windowDays: config.windowDays,
    threshold: config.threshold,
    disclaimer: DISCLAIMER,
  };
}

function item(s: Squawk, score?: number, current?: boolean): TrailItem {
  return {
    key: s.key,
    summary: s.summary,
    reportedAt: s.reportedAt,
    station: s.station,
    ata: s.ata,
    status: s.status,
    statusCategory: s.statusCategory,
    correctiveAction: s.correctiveAction,
    deferralCategory: s.deferralCategory,
    deferralDue: s.deferralDue,
    score: score === undefined ? undefined : Math.round(score * 100) / 100,
    current,
  };
}

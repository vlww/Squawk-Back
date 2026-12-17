import { similarity } from '../engine';
import { analyzeFixes } from '../domain/fixes';
import { deferralLabel, deferralState } from '../domain/mel';
import type { CachedSquawk, TailCache, Trail, TrailItem, TrailReady } from '../shared/types';
import { cachedTailFor, getTailCache } from './cache';
import { ATA_TITLES, DISCLAIMER, PROP_REPEAT } from './constants';
import { route } from '@forge/api';
import { isNeedsAuth, jiraAsUser, JiraError } from './jira';
import { issueFields, toSquawk, type Squawk } from './squawks';
import { getConfig, getSetup } from './store';

const DAY = 86_400_000;

export async function getTrail(issueKey: string, projectKey?: string): Promise<Trail> {
  try {
    const setup = await getSetup();
    if (!setup) return { mode: 'not-ready' };
    if (projectKey && projectKey !== setup.projectKey) return { mode: 'other' };

    // Fast path: Forge storage only (index → aircraft cache), no Jira read.
    const [cachedTail, config] = await Promise.all([cachedTailFor(issueKey), getConfig()]);
    if (cachedTail) {
      const fromCache = selfFromCache(cachedTail, issueKey);
      if (fromCache) return buildTrail(fromCache.self, fromCache.isChronic, cachedTail, config.windowDays, true);
    }

    // Read as the viewing user, so Jira applies their own permissions.
    const fields = [...issueFields(setup.fieldIds), 'project'].join(',');
    const issue = await jiraAsUser('GET', route`/rest/api/3/issue/${issueKey}?fields=${fields}&properties=${PROP_REPEAT}`);
    const typeId = String(issue.fields?.issuetype?.id);
    const isChronic = typeId === setup.chronicTypeId;
    if (String(issue.fields?.project?.id) !== setup.projectId || (!isChronic && typeId !== setup.squawkTypeId)) {
      return { mode: 'other' };
    }
    const self = toSquawk(issue, setup);
    const { cache, fresh } = self.tail ? await getTailCache(setup, self.tail, 'user') : { cache: undefined, fresh: false };
    return buildTrail(self, isChronic, cache, config.windowDays, !fresh);
  } catch (e) {
    // Let Forge show its "Allow access" prompt when the user hasn't granted access yet.
    if (isNeedsAuth(e)) throw e;
    console.error('getTrail failed', issueKey, String(e));
    const message =
      e instanceof JiraError && e.status === 404
        ? 'This work item could not be read. It may have been deleted or you may not have access.'
        : 'Squawk Trail could not load right now. Refresh the page to try again.';
    return { mode: 'error', message };
  }
}

/** Rebuild the viewed work item from the cache (the cache holds every field the trail needs). */
export function selfFromCache(cache: TailCache, key: string): { self: Squawk; isChronic: boolean } | undefined {
  const s = cache.squawks.find((x) => x.key === key);
  if (s) {
    return {
      isChronic: false,
      self: {
        id: s.key, key: s.key, tail: cache.tail, ata: s.ata, text: s.summary, summary: s.summary, reportedAt: s.reportedAt,
        status: s.status, statusCategory: s.statusCategory, station: s.station, deferralCategory: s.deferralCategory,
        deferralDue: s.deferralDue, correctiveAction: s.correctiveAction, created: s.reportedAt, links: [],
        repeat: s.matches || s.chronicKey ? { matches: s.matches ?? [], chronicKey: s.chronicKey, checkedAt: cache.updatedAt } : undefined,
      },
    };
  }
  const c = cache.chronics.find((x) => x.key === key);
  if (!c) return undefined;
  const first = cache.squawks.find((x) => x.key === c.members[0]);
  return {
    isChronic: true,
    self: {
      id: c.key, key: c.key, tail: cache.tail, ata: c.ata, text: c.summary, summary: c.summary,
      reportedAt: first?.reportedAt ?? cache.updatedAt, status: c.status, statusCategory: c.statusCategory,
      created: first?.reportedAt ?? cache.updatedAt, links: [],
    },
  };
}

/** Pure assembly of the trail from the cached aircraft history. */
export function buildTrail(self: Squawk, isChronic: boolean, cache: TailCache | undefined, windowDays: number, cached: boolean): TrailReady {
  const today = new Date();
  const squawks: CachedSquawk[] = (cache?.squawks ?? []).map((s) => (s.key === self.key ? { ...s, ...fromLive(self) } : s));
  if (!isChronic && !squawks.some((s) => s.key === self.key)) squawks.push(fromLive(self));
  const byKey = new Map(squawks.map((s) => [s.key, s]));
  const background = squawks.map((s) => s.summary);

  const chronicKey = isChronic ? self.key : self.repeat?.chronicKey ?? byKey.get(self.key)?.chronicKey;
  const chronicCached = cache?.chronics.find((c) => c.key === chronicKey);
  let members: CachedSquawk[];
  if (chronicKey) {
    members = squawks.filter((s) => s.chronicKey === chronicKey);
  } else {
    const matchKeys = (self.repeat?.matches ?? byKey.get(self.key)?.matches ?? []).map((m) => m.key);
    members = matchKeys.length ? [byKey.get(self.key)!, ...matchKeys.map((k) => byKey.get(k)).filter((x): x is CachedSquawk => !!x)] : [];
  }
  members = dedupe(members).sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt));

  const group = members.map((s) =>
    item(s, today, isChronic || s.key === self.key ? undefined : similarity(self.text, s.summary, background), s.key === self.key),
  );
  const spanDays = members.length > 1 ? Math.max(1, Math.round((Date.parse(members[members.length - 1].reportedAt) - Date.parse(members[0].reportedAt)) / DAY)) : 0;
  const ata = isChronic ? self.ata || chronicCached?.ata || members[0]?.ata || '' : self.ata;

  const repeatStatus = chronicKey ? 'chronic' : members.length > 1 ? 'possible' : 'first';
  const badge =
    repeatStatus === 'chronic'
      ? `Chronic defect · ${members.length} in ${spanDays} days`
      : repeatStatus === 'possible'
        ? `Possible repeat · ${members.length} in ${spanDays} days`
        : 'First occurrence';

  const fixes = members.length > 1 ? analyzeFixes(members, ata, today) : undefined;

  const inGroup = new Set(members.map((m) => m.key));
  const tailHistory = squawks
    .filter((s) => !inGroup.has(s.key) && s.key !== self.key)
    .sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt))
    .slice(0, 12)
    .map((s) => item(s, today));
  const openDeferrals = squawks
    .filter((s) => s.deferralCategory && s.statusCategory !== 'done')
    .sort((a, b) => (a.deferralDue ?? '9999').localeCompare(b.deferralDue ?? '9999'))
    .map((s) => item(s, today));

  let chronic: TrailReady['chronic'];
  if (isChronic) chronic = { key: self.key, summary: self.summary, status: self.status, statusCategory: self.statusCategory };
  else if (chronicCached) chronic = { key: chronicCached.key, summary: chronicCached.summary, status: chronicCached.status, statusCategory: chronicCached.statusCategory };
  else if (chronicKey) chronic = { key: chronicKey, summary: 'Chronic defect', status: '', statusCategory: '' };

  return {
    mode: isChronic ? 'chronic' : 'squawk',
    key: self.key,
    tail: self.tail,
    ata,
    ataTitle: ATA_TITLES[ata],
    repeatStatus,
    badge,
    chronic,
    group: members.length > 1 || isChronic ? group : [],
    spanDays,
    fixes,
    self: isChronic ? undefined : item(byKey.get(self.key) ?? fromLive(self), today),
    tailHistory,
    openDeferrals,
    windowDays,
    disclaimer: DISCLAIMER,
    cached,
  };
}

function fromLive(s: Squawk): CachedSquawk {
  return {
    key: s.key,
    summary: s.summary,
    ata: s.ata,
    station: s.station,
    reportedAt: s.reportedAt,
    status: s.status,
    statusCategory: s.statusCategory,
    correctiveAction: s.correctiveAction,
    deferralCategory: s.deferralCategory,
    deferralDue: s.deferralDue,
    chronicKey: s.repeat?.chronicKey,
    matches: s.repeat?.matches,
  };
}

function dedupe(list: CachedSquawk[]) {
  const seen = new Set<string>();
  return list.filter((s) => s && !seen.has(s.key) && seen.add(s.key));
}

export function item(s: CachedSquawk, today: Date, score?: number, current?: boolean): TrailItem {
  const open = s.statusCategory !== 'done';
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
    deferralState: s.deferralDue && open ? deferralState(s.deferralDue, today) : undefined,
    deferralLabel: s.deferralDue && open ? deferralLabel(s.deferralDue, today) : undefined,
    score: score === undefined ? undefined : Math.round(score * 100) / 100,
    current,
  };
}

import { kvs, WhereConditions } from '@forge/kvs';
import { normalizeAta, normalizeTail } from '../engine';
import type { CachedChronic, CachedSquawk, TailCache } from '../shared/types';
import { searchAll, type Actor } from './jira';
import { loadSquawks, type Squawk } from './squawks';
import type { SetupState } from './store';

/**
 * Per-aircraft cache of write-ups and chronic defects, so the panel, the
 * sidebar, the fleet page and Rovo answer from Forge storage instead of
 * re-querying Jira. Rebuilt whenever the app links repeats and when a
 * Tech Log work item is created, updated or deleted.
 *
 * Rebuilds read Jira as whoever is present: the user when a page or Rovo
 * finds the cache empty ('user'), the app for triggers and background jobs ('app').
 */

const VERSION = 2;
const PREFIX = 'tail:';
const MAX_PER_TAIL = 400;

const keyFor = (tail: string) => `${PREFIX}${normalizeTail(tail)}`;
/** Work item key → tail, so the panel can find its cache without a Jira read. */
const IX = 'ix:';

async function writeIndex(cache: TailCache): Promise<void> {
  const keys = [...cache.squawks.map((s) => s.key), ...cache.chronics.map((c) => c.key)];
  for (let i = 0; i < keys.length; i += 20) {
    try {
      await kvs.batchSet(keys.slice(i, i + 20).map((k) => ({ key: IX + k, value: cache.tail })));
    } catch (e) {
      console.warn('index write failed', String(e));
      return;
    }
  }
}

/** The cached aircraft a work item belongs to, from Forge storage only. */
export async function cachedTailFor(issueKey: string): Promise<TailCache | undefined> {
  const tail = await kvs.get<string>(IX + issueKey);
  if (!tail) return undefined;
  const cache = await kvs.get<TailCache>(keyFor(tail));
  if (!cache || cache.version !== VERSION) return undefined;
  const known = cache.squawks.some((s) => s.key === issueKey) || cache.chronics.some((c) => c.key === issueKey);
  return known ? cache : undefined;
}

function toCached(s: Squawk): CachedSquawk {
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
    matches: s.repeat?.matches?.length ? s.repeat.matches : undefined,
  };
}

function build(tail: string, squawks: Squawk[], chronicIssues: any[], setup: SetupState): TailCache {
  const ordered = [...squawks].sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt)).slice(-MAX_PER_TAIL);
  const cached = ordered.map(toCached);
  const chronics: CachedChronic[] = chronicIssues.map((c) => ({
    key: c.key,
    summary: c.fields.summary,
    ata: c.fields[setup.fieldIds.ata] ? normalizeAta(String(c.fields[setup.fieldIds.ata])) : '',
    status: c.fields.status?.name ?? '',
    statusCategory: c.fields.status?.statusCategory?.key ?? '',
    members: cached.filter((s) => s.chronicKey === c.key).map((s) => s.key),
  }));
  return { version: VERSION, tail, updatedAt: new Date().toISOString(), squawks: cached, chronics };
}

function chronicJql(setup: SetupState, tail?: string) {
  let jql = `project = ${setup.projectId} AND issuetype = ${setup.chronicTypeId}`;
  if (tail) jql += ` AND cf[${setup.fieldIds.tail.replace('customfield_', '')}] = "${tail.replace(/["\\]/g, '')}"`;
  return jql;
}

const chronicFields = (setup: SetupState) => ['summary', 'status', setup.fieldIds.ata, setup.fieldIds.tail];

/** Rebuild one aircraft's cache from Jira. */
export async function refreshTail(setup: SetupState, rawTail: string, as: Actor = 'app'): Promise<TailCache | undefined> {
  const tail = normalizeTail(rawTail);
  if (!tail) return undefined;
  const [squawks, chronics] = await Promise.all([
    loadSquawks(setup, { tail }, as),
    searchAll(chronicJql(setup, tail), chronicFields(setup), [], 1000, as),
  ]);
  if (!squawks.length && !chronics.length) {
    await kvs.delete(keyFor(tail));
    return undefined;
  }
  const cache = build(tail, squawks, chronics, setup);
  await kvs.set(keyFor(tail), cache);
  await writeIndex(cache);
  return cache;
}

/** Rebuild every aircraft's cache (after a load, reset or re-scan). */
export async function refreshAll(setup: SetupState, as: Actor = 'app'): Promise<number> {
  const [squawks, chronics] = await Promise.all([
    loadSquawks(setup, {}, as),
    searchAll(chronicJql(setup), chronicFields(setup), [], 2000, as),
  ]);
  const tails = new Map<string, Squawk[]>();
  for (const s of squawks) {
    if (!s.tail) continue;
    tails.set(s.tail, [...(tails.get(s.tail) ?? []), s]);
  }
  const existing = await listTailKeys();
  for (const key of existing) {
    if (!tails.has(key.slice(PREFIX.length))) await kvs.delete(key);
  }
  for (const [tail, list] of tails) {
    const own = chronics.filter((c) => normalizeTail(String(c.fields[setup.fieldIds.tail] ?? '')) === tail);
    const cache = build(tail, list, own, setup);
    await kvs.set(keyFor(tail), cache);
    await writeIndex(cache);
  }
  return tails.size;
}

export async function getTailCache(setup: SetupState, tail: string, as: Actor): Promise<{ cache?: TailCache; fresh: boolean }> {
  const stored = await kvs.get<TailCache>(keyFor(tail));
  if (stored && stored.version === VERSION) return { cache: stored, fresh: false };
  return { cache: await refreshTail(setup, tail, as), fresh: true };
}

const listTailKeys = () => listKeys(PREFIX);

async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany<TailCache>();
    keys.push(...page.results.map((r) => r.key));
    cursor = page.nextCursor;
  } while (cursor);
  return keys;
}

/** Every cached aircraft. Rebuilds from Jira (as `as`) if the cache is empty. */
export async function getFleet(setup: SetupState, as: Actor): Promise<TailCache[]> {
  const caches: TailCache[] = [];
  let cursor: string | undefined;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(PREFIX)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany<TailCache>();
    caches.push(...page.results.map((r) => r.value).filter((v) => v && v.version === VERSION));
    cursor = page.nextCursor;
  } while (cursor);
  if (caches.length) return caches.sort((a, b) => a.tail.localeCompare(b.tail));
  const count = await refreshAll(setup, as);
  return count ? getFleet(setup, as) : [];
}

export async function clearCache(): Promise<void> {
  for (const key of await listTailKeys()) await kvs.delete(key);
  for (const key of await listKeys(IX)) await kvs.delete(key);
}

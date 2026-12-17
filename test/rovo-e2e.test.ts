/**
 * Rovo actions end to end: the real action handlers, permission check, store and
 * cache code run against a configured setup and a seeded aircraft cache. Only the
 * platform edges are mocked: Forge storage (@forge/kvs) and the Jira calls made by
 * @forge/api (the authorize bulk permission check, asUser and asApp requests).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TailCache } from '../src/shared/types';

const store = new Map<string, unknown>();
const onJira = vi.fn();
const asUserRequest = vi.fn();
const asAppRequest = vi.fn();

vi.mock('@forge/kvs', () => ({
  WhereConditions: { beginsWith: (prefix: string) => prefix },
  kvs: {
    get: async (key: string) => store.get(key),
    set: async (key: string, value: unknown) => void store.set(key, value),
    delete: async (key: string) => void store.delete(key),
    batchSet: async (items: Array<{ key: string; value: unknown }>) => items.forEach((i) => store.set(i.key, i.value)),
    query: () => {
      let prefix = '';
      const q = {
        where: (_field: string, p: string) => ((prefix = p), q),
        limit: () => q,
        cursor: () => q,
        getMany: async () => ({
          results: [...store.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
          nextCursor: undefined,
        }),
      };
      return q;
    },
  },
}));

vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: asUserRequest }), asApp: () => ({ requestJira: asAppRequest }) },
  authorize: () => ({ onJira }),
  route: (s: TemplateStringsArray, ...v: unknown[]) => ({ value: s.reduce((o, x, i) => o + x + (i < v.length ? String(v[i]) : ''), '') }),
  assumeTrustedRoute: (p: string) => ({ value: p }),
}));

const rovo = await import('../src/backend/rovo');

const DAY = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
const inDays = (d: number) => new Date(Date.now() + d * DAY).toISOString().slice(0, 10);

const SETUP = {
  projectId: '10000',
  projectKey: 'TLOG',
  squawkTypeId: '1',
  chronicTypeId: '2',
  chronicIsParent: true,
  fieldIds: {},
};

const N403SB: TailCache = {
  version: 2,
  tail: 'N403SB',
  updatedAt: ago(0),
  squawks: [
    { key: 'TLOG-1', summary: 'HYD PRESS LO L SYS', ata: '29', reportedAt: ago(20), status: 'Done', statusCategory: 'done', correctiveAction: 'Replaced L hyd pressure switch. Ops check good.', chronicKey: 'TLOG-9' },
    { key: 'TLOG-2', summary: 'Left hydraulic pressure low light', ata: '29', reportedAt: ago(14), status: 'Done', statusCategory: 'done', correctiveAction: 'Replaced L hyd pressure switch. Ops check good.', chronicKey: 'TLOG-9' },
    { key: 'TLOG-3', summary: 'L hyd caution illuminated', ata: '29', reportedAt: ago(7), status: 'Done', statusCategory: 'done', correctiveAction: 'Cleaned and secured pressure switch connector.', chronicKey: 'TLOG-9' },
    { key: 'TLOG-4', summary: 'APU will not start on first attempt', ata: '49', reportedAt: ago(1), status: 'Open', statusCategory: 'new', deferralCategory: 'C', deferralDue: inDays(2) },
  ],
  chronics: [{ key: 'TLOG-9', summary: 'N403SB · ATA 29 · Left hydraulic pressure low', ata: '29', status: 'Open', statusCategory: 'new', members: ['TLOG-1', 'TLOG-2', 'TLOG-3'] }],
};

const actions = {
  findRepeatDefects: () => rovo.findRepeatDefects({ tailNumber: 'N403SB' }),
  getFixHistory: () => rovo.getFixHistory({ tailNumber: 'N403SB', ataChapter: '29' }),
  deferralsDueSoon: () => rovo.deferralsDueSoon({ days: 3 }),
  fleetHealthSummary: () => rovo.fleetHealthSummary(),
};

beforeEach(() => {
  store.clear();
  store.set('setup', SETUP);
  store.set('tail:N403SB', N403SB);
  onJira.mockReset();
  asUserRequest.mockReset();
  asAppRequest.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('Rovo actions with a configured setup', () => {
  it('answer from the Tech Log when the user can browse it', async () => {
    onJira.mockResolvedValue([{ permission: 'BROWSE_PROJECTS', projects: [10000] }]);

    const repeats: any = await actions.findRepeatDefects();
    expect(repeats.error).toBeUndefined();
    expect(repeats.chronicDefects.map((c: any) => c.key)).toEqual(['TLOG-9']);

    const history: any = await actions.getFixHistory();
    expect(history.error).toBeUndefined();
    expect(history.chronicDefect).toEqual({ key: 'TLOG-9', status: 'open' });
    expect(history.writeUps.map((w: any) => w.key)).toEqual(['TLOG-1', 'TLOG-2', 'TLOG-3']);

    const deferrals: any = await actions.deferralsDueSoon();
    expect(deferrals.error).toBeUndefined();
    expect(deferrals.deferrals.map((d: any) => d.key)).toEqual(['TLOG-4']);

    const health: any = await actions.fleetHealthSummary();
    expect(health.error).toBeUndefined();
    expect(health.aircraft).toBe(1);
    expect(health.openChronicDefects).toBe(1);

    // Each action checked the user's permission on the Tech Log project, and read nothing as the app.
    expect(onJira).toHaveBeenCalledTimes(4);
    expect(onJira).toHaveBeenCalledWith([{ permissions: ['BROWSE_PROJECTS'], projects: [10000] }]);
    expect(asAppRequest).not.toHaveBeenCalled();
  });

  it('say the user has no access, and share nothing, when they cannot browse it', async () => {
    onJira.mockResolvedValue([{ permission: 'BROWSE_PROJECTS', projects: [] }]);
    for (const run of Object.values(actions)) {
      const out = await run();
      expect(out).toEqual({ error: rovo.NO_ACCESS_MESSAGE });
    }
    expect(onJira).toHaveBeenCalledTimes(4);
  });

  it('ask the user to allow access when they have not granted it yet', async () => {
    const needsAuth = Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });
    onJira.mockRejectedValue(needsAuth);
    for (const run of Object.values(actions)) {
      expect(await run()).toEqual({ error: rovo.CONSENT_MESSAGE });
    }
  });

  it('rebuild an empty cache as the user, not the app', async () => {
    store.delete('tail:N403SB');
    onJira.mockResolvedValue([{ permission: 'BROWSE_PROJECTS', projects: [10000] }]);
    asUserRequest.mockResolvedValue({ ok: true, status: 200, text: async () => JSON.stringify({ issues: [] }) });
    const out: any = await actions.fleetHealthSummary();
    expect(out.error).toMatch(/no write-ups yet/i);
    expect(asUserRequest).toHaveBeenCalled();
    expect(asUserRequest.mock.calls.every(([r]) => r.value === '/rest/api/3/search/jql')).toBe(true);
    expect(asAppRequest).not.toHaveBeenCalled();
  });
});

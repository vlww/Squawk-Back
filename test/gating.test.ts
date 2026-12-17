import { beforeEach, describe, expect, it, vi } from 'vitest';

const authz = { canBrowseProject: vi.fn(), isJiraAdmin: vi.fn() };
const store = {
  getSetup: vi.fn(),
  getJob: vi.fn(),
  getConfig: vi.fn(),
  saveConfig: vi.fn(),
  saveJob: vi.fn(),
  updateJob: vi.fn(),
};
const getTrail = vi.fn();
const getFleetView = vi.fn();
const setupChecks = vi.fn();
const getFleet = vi.fn();
const jiraAsUser = vi.fn();
const needsAuth = () => Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });
const push = vi.fn();

vi.mock('@forge/events', () => ({ Queue: class { push = push; } }));
vi.mock('../src/backend/authz', () => authz);
vi.mock('../src/backend/store', () => store);
vi.mock('../src/backend/trail', () => ({ getTrail }));
vi.mock('../src/backend/reliability', () => ({ getFleetView }));
vi.mock('../src/backend/checks', () => ({ setupChecks }));
vi.mock('../src/backend/cache', () => ({ getFleet }));
vi.mock('../src/backend/jira', () => ({ jiraAsUser, isNeedsAuth: (e: any) => e?.name === 'NEEDS_AUTHENTICATION_ERR' }));

const r = await import('../src/resolvers');
const rovo = await import('../src/backend/rovo');

const SETUP = { projectId: '10000', projectKey: 'TLOG', squawkTypeId: '1', chronicTypeId: '2' };
const issueContext = { extension: { issue: { key: 'TLOG-1' }, project: { id: '10000', key: 'TLOG' } } };
const adminContext = { moduleKey: 'squawk-admin', accountId: 'a1' };

beforeEach(() => {
  vi.clearAllMocks();
  store.getSetup.mockResolvedValue(SETUP);
  store.getJob.mockResolvedValue(undefined);
  store.getConfig.mockResolvedValue({ threshold: 0.4, windowDays: 30, minOccurrences: 2 });
  getTrail.mockResolvedValue({ mode: 'squawk' });
  getFleetView.mockResolvedValue({ mode: 'ready' });
  setupChecks.mockResolvedValue([{ id: 'project', state: 'ok' }]);
  getFleet.mockResolvedValue([]);
  jiraAsUser.mockResolvedValue({ count: 3 });
});

describe('getTrail', () => {
  it('returns the trail when the user can browse the issue project', async () => {
    authz.canBrowseProject.mockResolvedValue(true);
    expect(await r.trailResolver(issueContext)).toEqual({ mode: 'squawk' });
    expect(authz.canBrowseProject).toHaveBeenCalledWith('10000');
  });

  it('returns no-access without reading data otherwise', async () => {
    authz.canBrowseProject.mockResolvedValue(false);
    expect(await r.trailResolver(issueContext)).toEqual({ mode: 'no-access' });
    expect(getTrail).not.toHaveBeenCalled();
  });

  it('falls back to the stored Tech Log project', async () => {
    authz.canBrowseProject.mockResolvedValue(true);
    await r.trailResolver({ extension: { issue: { key: 'TLOG-1' } } });
    expect(authz.canBrowseProject).toHaveBeenCalledWith('10000');
  });
});

describe('getFleetView and home setup checks', () => {
  it('returns the fleet for Tech Log browsers', async () => {
    authz.canBrowseProject.mockResolvedValue(true);
    expect(await r.fleetViewResolver()).toEqual({ mode: 'ready' });
  });

  it('returns no-access without reading data otherwise', async () => {
    authz.canBrowseProject.mockResolvedValue(false);
    expect(await r.fleetViewResolver()).toEqual({ mode: 'no-access' });
    expect(getFleetView).not.toHaveBeenCalled();
    expect(await r.setupChecksResolver()).toEqual({ noAccess: true });
    expect(setupChecks).not.toHaveBeenCalled();
  });

  it('needs a Jira admin for setup checks before setup', async () => {
    store.getSetup.mockResolvedValue(undefined);
    authz.isJiraAdmin.mockResolvedValue(false);
    expect(await r.setupChecksResolver()).toEqual({ noAccess: true });
    authz.isJiraAdmin.mockResolvedValue(true);
    expect((await r.setupChecksResolver()).checks).toHaveLength(1);
  });
});

describe('admin resolvers', () => {
  it('refuse non-admins on the admin page', async () => {
    authz.isJiraAdmin.mockResolvedValue(false);
    expect(await r.statusResolver(adminContext)).toMatchObject({ noAccess: true });
    expect(await r.startJobResolver({ kind: 'load' }, adminContext)).toMatchObject({ ok: false });
    expect(await r.saveConfigResolver({ threshold: 0.5, windowDays: 30, minOccurrences: 2 }, adminContext)).toMatchObject({ ok: false });
    expect(store.getSetup).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(store.saveConfig).not.toHaveBeenCalled();
  });

  it('refuse admins calling from another module', async () => {
    authz.isJiraAdmin.mockResolvedValue(true);
    const ctx = { moduleKey: 'fleet-reliability' };
    expect(await r.statusResolver(ctx)).toMatchObject({ noAccess: true });
    expect(await r.startJobResolver({ kind: 'load' }, ctx)).toMatchObject({ ok: false });
    expect(await r.saveConfigResolver({}, ctx)).toMatchObject({ ok: false });
    expect(push).not.toHaveBeenCalled();
  });

  it('work for Jira admins on the admin page', async () => {
    authz.isJiraAdmin.mockResolvedValue(true);
    const status = await r.statusResolver(adminContext);
    expect(status).toMatchObject({ counts: { squawks: 3, chronic: 3 }, project: { key: 'TLOG' } });
    // Counts are read as the admin, not the app.
    expect(jiraAsUser.mock.calls[0].slice(0, 2)).toEqual(['POST', expect.objectContaining({ value: '/rest/api/3/search/approximate-count' })]);
    expect(await r.startJobResolver({ kind: 'load' }, adminContext)).toEqual({ ok: true });
    expect(push).toHaveBeenCalledWith({ body: { kind: 'load', accountId: 'a1' } });
    expect(await r.saveConfigResolver({ threshold: 0.5, windowDays: 30, minOccurrences: 2 }, adminContext)).toEqual({ ok: true });
  });
});

describe('Rovo actions', () => {
  const actions = [
    () => rovo.findRepeatDefects({ tailNumber: 'N403SB' }),
    () => rovo.getFixHistory({ ataChapter: '29', tailNumber: 'N403SB' }),
    () => rovo.deferralsDueSoon({ days: 3 }),
    () => rovo.fleetHealthSummary(),
  ];

  it('tell users without Tech Log access and read nothing', async () => {
    authz.canBrowseProject.mockResolvedValue(false);
    for (const run of actions) expect(await run()).toEqual({ error: rovo.NO_ACCESS_MESSAGE });
    expect(getFleet).not.toHaveBeenCalled();
  });

  it('read the tech log for users with access', async () => {
    authz.canBrowseProject.mockResolvedValue(true);
    for (const run of actions) expect(await run()).not.toEqual({ error: rovo.NO_ACCESS_MESSAGE });
    expect(getFleet).toHaveBeenCalledTimes(actions.length);
    expect(getFleet.mock.calls.every(([, as]) => as === 'user')).toBe(true);
    expect(authz.canBrowseProject).toHaveBeenCalledWith('10000');
  });
});

describe('user consent', () => {
  it('lets Forge show "Allow access" from every resolver', async () => {
    authz.canBrowseProject.mockRejectedValue(needsAuth());
    authz.isJiraAdmin.mockRejectedValue(needsAuth());
    await expect(r.trailResolver(issueContext)).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(r.fleetViewResolver()).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(r.setupChecksResolver()).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(r.statusResolver(adminContext)).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
  });

  it('rethrows a consent error from the admin counts', async () => {
    authz.isJiraAdmin.mockResolvedValue(true);
    jiraAsUser.mockRejectedValue(needsAuth());
    await expect(r.statusResolver(adminContext)).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestJira = vi.fn();
const onJira = vi.fn();

vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira }) },
  authorize: () => ({ onJira }),
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

const { canBrowseProject, isJiraAdmin } = await import('../src/backend/authz');

const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });
const perm = (name: string, have: boolean) => ({ permissions: { [name]: { havePermission: have } } });

beforeEach(() => {
  requestJira.mockReset();
  onJira.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('canBrowseProject', () => {
  it('uses the Forge authorize API for project ids', async () => {
    onJira.mockResolvedValue([{ permission: 'BROWSE_PROJECTS', projects: [10000] }]);
    expect(await canBrowseProject('10000')).toBe(true);
    expect(onJira).toHaveBeenCalledWith([{ permissions: ['BROWSE_PROJECTS'], projects: [10000] }]);
    expect(requestJira).not.toHaveBeenCalled();
  });

  it('denies when the project is not in the allowed list', async () => {
    onJira.mockResolvedValue([{ permission: 'BROWSE_PROJECTS', projects: [] }]);
    expect(await canBrowseProject(10000)).toBe(false);
  });

  it('checks project keys as the user with mypermissions', async () => {
    requestJira.mockResolvedValue(reply(perm('BROWSE_PROJECTS', true)));
    expect(await canBrowseProject('TLOG')).toBe(true);
    expect(requestJira.mock.calls[0][0]).toBe('/rest/api/3/mypermissions?projectKey=TLOG&permissions=BROWSE_PROJECTS');
  });

  it('denies when Jira says no', async () => {
    requestJira.mockResolvedValue(reply(perm('BROWSE_PROJECTS', false)));
    expect(await canBrowseProject('TLOG')).toBe(false);
  });

  it('fails closed on errors, bad responses and missing projects', async () => {
    requestJira.mockResolvedValue(reply({}, false));
    expect(await canBrowseProject('TLOG')).toBe(false);
    onJira.mockRejectedValue(new Error('boom'));
    expect(await canBrowseProject('10000')).toBe(false);
    expect(await canBrowseProject(undefined)).toBe(false);
    expect(await canBrowseProject('')).toBe(false);
  });
});

describe('isJiraAdmin', () => {
  it('reads the ADMINISTER global permission as the user', async () => {
    requestJira.mockResolvedValue(reply(perm('ADMINISTER', true)));
    expect(await isJiraAdmin()).toBe(true);
    expect(requestJira.mock.calls[0][0]).toBe('/rest/api/3/mypermissions?permissions=ADMINISTER');
  });

  it('denies non-admins and fails closed', async () => {
    requestJira.mockResolvedValue(reply(perm('ADMINISTER', false)));
    expect(await isJiraAdmin()).toBe(false);
    requestJira.mockRejectedValue(new Error('boom'));
    expect(await isJiraAdmin()).toBe(false);
  });
});

describe('consent', () => {
  const needsAuth = () => Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });
  it('rethrows a missing user consent instead of denying', async () => {
    onJira.mockRejectedValue(needsAuth());
    await expect(canBrowseProject('10000')).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
    requestJira.mockRejectedValue(needsAuth());
    await expect(canBrowseProject('TLOG')).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(isJiraAdmin()).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const asUserRequest = vi.fn();
const asAppRequest = vi.fn();

vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: asUserRequest }), asApp: () => ({ requestJira: asAppRequest }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => ({
    value: s.reduce((o, x, i) => o + x + (i < v.length ? encodeURIComponent(String(v[i])) : ''), ''),
  }),
  assumeTrustedRoute: (p: string) => ({ value: p }),
}));

const { isNeedsAuth, jiraAsUser, searchAll, JiraError } = await import('../src/backend/jira');
const { route } = await import('@forge/api');

const ok = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });

beforeEach(() => {
  asUserRequest.mockReset();
  asAppRequest.mockReset();
});

describe('jiraAsUser', () => {
  it('calls Jira as the user with a route', async () => {
    asUserRequest.mockResolvedValue(ok({ key: 'TLOG-1' }));
    expect(await jiraAsUser('GET', route`/rest/api/3/issue/${'TLOG-1'}`)).toEqual({ key: 'TLOG-1' });
    expect(asUserRequest.mock.calls[0][0]).toEqual({ value: '/rest/api/3/issue/TLOG-1' });
    expect(asAppRequest).not.toHaveBeenCalled();
  });

  it('throws JiraError on failures and passes consent errors through', async () => {
    asUserRequest.mockResolvedValue({ ok: false, status: 404, text: async () => 'gone' });
    await expect(jiraAsUser('GET', route`/rest/api/3/project/${'X'}`)).rejects.toBeInstanceOf(JiraError);
    const consent = Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });
    asUserRequest.mockRejectedValue(consent);
    const err = await jiraAsUser('GET', route`/rest/api/3/field`).catch((e) => e);
    expect(isNeedsAuth(err)).toBe(true);
    expect(isNeedsAuth(new Error('other'))).toBe(false);
  });
});

describe('searchAll', () => {
  it('searches as the user when asked', async () => {
    asUserRequest.mockResolvedValue(ok({ issues: [{ key: 'A' }] }));
    expect(await searchAll('project = 1', ['summary'], [], 100, 'user')).toEqual([{ key: 'A' }]);
    expect(asUserRequest).toHaveBeenCalledTimes(1);
    expect(asAppRequest).not.toHaveBeenCalled();
  });

  it('searches as the app by default (triggers and jobs)', async () => {
    asAppRequest.mockResolvedValue(ok({ issues: [{ key: 'B' }] }));
    expect(await searchAll('project = 1', ['summary'])).toEqual([{ key: 'B' }]);
    expect(asUserRequest).not.toHaveBeenCalled();
  });
});

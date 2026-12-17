/**
 * Permission checks for the user who invoked a resolver or Rovo action.
 *
 * Every user-invoked entry point confirms the current user may see Tech Log data
 * before reading it, including data served from the app's Forge storage cache.
 * Checks run as the user and fail closed: any error means no access, except a
 * missing user consent, which is rethrown so Forge can show "Allow access".
 * Both checks use only the read:jira-work scope the app already has.
 */
import api, { authorize, route } from '@forge/api';
import { isNeedsAuth } from './jira';

const BROWSE = 'BROWSE_PROJECTS';

/** Can the current user browse this project? Accepts a numeric project id or a project key. */
export async function canBrowseProject(projectKeyOrId: string | number | undefined | null): Promise<boolean> {
  const ref = projectKeyOrId === undefined || projectKeyOrId === null ? '' : String(projectKeyOrId).trim();
  if (!ref) return false;
  try {
    if (/^\d+$/.test(ref)) {
      // Forge authorize API: bulk permission check as the invoking user (project ids only).
      const result = await authorize().onJira([{ permissions: [BROWSE], projects: [Number(ref)] }]);
      const allowed = result.find((p) => p.permission === BROWSE)?.projects ?? [];
      return allowed.map(String).includes(ref);
    }
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/mypermissions?projectKey=${ref}&permissions=${BROWSE}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.permissions?.[BROWSE]?.havePermission === true;
  } catch (e) {
    if (isNeedsAuth(e)) throw e;
    console.warn('Browse permission check failed', String(e));
    return false;
  }
}

/** Does the current user hold the Jira "Administer Jira" global permission? */
export async function isJiraAdmin(): Promise<boolean> {
  try {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/mypermissions?permissions=${'ADMINISTER'}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.permissions?.ADMINISTER?.havePermission === true;
  } catch (e) {
    if (isNeedsAuth(e)) throw e;
    console.warn('Admin permission check failed', String(e));
    return false;
  }
}

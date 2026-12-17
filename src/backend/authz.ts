/**
 * Permission checks for the user who invoked a resolver or Rovo action.
 *
 * The app reads Jira and Forge storage as itself (asApp), so every
 * user-invoked entry point must first confirm the current user is allowed to
 * see that data. Checks run as the user and fail closed: any error means no access.
 * Both checks use only the read:jira-work scope the app already has.
 */
import api, { authorize, route } from '@forge/api';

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
    console.warn('Admin permission check failed', String(e));
    return false;
  }
}

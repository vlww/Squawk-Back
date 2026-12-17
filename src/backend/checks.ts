/**
 * Setup checklist for the admin page and home Setup tab. Each check is read-only,
 * runs as the current user, and fails soft: a check that cannot run reports
 * "unknown" rather than an error (except a missing user consent, which is rethrown).
 */
import { CHRONIC_TYPE, FIELD_KEYS, SQUAWK_TYPE } from './constants';
import { route } from '@forge/api';
import { isNeedsAuth, jiraAsUser, JiraError } from './jira';
import { findFieldIds } from './setup';
import type { SetupState } from './store';

export type CheckState = 'ok' | 'todo' | 'waiting' | 'unknown';
export interface Check {
  id: 'project' | 'fields' | 'types' | 'data' | 'agent';
  label: string;
  state: CheckState;
  detail: string;
}

async function soft<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    // Let Forge show its "Allow access" prompt when the user hasn't granted access yet.
    if (isNeedsAuth(e)) throw e;
    console.warn('check failed', String(e));
    return undefined;
  }
}

/** The Tech Log project as the current user sees it; undefined if it doesn't exist or they can't see it. */
async function projectAsUser(key: string): Promise<any> {
  try {
    return await jiraAsUser<any>('GET', route`/rest/api/3/project/${key}`);
  } catch (e) {
    if (e instanceof JiraError && e.status === 404) return undefined;
    throw e;
  }
}

/** Read-only checks, made as the current user (admin page and the home Setup tab). */
export async function setupChecks(setup: SetupState | undefined, squawks: number | undefined): Promise<Check[]> {
  const total = Object.keys(FIELD_KEYS).length;
  const [project, fieldsOk, types] = await Promise.all([
    setup ? soft(() => projectAsUser(setup.projectKey)) : undefined,
    soft(async () => (findFieldIds(await jiraAsUser<any[]>('GET', route`/rest/api/3/field`)), true)).then((v) => v ?? false),
    soft(() => jiraAsUser<any[]>('GET', route`/rest/api/3/issuetype`)),
  ]);
  const typeNames = new Set((types ?? []).filter((t) => !t.scope).map((t) => t.name));
  const typesOk = typeNames.has(SQUAWK_TYPE) && typeNames.has(CHRONIC_TYPE);

  return [
    {
      id: 'project',
      label: 'Tech Log project',
      state: project ? 'ok' : 'todo',
      detail: project ? `${project.name} (${project.key})` : 'Created when you load the sample fleet.',
    },
    {
      id: 'fields',
      label: 'Squawk fields',
      state: fieldsOk ? 'ok' : setup ? 'unknown' : 'waiting',
      detail: fieldsOk
        ? `All ${total} fields: tail, ATA chapter, station, MEL category, due date, reported date, corrective action`
        : 'Jira publishes app fields a minute or two after install. Loading waits for them automatically.',
    },
    {
      id: 'types',
      label: 'Work types',
      state: types === undefined ? 'unknown' : typesOk ? 'ok' : 'todo',
      detail: typesOk ? `${SQUAWK_TYPE} and ${CHRONIC_TYPE}, with icons` : 'Created when you load the sample fleet.',
    },
    {
      id: 'data',
      label: 'Write-ups',
      state: squawks === undefined ? (setup ? 'unknown' : 'todo') : squawks > 0 ? 'ok' : 'todo',
      detail: squawks ? `${squawks} write-ups in the Tech Log` : 'No write-ups yet. Load the sample fleet to try it out.',
    },
    {
      id: 'agent',
      label: 'Squawk Box agent',
      state: 'ok',
      detail: 'Installed with the app. Open Rovo Chat and pick Squawk Box (needs Rovo on this site).',
    },
  ];
}

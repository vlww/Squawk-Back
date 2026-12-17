/*
 * Setup runs only inside the background job queue, after a Jira admin starts it from the
 * admin page. It uses app-level Jira access (jira() / asApp) because no user is present
 * there and creating the project, fields, work types, schemes and link type needs admin rights.
 */
import {
  CHRONIC_TYPE,
  FALLBACK_PROJECT_KEY,
  FIELD_KEYS,
  LINK_TYPE,
  PROJECT_KEY,
  PROJECT_NAME,
  FALLBACK_PROJECT_NAME,
  SQUAWK_TYPE,
  type FieldIds,
  type FieldName,
} from './constants';
import api, { assumeTrustedRoute, getAppContext } from '@forge/api';
import { CHRONIC_TYPE_PNG, ICON_VERSION, SQUAWK_TYPE_PNG } from './avatars';
import { enc, jira, JiraError, jiraOptional } from './jira';
import { getSetup, saveSetup, type SetupState } from './store';

/**
 * Make sure everything the app needs exists on this site.
 * Safe to run any number of times: each step finds before it creates.
 */
export async function ensureSetup(leadAccountId: string, onWait?: (attempt: number) => Promise<void>): Promise<SetupState> {
  const fieldIds = await waitForFieldIds(onWait);
  const squawkType = await ensureIssueType(SQUAWK_TYPE, 'A defect write-up from the tech log (pilot or maintenance).', 0);
  const chronicType = await ensureChronicType();
  await ensureLinkType();
  const project = await ensureProject(leadAccountId);
  await ensureIssueTypeScheme(project.id, squawkType.id, chronicType.id);
  await ensureFieldsOnScreens(project.id, project.key, Object.values(fieldIds));

  const previous = await getSetup();
  const iconsFor = previous?.iconsFor ?? {};
  await ensureTypeIcon(squawkType, SQUAWK_TYPE_PNG, iconsFor);
  await ensureTypeIcon(chronicType, CHRONIC_TYPE_PNG, iconsFor);
  await ensureProjectBranding(project, iconsFor);
  const state: SetupState = {
    ...previous,
    iconsFor,
    projectId: project.id,
    projectKey: project.key,
    squawkTypeId: squawkType.id,
    chronicTypeId: chronicType.id,
    chronicIsParent: Number(chronicType.hierarchyLevel) > 0,
    fieldIds,
  };
  await saveSetup(state);
  return state;
}

/** Find the ids Jira gave our Forge custom fields (customfield_NNNNN). */
export async function resolveFieldIds(): Promise<FieldIds> {
  // App-level access: called from the setup job (no user present) to find the app's own fields.
  return findFieldIds(await jira<any[]>('GET', '/rest/api/3/field'));
}

/**
 * Right after install Jira can take a minute or two before the app can see
 * its own custom fields. Poll (and try the field search API) before giving up.
 */
export async function waitForFieldIds(onWait?: (attempt: number) => Promise<void>, maxWaitMs = 240_000): Promise<FieldIds> {
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      return await resolveFieldIds();
    } catch (e) {
      try {
        const all: any[] = [];
        for (const name of ['Tail Number', 'ATA Chapter', 'Station', 'Deferral Category', 'Deferral Due Date', 'Reported Date', 'Corrective Action']) {
          const r = await jira<{ values: any[] }>('GET', `/rest/api/3/field/search?type=custom&maxResults=50&expand=key&query=${enc(name)}`);
          all.push(...(r.values ?? []));
        }
        return findFieldIds(all);
      } catch {
        // fall through to wait
      }
      if (Date.now() - started > maxWaitMs) throw e;
      if (onWait) await onWait(attempt);
      await new Promise((r) => setTimeout(r, 15_000));
    }
  }
}

export function findFieldIds(fields: any[]): FieldIds {
  // Several environments of the app (development, production) can be
  // installed on one site; each owns its own copy of the fields.
  let env = '';
  let envId = '';
  try {
    const ctx = getAppContext();
    env = String(ctx.environmentType ?? '').toUpperCase();
    envId = String(ctx.environmentAri ?? '').split('/').pop() ?? '';
  } catch {
    // not available in tests
  }
  const ids: Partial<FieldIds> = {};
  for (const [name, key] of Object.entries(FIELD_KEYS) as Array<[FieldName, string]>) {
    const candidates = fields.filter(
      (f) =>
        (typeof f.schema?.custom === 'string' && f.schema.custom.endsWith(`/static/${key}`)) ||
        (typeof f.key === 'string' && f.key.endsWith(`__${key}`)),
    );
    const match =
      candidates.find((f) => envId && String(f.schema?.custom ?? '').includes(`/${envId}/static/`)) ??
      candidates.find((f) => env && String(f.key ?? '').includes(`__${env}__`)) ??
      candidates[0];
    if (!match) {
      const ours = fields.filter((f) => String(f.key ?? '').includes('__') || String(f.schema?.custom ?? '').includes('extension/'));
      console.warn(`Field ${key} not found among ${fields.length} fields; app fields seen:`, JSON.stringify(ours.map((f) => [f.id, f.key, f.schema?.custom])));
      throw new Error(`Custom field "${key}" is not available yet. Wait a minute after installing and try again.`);
    }
    ids[name] = match.id;
  }
  return ids as FieldIds;
}

async function findIssueType(name: string): Promise<any | undefined> {
  const types = await jira<any[]>('GET', '/rest/api/3/issuetype');
  // global (company-managed) types only; team-managed types carry a scope
  return types.find((t) => t.name === name && !t.scope);
}

async function ensureIssueType(name: string, description: string, hierarchyLevel: number): Promise<any> {
  const existing = await findIssueType(name);
  if (existing) return existing;
  return jira('POST', '/rest/api/3/issuetype', { name, description, hierarchyLevel });
}

/**
 * Chronic Defect should be a parent of Squawks (epic level). Where the site
 * does not allow a new epic-level type we fall back to a standard type and
 * connect write-ups with links only.
 */
async function ensureChronicType(): Promise<any> {
  const existing = await findIssueType(CHRONIC_TYPE);
  if (existing) return existing;
  const description = 'A repeat defect: the same fault written up more than once on the same aircraft.';
  try {
    return await jira('POST', '/rest/api/3/issuetype', { name: CHRONIC_TYPE, description, hierarchyLevel: 1 });
  } catch (e) {
    console.warn('Epic-level Chronic Defect type not allowed, using a standard type', String(e));
    return jira('POST', '/rest/api/3/issuetype', { name: CHRONIC_TYPE, description, hierarchyLevel: 0 });
  }
}

/**
 * Give a work type our icon, once per type id. Cosmetic: a failure here is
 * logged and never blocks setup.
 */
async function ensureTypeIcon(type: any, pngBase64: string, done: Record<string, number>): Promise<void> {
  const id = String(type.id);
  const doneKey = `${id}:v${ICON_VERSION}`;
  if (done[doneKey]) return;
  try {
    // App-level access: runs in the setup job (no user present) and changing work type icons needs admin rights.
    const res = await api
      .asApp()
      .requestJira(assumeTrustedRoute(`/rest/api/3/universal_avatar/type/issuetype/owner/${enc(id)}?x=0&y=0&size=128`), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'image/png', 'X-Atlassian-Token': 'no-check' },
        body: Buffer.from(pngBase64, 'base64') as any,
      });
    const text = await res.text();
    if (!res.ok) throw new Error(`avatar upload ${res.status}: ${text.slice(0, 200)}`);
    const avatarId = Number(JSON.parse(text).id);
    await jira('PUT', `/rest/api/3/issuetype/${enc(id)}`, { avatarId });
    done[doneKey] = avatarId;
  } catch (e) {
    console.warn('Could not set work type icon', id, String(e));
  }
}

export const PROJECT_DESCRIPTION =
  'Aircraft defect write-ups (squawks), checked for repeats by Squawk Back. Open the Squawk Back tab in this space.';

/**
 * Make the Tech Log recognizably part of Squawk Back: eagle icon and a
 * one-line description. Cosmetic: failures are logged, never block setup.
 */
async function ensureProjectBranding(project: { id: string; key: string }, done: Record<string, number>): Promise<void> {
  try {
    const current = await jira<any>('GET', `/rest/api/3/project/${enc(project.key)}`);
    if (current?.description !== PROJECT_DESCRIPTION) {
      await jira('PUT', `/rest/api/3/project/${enc(project.key)}`, { description: PROJECT_DESCRIPTION });
    }
  } catch (e) {
    console.warn('Could not set project description', String(e));
  }
  const doneKey = `project:${project.id}:v${ICON_VERSION}`;
  if (done[doneKey]) return;
  try {
    // App-level access: runs in the setup job (no user present) and changing the project avatar needs project admin rights.
    const res = await api
      .asApp()
      .requestJira(assumeTrustedRoute(`/rest/api/3/project/${enc(project.key)}/avatar2?x=0&y=0&size=128`), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'image/png', 'X-Atlassian-Token': 'no-check' },
        body: Buffer.from(SQUAWK_TYPE_PNG, 'base64') as any,
      });
    const text = await res.text();
    if (!res.ok) throw new Error(`project avatar upload ${res.status}: ${text.slice(0, 200)}`);
    const id = String(JSON.parse(text).id);
    await jira('PUT', `/rest/api/3/project/${enc(project.key)}/avatar`, { id });
    done[doneKey] = Number(id);
  } catch (e) {
    console.warn('Could not set project icon', String(e));
  }
}

async function ensureLinkType(): Promise<void> {
  const { issueLinkTypes } = await jira<{ issueLinkTypes: any[] }>('GET', '/rest/api/3/issueLinkType');
  if (issueLinkTypes.some((t) => t.name === LINK_TYPE.name)) return;
  await jira('POST', '/rest/api/3/issueLinkType', LINK_TYPE);
}

async function ensureProject(leadAccountId: string): Promise<{ id: string; key: string }> {
  const names = [PROJECT_NAME, FALLBACK_PROJECT_NAME];
  for (const [i, key] of [PROJECT_KEY, FALLBACK_PROJECT_KEY].entries()) {
    const existing = await jiraOptional('GET', `/rest/api/3/project/${enc(key)}`);
    if (existing && names.includes(existing.name)) return { id: String(existing.id), key: existing.key };
    if (existing) continue; // key taken by someone else's project
    let created: any;
    try {
      created = await jira('POST', '/rest/api/3/project', {
      key,
      name: PROJECT_NAME,
      description: PROJECT_DESCRIPTION,
      leadAccountId,
      projectTypeKey: 'software',
      projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
      assigneeType: 'UNASSIGNED',
      });
    } catch (e) {
      // e.g. the key still belongs to a project in the trash
      if (e instanceof JiraError && e.status === 400) {
        console.warn(`Could not create project ${key}, trying the next key`, e.body.slice(0, 300));
        continue;
      }
      throw e;
    }
    return { id: String(created.id), key: created.key };
  }
  throw new Error(`Project keys ${PROJECT_KEY} and ${FALLBACK_PROJECT_KEY} are both in use by other projects.`);
}

/** Give the project an issue type scheme with exactly Squawk + Chronic Defect. */
async function ensureIssueTypeScheme(projectId: string, squawkTypeId: string, chronicTypeId: string): Promise<void> {
  const current = await jira('GET', `/rest/api/3/issuetypescheme/project?projectId=${enc(projectId)}`);
  const schemeId: string | undefined = current.values?.[0]?.issueTypeScheme?.id;
  if (schemeId) {
    const items = await jira('GET', `/rest/api/3/issuetypescheme/mapping?issueTypeSchemeId=${enc(schemeId)}&maxResults=100`);
    const typeIds = new Set((items.values ?? []).map((v: any) => String(v.issueTypeId)));
    if (typeIds.has(squawkTypeId) && typeIds.has(chronicTypeId)) return;
  }

  const name = 'Squawk Back: Tech Log';
  const schemes = await jira('GET', `/rest/api/3/issuetypescheme?maxResults=50&queryString=${enc(name)}`);
  let targetId: string | undefined = (schemes.values ?? []).find((s: any) => s.name === name)?.id;
  if (!targetId) {
    const created = await jira('POST', '/rest/api/3/issuetypescheme', {
      name,
      description: 'Issue types for the Squawk Back tech log.',
      defaultIssueTypeId: squawkTypeId,
      issueTypeIds: [squawkTypeId, chronicTypeId],
    });
    targetId = String(created.issueTypeSchemeId);
  }
  await jira('PUT', '/rest/api/3/issuetypescheme/project', { issueTypeSchemeId: targetId, projectId });
}

/**
 * Add our fields to the project's own screens. Only screens named after the
 * project are touched, so other projects on the site are left alone.
 */
async function ensureFieldsOnScreens(projectId: string, projectKey: string, fieldIds: string[]): Promise<void> {
  const screenIds = await projectScreenIds(projectId);
  for (const screenId of screenIds) {
    const screen = await jiraOptional('GET', `/rest/api/3/screens?id=${enc(screenId)}`);
    const name: string = screen?.values?.[0]?.name ?? '';
    if (!name.startsWith(`${projectKey}:`)) continue;

    const tabs = await jira<any[]>('GET', `/rest/api/3/screens/${enc(screenId)}/tabs`);
    if (!tabs.length) continue;
    const tabId = tabs[0].id;
    const present = new Set<string>();
    for (const tab of tabs) {
      const fields = await jira<any[]>('GET', `/rest/api/3/screens/${enc(screenId)}/tabs/${enc(tab.id)}/fields`);
      fields.forEach((f) => present.add(f.id));
    }
    for (const fieldId of fieldIds) {
      if (present.has(fieldId)) continue;
      try {
        await jira('POST', `/rest/api/3/screens/${enc(screenId)}/tabs/${enc(tabId)}/fields`, { fieldId });
      } catch (e) {
        if (!(e instanceof JiraError && e.status === 400)) throw e; // 400: already on screen
      }
    }
  }
}

async function projectScreenIds(projectId: string): Promise<string[]> {
  const itss = await jira('GET', `/rest/api/3/issuetypescreenscheme/project?projectId=${enc(projectId)}`);
  const itssId = itss.values?.[0]?.issueTypeScreenScheme?.id;
  if (!itssId) return [];
  const mapping = await jira('GET', `/rest/api/3/issuetypescreenscheme/mapping?issueTypeScreenSchemeId=${enc(itssId)}`);
  const screenSchemeIds: string[] = [...new Set<string>((mapping.values ?? []).map((m: any) => String(m.screenSchemeId)))];
  const screens = new Set<string>();
  for (const id of screenSchemeIds) {
    const ss = await jira('GET', `/rest/api/3/screenscheme?id=${enc(id)}`);
    for (const s of ss.values ?? []) {
      for (const screenId of Object.values(s.screens ?? {})) screens.add(String(screenId));
    }
  }
  return [...screens];
}

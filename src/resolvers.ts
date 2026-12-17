/**
 * Resolver bodies for the Custom UI and UI Kit modules (wired up in index.ts).
 *
 * Every Jira read here runs as the invoking user (jiraAsUser / searchAll 'user').
 * Each resolver also checks the user's own Jira permissions first (backend/authz),
 * because some answers come from the app's Forge storage cache, and returns a
 * clean "no access" state when the check fails:
 *  - Trail and fleet views: the user must be able to browse the Tech Log project.
 *  - Admin status, jobs and settings: admin page only, and the user must be a Jira admin.
 */
import { Queue } from '@forge/events';
import type { DetectionConfig } from './engine';
import { PROJECT_NAME } from './backend/constants';
import { route } from '@forge/api';
import { isNeedsAuth, jiraAsUser } from './backend/jira';
import { canBrowseProject, isJiraAdmin } from './backend/authz';
import { getConfig, getJob, getSetup, saveConfig, saveJob, type JobKind } from './backend/store';
import { getTrail } from './backend/trail';
import { getFleetView } from './backend/reliability';
import { setupChecks } from './backend/checks';
import type { Trail } from './shared/types';
import type { FleetView } from './backend/reliability';

const jobs = new Queue({ key: 'squawk-back-jobs' });
const STALE_JOB_MS = 16 * 60 * 1000;
const ADMIN_MODULE = 'squawk-admin';

export const NO_ADMIN = 'Only a Jira admin can do this, from the Squawk Back admin page.';

/** Jobs, settings and the full status only come from the admin page, for Jira admins. */
async function adminAllowed(context: any): Promise<boolean> {
  if (String(context?.moduleKey ?? '') !== ADMIN_MODULE) return false;
  return isJiraAdmin();
}

/* ---------- Issue panel and sidebar ---------- */

export async function trailResolver(context: any): Promise<Trail> {
  const key = context?.extension?.issue?.key;
  if (!key) return { mode: 'other' };
  const project = context?.extension?.project;
  const ref = project?.id ?? project?.key ?? (await getSetup())?.projectId;
  if (!ref) return { mode: 'not-ready' };
  if (!(await canBrowseProject(ref))) return { mode: 'no-access' };
  return getTrail(key, project?.key);
}

/* ---------- Squawk Back home (Eagle Eye) ---------- */

export async function fleetViewResolver(): Promise<FleetView> {
  const setup = await getSetup();
  if (!setup) return { mode: 'not-ready' };
  if (!(await canBrowseProject(setup.projectId))) return { mode: 'no-access' };
  return getFleetView();
}

/** Setup checklist on the home page: Tech Log browsers once set up, Jira admins before that. */
export async function setupChecksResolver() {
  const setup = await getSetup();
  const allowed = setup ? await canBrowseProject(setup.projectId) : await isJiraAdmin();
  if (!allowed) return { noAccess: true };
  return { checks: await setupChecks(setup, undefined) };
}

/* ---------- Admin page ---------- */

export async function statusResolver(context: any) {
  if (!(await adminAllowed(context))) return { noAccess: true, message: NO_ADMIN };
  const [setup, job, config] = await Promise.all([getSetup(), getJob(), getConfig()]);
  let counts: { squawks: number; chronic: number } | undefined;
  if (setup) {
    try {
      const [squawks, chronic] = await Promise.all([
        count(`project = ${setup.projectId} AND issuetype = ${setup.squawkTypeId}`),
        count(`project = ${setup.projectId} AND issuetype = ${setup.chronicTypeId}`),
      ]);
      counts = { squawks, chronic };
    } catch (e) {
      if (isNeedsAuth(e)) throw e;
      console.warn('count failed', String(e));
    }
  }
  const checks = await setupChecks(setup, counts?.squawks);
  return {
    checks,
    project: setup ? { key: setup.projectKey, name: PROJECT_NAME } : undefined,
    chronicIsParent: setup?.chronicIsParent,
    counts,
    job,
    config,
  };
}

export async function startJobResolver(payload: any, context: any) {
  if (!(await adminAllowed(context))) return { ok: false, message: NO_ADMIN };
  const kind: JobKind = payload?.kind === 'rescan' ? 'rescan' : payload?.kind === 'reset' ? 'reset' : 'load';
  const current = await getJob();
  if (current && (current.status === 'queued' || current.status === 'running')) {
    const age = Date.now() - Date.parse(current.startedAt);
    if (age < STALE_JOB_MS) return { ok: false, message: 'A job is already running.' };
  }
  await saveJob({ kind, status: 'queued', step: 'Starting', progress: 2, startedAt: new Date().toISOString() });
  // Queued only after the Jira admin check above; the job itself runs as the app (no user present).
  await jobs.push({ body: { kind, accountId: context.accountId } });
  return { ok: true };
}

export async function saveConfigResolver(payload: any, context: any) {
  if (!(await adminAllowed(context))) return { ok: false, message: NO_ADMIN };
  const c = payload as Partial<DetectionConfig>;
  const threshold = Number(c.threshold);
  const windowDays = Number(c.windowDays);
  const minOccurrences = Number(c.minOccurrences);
  if (!(threshold >= 0.1 && threshold <= 0.95)) return { ok: false, message: 'Similarity threshold must be between 0.10 and 0.95.' };
  if (!(Number.isInteger(windowDays) && windowDays >= 1 && windowDays <= 365)) return { ok: false, message: 'Window must be 1–365 days.' };
  if (!(Number.isInteger(minOccurrences) && minOccurrences >= 2 && minOccurrences <= 10)) return { ok: false, message: 'Occurrences must be 2–10.' };
  await saveConfig({ threshold, windowDays, minOccurrences });
  return { ok: true };
}

async function count(jql: string): Promise<number> {
  const res = await jiraAsUser<{ count: number }>('POST', route`/rest/api/3/search/approximate-count`, { jql });
  return res.count;
}

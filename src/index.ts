import Resolver from '@forge/resolver';
import { Queue, type AsyncEvent } from '@forge/events';
import type { DetectionConfig } from './engine';
import { PROJECT_NAME } from './backend/constants';
import { jira, JiraError } from './backend/jira';
import { loadSampleFleet, resetSampleFleet } from './backend/loader';
import { checkNewSquawk, onSquawkChanged, rescanAll } from './backend/repeats';
import { refreshAll } from './backend/cache';
import { ensureSetup } from './backend/setup';
import { getConfig, getJob, getSetup, saveConfig, saveJob, updateJob, type JobKind } from './backend/store';
import { getTrail } from './backend/trail';
import { getFleetView } from './backend/reliability';
import { setupChecks } from './backend/checks';

const jobs = new Queue({ key: 'squawk-back-jobs' });
const STALE_JOB_MS = 16 * 60 * 1000;

const resolver = new Resolver();

/* ---------- Issue panel ---------- */

resolver.define('getTrail', async ({ context }) => {
  const key = context.extension?.issue?.key;
  if (!key) return { mode: 'other' };
  return getTrail(key, context.extension?.project?.key);
});

/* ---------- Squawk Back home (Eagle Eye) ---------- */

resolver.define('getFleetView', async () => getFleetView());

/* ---------- Admin page ---------- */

resolver.define('getStatus', async () => {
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
});

/** Jobs and settings change data, so only the admin page may call them. */
const fromAdmin = (context: any) => String(context?.moduleKey ?? '') === 'squawk-admin';

resolver.define('startJob', async ({ payload, context }) => {
  if (!fromAdmin(context)) return { ok: false, message: 'Only a Jira admin can run this, from the Squawk Back admin page.' };
  const kind: JobKind = payload?.kind === 'rescan' ? 'rescan' : payload?.kind === 'reset' ? 'reset' : 'load';
  const current = await getJob();
  if (current && (current.status === 'queued' || current.status === 'running')) {
    const age = Date.now() - Date.parse(current.startedAt);
    if (age < STALE_JOB_MS) return { ok: false, message: 'A job is already running.' };
  }
  await saveJob({ kind, status: 'queued', step: 'Starting', progress: 2, startedAt: new Date().toISOString() });
  await jobs.push({ body: { kind, accountId: context.accountId } });
  return { ok: true };
});

resolver.define('saveConfig', async ({ payload, context }) => {
  if (!fromAdmin(context)) return { ok: false, message: 'Only a Jira admin can change settings.' };
  const c = payload as Partial<DetectionConfig>;
  const threshold = Number(c.threshold);
  const windowDays = Number(c.windowDays);
  const minOccurrences = Number(c.minOccurrences);
  if (!(threshold >= 0.1 && threshold <= 0.95)) return { ok: false, message: 'Similarity threshold must be between 0.10 and 0.95.' };
  if (!(Number.isInteger(windowDays) && windowDays >= 1 && windowDays <= 365)) return { ok: false, message: 'Window must be 1–365 days.' };
  if (!(Number.isInteger(minOccurrences) && minOccurrences >= 2 && minOccurrences <= 10)) return { ok: false, message: 'Occurrences must be 2–10.' };
  await saveConfig({ threshold, windowDays, minOccurrences });
  return { ok: true };
});

export const handler = resolver.getDefinitions();

async function count(jql: string): Promise<number> {
  const res = await jira<{ count: number }>('POST', '/rest/api/3/search/approximate-count', { jql });
  return res.count;
}

/* ---------- Trigger: work item created ---------- */

export async function onIssueCreated(event: any) {
  const key: string | undefined = event?.issue?.key;
  if (!key) return;
  const setup = await getSetup();
  if (!setup) return;
  try {
    await checkNewSquawk(setup, key);
  } catch (e) {
    console.error(`Repeat check failed for ${key}`, String(e));
  }
}

/* ---------- Trigger: work item updated or deleted ---------- */

export async function onIssueChanged(event: any) {
  const key: string | undefined = event?.issue?.key;
  if (!key) return;
  const setup = await getSetup();
  if (!setup) return;
  const projectId = String(event?.issue?.fields?.project?.id ?? '');
  if (projectId && projectId !== setup.projectId) return;
  try {
    const previousTails: string[] = [];
    for (const item of event?.changelog?.items ?? []) {
      if (item.fieldId === setup.fieldIds.tail && item.fromString) previousTails.push(item.fromString);
    }
    const eventTail = event?.issue?.fields?.[setup.fieldIds.tail];
    if (typeof eventTail === 'string') previousTails.push(eventTail);
    if (event?.eventType === 'avi:jira:deleted:issue' && !previousTails.length) {
      await refreshAll(setup);
      return;
    }
    await onSquawkChanged(setup, key, previousTails);
  } catch (e) {
    console.error(`Cache refresh failed for ${key}`, String(e));
  }
}

/* ---------- Background jobs ---------- */

export async function jobWorker(event: AsyncEvent) {
  const body = event.body as { kind: JobKind; accountId: string };
  const progress = (step: string, value: number) => updateJob({ status: 'running', step, progress: value });
  try {
    await progress('Setting up the Tech Log project', 5);
    const setup = await ensureSetup(body.accountId, () =>
      progress('Waiting for Jira to finish creating the app fields (first run only, up to 2 minutes)', 6),
    );
    let result;
    if (body.kind === 'load') {
      result = await loadSampleFleet(setup, progress);
    } else if (body.kind === 'reset') {
      result = await resetSampleFleet(setup, progress);
    } else {
      await progress('Re-scanning the tech log', 20);
      result = await rescanAll(setup, (done, total) => progress(`Linking repeat defects (${done} of ${total})`, 20 + Math.round((79 * done) / Math.max(total, 1))));
    }
    await updateJob({ status: 'done', step: 'Done', progress: 100, finishedAt: new Date().toISOString(), result });
  } catch (e) {
    console.error('Job failed', e);
    await updateJob({ status: 'error', step: 'Failed', error: friendlyError(e), finishedAt: new Date().toISOString() });
  }
}

/** A message an admin can act on; details stay in the app logs. */
function friendlyError(e: unknown): string {
  if (e instanceof JiraError) {
    if (e.status === 401 || e.status === 403) return 'Jira refused the request. Check that the app is installed with its permissions and that you are a Jira admin.';
    if (e.status === 404) return 'A work item changed while the job was running. Run it again to pick up where it stopped.';
    if (e.status === 429) return 'Jira is rate-limiting requests right now. Wait a minute and run it again.';
    if (e.status >= 500) return 'Jira had a temporary problem. Run it again in a minute.';
    return 'Jira rejected one of the changes. Run it again; if it keeps failing, check the app logs.';
  }
  const msg = e instanceof Error ? e.message : String(e);
  return msg.length < 200 && !msg.includes('{') ? msg : 'Something unexpected went wrong. Run it again; finished work is kept.';
}

export { deferralsDueSoon, findRepeatDefects, fleetHealthSummary, getFixHistory } from './backend/rovo';

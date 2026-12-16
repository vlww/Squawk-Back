import Resolver from '@forge/resolver';
import { Queue, type AsyncEvent } from '@forge/events';
import type { DetectionConfig } from './engine';
import { PROJECT_NAME } from './backend/constants';
import { jira } from './backend/jira';
import { loadSampleFleet } from './backend/loader';
import { checkNewSquawk, rescanAll } from './backend/repeats';
import { ensureSetup } from './backend/setup';
import { getConfig, getJob, getSetup, saveConfig, saveJob, updateJob, type JobKind } from './backend/store';
import { getTrail } from './backend/trail';

const jobs = new Queue({ key: 'squawk-back-jobs' });
const STALE_JOB_MS = 16 * 60 * 1000;

const resolver = new Resolver();

/* ---------- Issue panel ---------- */

resolver.define('getTrail', async ({ context }) => {
  const key = context.extension?.issue?.key;
  if (!key) return { mode: 'other' };
  return getTrail(key);
});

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
  return {
    project: setup ? { key: setup.projectKey, name: PROJECT_NAME } : undefined,
    chronicIsParent: setup?.chronicIsParent,
    counts,
    job,
    config,
  };
});

resolver.define('startJob', async ({ payload, context }) => {
  const kind: JobKind = payload?.kind === 'rescan' ? 'rescan' : 'load';
  const current = await getJob();
  if (current && (current.status === 'queued' || current.status === 'running')) {
    const age = Date.now() - Date.parse(current.startedAt);
    if (age < STALE_JOB_MS) return { ok: false, message: 'A job is already running.' };
  }
  await saveJob({ kind, status: 'queued', step: 'Starting', progress: 2, startedAt: new Date().toISOString() });
  await jobs.push({ body: { kind, accountId: context.accountId } });
  return { ok: true };
});

resolver.define('saveConfig', async ({ payload }) => {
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

/* ---------- Background jobs ---------- */

export async function jobWorker(event: AsyncEvent) {
  const body = event.body as { kind: JobKind; accountId: string };
  const progress = (step: string, value: number) => updateJob({ status: 'running', step, progress: value });
  try {
    await progress('Setting up the Tech Log project', 5);
    const setup = await ensureSetup(body.accountId);
    let result;
    if (body.kind === 'load') {
      result = await loadSampleFleet(setup, progress);
    } else {
      await progress('Re-scanning the tech log', 20);
      result = await rescanAll(setup, (done, total) => progress(`Linking repeat defects (${done} of ${total})`, 20 + Math.round((79 * done) / Math.max(total, 1))));
    }
    await updateJob({ status: 'done', step: 'Done', progress: 100, finishedAt: new Date().toISOString(), result });
  } catch (e) {
    console.error('Job failed', e);
    await updateJob({ status: 'error', step: 'Failed', error: e instanceof Error ? e.message : String(e), finishedAt: new Date().toISOString() });
  }
}

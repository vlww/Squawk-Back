import Resolver from '@forge/resolver';
import { type AsyncEvent } from '@forge/events';
import { JiraError } from './backend/jira';
import { loadSampleFleet, resetSampleFleet } from './backend/loader';
import { checkNewSquawk, onSquawkChanged, rescanAll } from './backend/repeats';
import { refreshAll } from './backend/cache';
import { ensureSetup } from './backend/setup';
import { getSetup, updateJob, type JobKind } from './backend/store';
import {
  fleetViewResolver,
  saveConfigResolver,
  setupChecksResolver,
  startJobResolver,
  statusResolver,
  trailResolver,
} from './resolvers';

const resolver = new Resolver();

// Every resolver checks the invoking user's Jira permissions before any app-level read (see resolvers.ts).
resolver.define('getTrail', async ({ context }) => trailResolver(context));
resolver.define('getFleetView', async () => fleetViewResolver());
resolver.define('getSetupChecks', async () => setupChecksResolver());
resolver.define('getStatus', async ({ context }) => statusResolver(context));
resolver.define('startJob', async ({ payload, context }) => startJobResolver(payload, context));
resolver.define('saveConfig', async ({ payload, context }) => saveConfigResolver(payload, context));

export const handler = resolver.getDefinitions();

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

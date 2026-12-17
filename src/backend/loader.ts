/*
 * Sample fleet load and reset run only in the background job queue (no user present),
 * after a Jira admin starts them, so their Jira calls use app-level access (jira() / asApp).
 */
import { reportedAt, SAMPLE_SQUAWKS, type SampleSquawk } from '../sample/fleet';
import { CHRONIC_LABEL, PROP_SAMPLE, SAMPLE_LABEL } from './constants';
import { dueDateFor, formatCategory } from '../domain/mel';
import { clearCache } from './cache';
import { adf, enc, jira, mapLimit, searchAll } from './jira';
import { rescanAll } from './repeats';
import { jiraDateTime } from './squawks';
import type { SetupState } from './store';

type Progress = (step: string, progress: number) => Promise<void>;

/**
 * Create the sample fleet in the tech log. Idempotent: every sample issue
 * carries its sample key in an issue property, and only missing ones are
 * created. Ends with a full repeat scan.
 */
export async function loadSampleFleet(setup: SetupState, progress: Progress) {
  await progress('Checking what is already loaded', 12);
  const existing = await searchAll(
    `project = ${setup.projectId} AND labels = "${SAMPLE_LABEL}"`,
    ['status'],
    [PROP_SAMPLE],
    2000,
  );
  const have = new Set<string>(existing.map((i) => i.properties?.[PROP_SAMPLE]?.key).filter(Boolean));
  const missing = SAMPLE_SQUAWKS.filter((s) => !have.has(s.key));

  // Dates are relative to the first load so the demo always looks current;
  // re-runs reuse that anchor so the fleet stays consistent.
  const anchor = existing.map((i) => i.properties?.[PROP_SAMPLE]?.anchor).find(Boolean) ?? new Date().toISOString();
  const now = new Date(anchor);

  const created: Array<{ key: string; sample: SampleSquawk }> = [];
  const batches = chunk(missing, 50);
  for (let b = 0; b < batches.length; b++) {
    await progress(`Creating write-ups (${Math.min((b + 1) * 50, missing.length)} of ${missing.length})`, 15 + Math.round((45 * b) / batches.length));
    const res = await jira('POST', '/rest/api/3/issue/bulk', {
      issueUpdates: batches[b].map((s) => ({
        fields: sampleFields(setup, s, now),
        properties: [{ key: PROP_SAMPLE, value: { key: s.key, anchor: now.toISOString() } }],
      })),
    });
    if (res.errors?.length) {
      throw new Error(`Jira rejected ${res.errors.length} write-ups: ${JSON.stringify(res.errors[0]).slice(0, 300)}`);
    }
    res.issues.forEach((issue: any, i: number) => created.push({ key: issue.key, sample: batches[b][i] }));
  }

  const toClose = created.filter((c) => c.sample.status === 'closed');
  if (toClose.length) {
    await progress('Closing completed write-ups', 62);
    const transitionId = await doneTransitionId(toClose[0].key);
    if (transitionId) {
      await mapLimit(toClose, 6, (c) =>
        jira('POST', `/rest/api/3/issue/${enc(c.key)}/transitions`, { transition: { id: transitionId } }),
      );
    }
  }

  await progress('Looking for repeat defects', 75);
  const scan = await rescanAll(setup, (done, total) => progress(`Linking repeat defects (${done} of ${total})`, 75 + Math.round((24 * done) / Math.max(total, 1))));

  return { created: created.length, existing: have.size, chronic: scan.chronic, linked: scan.linked };
}

function sampleFields(setup: SetupState, s: SampleSquawk, now: Date) {
  const ids = setup.fieldIds;
  const reported = reportedAt(s, now);
  const fields: Record<string, unknown> = {
    project: { id: setup.projectId },
    issuetype: { id: setup.squawkTypeId },
    summary: s.summary,
    description: adf(s.description, 'Sample data: fictional write-up loaded by Squawk Back.'),
    labels: [SAMPLE_LABEL],
    [ids.tail]: s.tail,
    [ids.ata]: s.ata,
    [ids.station]: s.station,
    [ids.reported]: jiraDateTime(reported),
  };
  if (s.correctiveAction) fields[ids.correctiveAction] = s.correctiveAction;
  if (s.deferral) {
    fields[ids.deferralCategory] = formatCategory(s.deferral.category);
    fields[ids.deferralDue] =
      dueDateFor(s.deferral.category, reported) ??
      new Date(now.getTime() + (s.deferral.dueInDays ?? 1) * 86_400_000).toISOString().slice(0, 10);
  }
  return fields;
}

async function doneTransitionId(issueKey: string): Promise<string | undefined> {
  const { transitions } = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}/transitions`);
  return transitions.find((t: any) => t.to?.statusCategory?.key === 'done')?.id;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Delete the sample write-ups and every Chronic Defect, then load a fresh
 * sample fleet (dates re-anchored to today). Write-ups people entered
 * themselves are kept and re-linked by the final scan.
 */
export async function resetSampleFleet(setup: SetupState, progress: Progress) {
  await progress('Finding sample data to remove', 8);
  const doomed = await searchAll(
    `project = ${setup.projectId} AND (labels = "${SAMPLE_LABEL}" OR labels = "${CHRONIC_LABEL}" OR issuetype = ${setup.chronicTypeId})`,
    ['summary'],
    [],
    3000,
  );
  let done = 0;
  await mapLimit(doomed, 6, async (i) => {
    await jira('DELETE', `/rest/api/3/issue/${enc(i.key)}?deleteSubtasks=true`);
    done++;
    if (done % 20 === 0) await progress(`Removing old sample data (${done} of ${doomed.length})`, 8 + Math.round((30 * done) / doomed.length));
  });
  await clearCache();
  const result = await loadSampleFleet(setup, (step, value) => progress(step, 40 + Math.round(value * 0.6)));
  return { ...result, removed: doomed.length };
}

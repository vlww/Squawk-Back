import { reportedAt, SAMPLE_SQUAWKS, type SampleSquawk } from '../sample/fleet';
import { PROP_SAMPLE, SAMPLE_LABEL } from './constants';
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
    fields[ids.deferralCategory] = `MEL ${s.deferral.category}`;
    const due = new Date(now.getTime() + s.deferral.dueInDays * 86_400_000);
    fields[ids.deferralDue] = due.toISOString().slice(0, 10);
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

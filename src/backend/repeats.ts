/*
 * Repeat detection runs from the work item created/updated/deleted triggers and the
 * re-scan job, where no user is present, so its Jira calls use app-level access (jira() / asApp).
 * It also writes links, parents and properties on behalf of the app, not a person.
 */
import { detectChronicGroups, findRepeats, type ChronicGroup } from '../engine';
import { ATA_TITLES, CHRONIC_LABEL, DISCLAIMER, LINK_TYPE, PROP_REPEAT } from './constants';
import { enc, jira, JiraError, jiraOptional, mapLimit, searchAll } from './jira';
import { refreshAll, refreshTail } from './cache';
import { dueDateFor, formatCategory, parseCategory } from '../domain/mel';
import { analyzeFixes } from '../domain/fixes';
import { chronicTitle } from './title';
import { issueFields, jiraDateTime, loadSquawks, toIso, toSquawk, type RepeatProperty, type Squawk } from './squawks';
import { getConfig, type SetupState } from './store';

/** Called by the issue-created trigger. */
export async function checkNewSquawk(setup: SetupState, issueKey: string): Promise<void> {
  const issue = await jira(
    'GET',
    `/rest/api/3/issue/${enc(issueKey)}?fields=${issueFields(setup.fieldIds).join(',')},project&properties=${PROP_REPEAT}`,
  );
  if (String(issue.fields?.project?.id) !== setup.projectId) return;
  if (String(issue.fields?.issuetype?.id) !== setup.squawkTypeId) return;

  const squawk = toSquawk(issue, setup);
  await normalizeFields(setup, issue, squawk);
  if (!squawk.tail || !squawk.ata) {
    await setRepeatProperty(squawk.key, { matches: [], checkedAt: new Date().toISOString() });
    if (squawk.tail) await refreshTail(setup, squawk.tail);
    return;
  }
  try {
    await linkNewSquawk(setup, squawk);
  } finally {
    await refreshTail(setup, squawk.tail);
  }
}

/** A Tech Log work item was edited or deleted: tidy fields and refresh caches. */
export async function onSquawkChanged(setup: SetupState, issueKey: string, previousTails: string[] = []): Promise<void> {
  const tails = new Set(previousTails.map((t) => t.trim().toUpperCase()).filter(Boolean));
  const issue = await jiraOptional(
    'GET',
    `/rest/api/3/issue/${enc(issueKey)}?fields=${issueFields(setup.fieldIds).join(',')},project&properties=${PROP_REPEAT}`,
  );
  if (issue && String(issue.fields?.project?.id) === setup.projectId) {
    const squawk = toSquawk(issue, setup);
    if (String(issue.fields?.issuetype?.id) === setup.squawkTypeId) await normalizeFields(setup, issue, squawk);
    if (squawk.tail) tails.add(squawk.tail);
  }
  for (const tail of tails) await refreshTail(setup, tail);
}

async function linkNewSquawk(setup: SetupState, squawk: Squawk): Promise<void> {

  const config = await getConfig();
  // Write-ups reported within the window were created within it too (or later).
  const history = await loadSquawks(setup, { createdWithinDays: config.windowDays + 2, tail: squawk.tail });
  const matches = findRepeats(
    squawk,
    history.filter((h) => h.key !== squawk.key),
    config,
    history.map((h) => h.text),
  );
  const byKey = new Map(history.map((h) => [h.key, h]));
  const matched = matches.map((m) => byKey.get(m.id)!).filter(Boolean);

  const live = await existingChronicKeys(setup);
  const existingChronic = matched.map((m) => m.repeat?.chronicKey).find((k) => k && live.has(k));
  const total = matched.length + 1;
  if (matches.length === 0 || (!existingChronic && total < config.minOccurrences)) {
    await setRepeatProperty(squawk.key, {
      matches: matches.map((m) => ({ key: m.id, score: m.score })),
      checkedAt: new Date().toISOString(),
    });
    for (const m of matches) await linkRepeat(squawk.key, m.id);
    return;
  }

  await applyGroup(setup, {
    members: [...matched, squawk],
    links: matches.map((m) => ({ from: squawk.key, to: m.id, score: m.score })),
    chronicKey: existingChronic,
  });
}

/** Re-run detection over the whole tech log (sample load, settings change). */
export async function rescanAll(setup: SetupState, onProgress?: (done: number, total: number) => Promise<void>) {
  const config = await getConfig();
  const squawks = await loadSquawks(setup);
  // Ignore pointers to Chronic Defects that were deleted (e.g. by a reset).
  const live = await existingChronicKeys(setup);
  for (const s of squawks) {
    if (s.repeat?.chronicKey && !live.has(s.repeat.chronicKey)) s.repeat = { ...s.repeat, chronicKey: undefined };
  }
  const groups: ChronicGroup[] = detectChronicGroups(squawks, config);
  const byKey = new Map(squawks.map((s) => [s.key, s]));
  let linked = 0;
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const members = g.members.map((k) => byKey.get(k)!);
    const chronicKey = members.map((m) => m.repeat?.chronicKey).find(Boolean);
    await applyGroup(setup, { members, links: g.links, chronicKey });
    linked += members.length;
    if (onProgress) await onProgress(i + 1, groups.length);
  }
  await refreshAll(setup);
  return { chronic: groups.length, linked };
}

interface GroupInput {
  /** Squawks in the group (any order). */
  members: Squawk[];
  /** Pairwise matches: `from` repeats the earlier `to`. */
  links: Array<{ from: string; to: string; score: number }>;
  chronicKey?: string;
}

/** Create or update the Chronic Defect and connect every member to it. */
async function applyGroup(setup: SetupState, group: GroupInput): Promise<string> {
  const members = [...group.members].sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt));
  const chronicKey = group.chronicKey ?? (await createChronic(setup, members));

  // When the group grows, refresh the chronic summary and description.
  let allMembers = members;
  if (group.chronicKey) {
    const existing = await chronicMembers(setup, group.chronicKey, members[0].tail);
    const seen = new Set(members.map((m) => m.key));
    allMembers = [...members, ...existing.filter((e) => !seen.has(e.key))].sort(
      (a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt),
    );
    await jira('PUT', `/rest/api/3/issue/${enc(group.chronicKey)}`, {
      fields: chronicFields(setup, allMembers),
      update: { labels: [{ add: CHRONIC_LABEL }] },
    });
  }

  await mapLimit(members, 4, async (m) => {
    if (setup.chronicIsParent) {
      if (m.parentKey !== chronicKey) {
        await jira('PUT', `/rest/api/3/issue/${enc(m.key)}`, { fields: { parent: { key: chronicKey } } });
      }
    } else if (!m.links.some((l) => l.key === chronicKey)) {
      await linkRepeat(m.key, chronicKey);
    }
    const own = group.links.filter((l) => l.from === m.key).map((l) => ({ key: l.to, score: l.score }));
    const previous = m.repeat?.matches ?? [];
    const merged = [...own, ...previous.filter((p) => !own.some((o) => o.key === p.key))].sort((a, b) => b.score - a.score);
    await setRepeatProperty(m.key, { matches: merged, chronicKey, checkedAt: new Date().toISOString() });
  });

  const byKey = new Map(members.map((m) => [m.key, m]));
  await mapLimit(group.links, 4, async (l) => {
    if (byKey.get(l.from)?.links.some((x) => x.key === l.to && x.type === LINK_TYPE.name)) return;
    await linkRepeat(l.from, l.to);
  });

  return chronicKey;
}

async function createChronic(setup: SetupState, members: Squawk[]): Promise<string> {
  const created = await jira('POST', '/rest/api/3/issue', {
    fields: {
      project: { id: setup.projectId },
      issuetype: { id: setup.chronicTypeId },
      labels: [CHRONIC_LABEL],
      ...chronicFields(setup, members),
    },
  });
  return created.key;
}

function chronicFields(setup: SetupState, members: Squawk[]) {
  const first = members[0];
  const last = members[members.length - 1];
  const ata = first.ata;
  const chapter = ATA_TITLES[ata] ? `ATA ${ata} ${ATA_TITLES[ata]}` : `ATA ${ata}`;
  const ids = setup.fieldIds;
  return {
    summary: `${first.tail} · ATA ${ata} · ${chronicTitle(members)}`,
    description: {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: `Chronic defect: ${first.tail} · ${chapter}` }],
        },
        para(`Repeat defect · same fault on the same aircraft · ${members.length} write-ups · tracked by Squawk Back`),
        para(
          `Squawk Back found ${members.length} write-ups of the same fault on ${first.tail} (${chapter}) between ${fmtDate(first.reportedAt)} and ${fmtDate(last.reportedAt)}.`,
        ),
        {
          type: 'bulletList',
          content: members.map((m) => ({
            type: 'listItem',
            content: [
              para(
                `${fmtDate(m.reportedAt)}${m.station ? ` · ${m.station}` : ''} · ${m.key}: ${m.summary}` +
                  (m.correctiveAction ? ` — Action: ${m.correctiveAction}` : ' — No corrective action recorded yet'),
              ),
            ],
          })),
        },
        ...insightBlocks(members, ata),
        para(DISCLAIMER),
      ],
    },
    [ids.tail]: first.tail,
    [ids.ata]: ata,
    [ids.reported]: jiraDateTime(first.reportedAt),
  };
}

async function chronicMembers(setup: SetupState, chronicKey: string, tail: string): Promise<Squawk[]> {
  const all = await loadSquawks(setup, { tail });
  return all.filter((s) => s.repeat?.chronicKey === chronicKey || s.parentKey === chronicKey);
}

async function existingChronicKeys(setup: SetupState): Promise<Set<string>> {
  const issues = await searchAll(`project = ${setup.projectId} AND issuetype = ${setup.chronicTypeId}`, ['summary'], [], 3000);
  return new Set(issues.map((i) => i.key));
}

/** Store tail and ATA in canonical form so lookups by JQL match exactly. */
export async function normalizeFields(setup: SetupState, issue: any, squawk: Squawk): Promise<void> {
  const ids = setup.fieldIds;
  const rawTail = issue.fields?.[ids.tail];
  const rawAta = issue.fields?.[ids.ata];
  const fields: Record<string, string> = {};
  if (typeof rawTail === 'string' && squawk.tail && rawTail !== squawk.tail) fields[ids.tail] = squawk.tail;
  if (typeof rawAta === 'string' && squawk.ata && rawAta !== squawk.ata) fields[ids.ata] = squawk.ata;
  // Reported Date defaults to when the write-up was entered.
  if (!issue.fields?.[ids.reported] && squawk.created) fields[ids.reported] = jiraDateTime(toIso(squawk.created));
  // MEL: tidy the category and derive the due date from it (A must be entered).
  const rawCategory = issue.fields?.[ids.deferralCategory];
  const category = parseCategory(typeof rawCategory === 'string' ? rawCategory : undefined);
  if (category && rawCategory !== formatCategory(category)) fields[ids.deferralCategory] = formatCategory(category);
  if (category && !issue.fields?.[ids.deferralDue]) {
    const due = dueDateFor(category, squawk.reportedAt);
    if (due) fields[ids.deferralDue] = due;
  }
  if (Object.keys(fields).length) await jira('PUT', `/rest/api/3/issue/${enc(squawk.key)}`, { fields });
}

async function setRepeatProperty(issueKey: string, value: RepeatProperty): Promise<void> {
  await jira('PUT', `/rest/api/3/issue/${enc(issueKey)}/properties/${enc(PROP_REPEAT)}`, value);
}

/**
 * `newer` repeats `older`. In Jira's API the inwardIssue is the one the
 * outward description applies to ("A blocks B": A is inwardIssue).
 */
async function linkRepeat(newer: string, older: string): Promise<void> {
  try {
    await jira('POST', '/rest/api/3/issueLink', {
      type: { name: LINK_TYPE.name },
      inwardIssue: { key: newer },
      outwardIssue: { key: older },
    });
  } catch (e) {
    if (e instanceof JiraError && e.status === 400 && /already/i.test(e.body)) return;
    throw e;
  }
}

function insightBlocks(members: Squawk[], ata: string): any[] {
  const a = analyzeFixes(members, ata);
  const blocks: any[] = [];
  if (a.patterns.length) {
    blocks.push(heading('Fix effectiveness'));
    blocks.push(bullets(a.patterns.map((p) => p.text)));
  }
  if (a.considerNext.length) {
    blocks.push(heading('Consider next'));
    blocks.push(bullets(a.considerNext));
  }
  return blocks;
}

function heading(text: string) {
  return { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] };
}

function bullets(items: string[]) {
  return { type: 'bulletList', content: items.map((t) => ({ type: 'listItem', content: [para(t)] })) };
}

function para(text: string) {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

import { detectChronicGroups, findRepeats, type ChronicGroup } from '../engine';
import { ATA_TITLES, CHRONIC_LABEL, DISCLAIMER, LINK_TYPE, PROP_REPEAT } from './constants';
import { enc, jira, JiraError, mapLimit } from './jira';
import { issueFields, jiraDateTime, loadSquawks, toSquawk, type RepeatProperty, type Squawk } from './squawks';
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
  if (!squawk.tail || !squawk.ata) {
    await setRepeatProperty(squawk.key, { matches: [], checkedAt: new Date().toISOString() });
    return;
  }

  const config = await getConfig();
  // Write-ups reported within the window were created within it too (or later).
  const history = await loadSquawks(setup, { createdWithinDays: config.windowDays + 2 });
  const matches = findRepeats(
    squawk,
    history.filter((h) => h.key !== squawk.key),
    config,
    history.map((h) => h.text),
  );
  const byKey = new Map(history.map((h) => [h.key, h]));
  const matched = matches.map((m) => byKey.get(m.id)!).filter(Boolean);

  const existingChronic = matched.map((m) => m.repeat?.chronicKey).find(Boolean);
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
    const existing = await chronicMembers(setup, group.chronicKey);
    const seen = new Set(members.map((m) => m.key));
    allMembers = [...members, ...existing.filter((e) => !seen.has(e.key))].sort(
      (a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt),
    );
    await jira('PUT', `/rest/api/3/issue/${enc(group.chronicKey)}`, { fields: chronicFields(setup, allMembers) });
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
        para(DISCLAIMER),
      ],
    },
    [ids.tail]: first.tail,
    [ids.ata]: ata,
    [ids.reported]: jiraDateTime(first.reportedAt),
  };
}

/**
 * A readable name for the fault. Prefer a plain-English write-up over
 * all-caps shorthand, and the shortest of those.
 */
export function chronicTitle(members: Pick<Squawk, 'summary'>[]): string {
  const plain = members.map((m) => m.summary.trim()).filter((s) => /[a-z]/.test(s));
  const pool = plain.length ? plain : members.map((m) => m.summary.trim());
  const best = [...pool].sort((a, b) => a.length - b.length)[0] ?? 'Repeat defect';
  return best.charAt(0).toUpperCase() + best.slice(1);
}

async function chronicMembers(setup: SetupState, chronicKey: string): Promise<Squawk[]> {
  const all = await loadSquawks(setup);
  return all.filter((s) => s.repeat?.chronicKey === chronicKey || s.parentKey === chronicKey);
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

function para(text: string) {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

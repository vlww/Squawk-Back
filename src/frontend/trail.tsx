import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  Tooltip,
  xcss,
} from '@forge/react';
import { call } from './call';
import type { Trail, TrailItem } from '../backend/trail';
import { daysUntil, fmtDate, fmtShort, spanDays, statusAppearance } from './format';

type Ready = Extract<Trail, { mode: 'squawk' | 'chronic' }>;

const card = xcss({
  padding: 'space.150',
  borderRadius: 'border.radius.200',
  backgroundColor: 'color.background.neutral.subtle',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
});

const currentCard = xcss({
  padding: 'space.150',
  borderRadius: 'border.radius.200',
  backgroundColor: 'color.background.selected',
  borderColor: 'color.border.selected',
  borderStyle: 'solid',
  borderWidth: 'border.width',
});

function App() {
  const [trail, setTrail] = useState<Trail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<Trail>('getTrail')
      .then(setTrail)
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load the Squawk Trail">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!trail) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading" />
        <Text color="color.text.subtle">Reading this aircraft's history…</Text>
      </Inline>
    );
  }
  if (trail.mode === 'not-ready') {
    return (
      <EmptyState
        header="Squawk Back is not set up yet"
        description="A Jira admin can set it up from Apps → Squawk Back, including one-click sample fleet data."
      />
    );
  }
  if (trail.mode === 'other') {
    return <Text color="color.text.subtle">Squawk Trail shows on write-ups in the Tech Log project.</Text>;
  }
  return <TrailView trail={trail} />;
}

function TrailView({ trail }: { trail: Ready }) {
  const chapter = trail.ataTitle ? `ATA ${trail.ata} · ${trail.ataTitle}` : trail.ata ? `ATA ${trail.ata}` : 'No ATA chapter';
  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <StatusLozenge trail={trail} />
          <Strong>{trail.tail || 'No tail number'}</Strong>
          <Text color="color.text.subtle">{chapter}</Text>
        </Inline>
        <Summary trail={trail} />
      </Stack>

      {trail.group.length > 0 && (
        <Stack space="space.150">
          <Heading size="xsmall">{trail.mode === 'chronic' ? 'Write-ups in this chronic defect' : 'Repeat trail'}</Heading>
          <Stack space="space.100">
            {trail.group.map((item, i) => (
              <TimelineEntry key={item.key} item={item} index={i + 1} />
            ))}
          </Stack>
        </Stack>
      )}

      {trail.openDeferrals.length > 0 && (
        <Stack space="space.150">
          <Heading size="xsmall">Open deferrals on {trail.tail}</Heading>
          <DynamicTable
            head={{
              cells: [
                { key: 'due', content: 'Due' },
                { key: 'cat', content: 'Category' },
                { key: 'item', content: 'Write-up' },
              ],
            }}
            rows={trail.openDeferrals.map((d) => ({
              key: d.key,
              cells: [
                { key: 'due', content: <DueLozenge due={d.deferralDue} /> },
                { key: 'cat', content: <Text>{d.deferralCategory}</Text> },
                {
                  key: 'item',
                  content: (
                    <Text>
                      <Link href={`/browse/${d.key}`}>{d.key}</Link> {d.summary}
                    </Text>
                  ),
                },
              ],
            }))}
          />
        </Stack>
      )}

      {trail.tailHistory.length > 0 && (
        <Stack space="space.150">
          <Heading size="xsmall">Other recent write-ups on {trail.tail}</Heading>
          <DynamicTable
            head={{
              cells: [
                { key: 'date', content: 'Reported' },
                { key: 'ata', content: 'ATA' },
                { key: 'item', content: 'Write-up' },
                { key: 'status', content: 'Status' },
              ],
            }}
            rows={trail.tailHistory.map((h) => ({
              key: h.key,
              cells: [
                { key: 'date', content: <Text>{fmtShort(h.reportedAt)}</Text> },
                { key: 'ata', content: <Text>{h.ata}</Text> },
                {
                  key: 'item',
                  content: (
                    <Text>
                      <Link href={`/browse/${h.key}`}>{h.key}</Link> {h.summary}
                    </Text>
                  ),
                },
                { key: 'status', content: <Lozenge appearance={statusAppearance(h.statusCategory)}>{h.status}</Lozenge> },
              ],
            }))}
          />
        </Stack>
      )}

      <Text size="small" color="color.text.subtlest">
        {trail.disclaimer}
      </Text>
    </Stack>
  );
}

function StatusLozenge({ trail }: { trail: Ready }) {
  if (trail.repeatStatus === 'chronic') {
    return (
      <Lozenge appearance="removed" isBold>
        Chronic defect
      </Lozenge>
    );
  }
  if (trail.repeatStatus === 'repeat') {
    return (
      <Lozenge appearance="moved" isBold>
        Repeat
      </Lozenge>
    );
  }
  return (
    <Lozenge appearance="success" isBold>
      No repeats
    </Lozenge>
  );
}

function Summary({ trail }: { trail: Ready }) {
  const group = trail.group;
  if (trail.repeatStatus === 'none') {
    return (
      <Text color="color.text.subtle">
        No similar write-up on {trail.tail} in ATA {trail.ata} within the last {trail.windowDays} days.
      </Text>
    );
  }
  const fixes = group.filter((g) => g.correctiveAction);
  const first = group[0];
  const last = group[group.length - 1];
  const days = first && last ? spanDays(first.reportedAt, last.reportedAt) : 0;
  const stillOpen = group.some((g) => g.statusCategory !== 'done');
  return (
    <SectionMessage appearance={trail.repeatStatus === 'chronic' ? 'warning' : 'information'} title={`${group.length} write-ups of the same fault in ${days} days`}>
      <Stack space="space.050">
        {trail.chronic && trail.mode === 'squawk' && (
          <Text>
            Tracked as <Link href={`/browse/${trail.chronic.key}`}>{trail.chronic.key}</Link> · {trail.chronic.summary}
          </Text>
        )}
        <Text>
          {fixes.length === 0
            ? 'No corrective action recorded yet.'
            : `${fixes.length} ${fixes.length === 1 ? 'fix has' : 'fixes have'} been tried${stillOpen ? ' and the fault came back.' : '.'}`}
          {stillOpen && fixes.length > 0 ? ' Consider a root-cause investigation before the next release to service.' : ''}
        </Text>
      </Stack>
    </SectionMessage>
  );
}

function TimelineEntry({ item, index }: { item: TrailItem; index: number }) {
  return (
    <Box xcss={item.current ? currentCard : card}>
      <Stack space="space.075">
        <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance="neutral">#{index}</Lozenge>
            <Strong>{fmtDate(item.reportedAt)}</Strong>
            {item.station && <Text color="color.text.subtle">{item.station}</Text>}
            <Link href={`/browse/${item.key}`}>{item.key}</Link>
            {item.current && <Lozenge appearance="inprogress">Viewing</Lozenge>}
          </Inline>
          <Inline space="space.100" alignBlock="center">
            {item.score !== undefined && (
              <Tooltip content="Text similarity to the write-up you are viewing, after expanding abbreviations">
                <Lozenge appearance="discovery">{Math.round(item.score * 100)}% match</Lozenge>
              </Tooltip>
            )}
            <Lozenge appearance={statusAppearance(item.statusCategory)}>{item.status}</Lozenge>
          </Inline>
        </Inline>
        <Text>
          <Strong>{item.summary}</Strong>
        </Text>
        {item.correctiveAction ? (
          <Text color="color.text.subtle">Fix tried: {item.correctiveAction}</Text>
        ) : item.deferralCategory ? (
          <Text color="color.text.warning">
            Deferred {item.deferralCategory}
            {item.deferralDue ? `, due ${fmtShort(item.deferralDue)}` : ''}
          </Text>
        ) : (
          <Text color="color.text.subtlest">No corrective action yet</Text>
        )}
      </Stack>
    </Box>
  );
}

function DueLozenge({ due }: { due?: string }) {
  if (!due) return <Text>—</Text>;
  const days = daysUntil(due);
  const label = days < 0 ? `${-days}d overdue` : days === 0 ? 'Today' : `${fmtShort(due)} · ${days}d`;
  const appearance = days <= 1 ? 'removed' : days <= 3 ? 'moved' : 'default';
  return <Lozenge appearance={appearance}>{label}</Lozenge>;
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

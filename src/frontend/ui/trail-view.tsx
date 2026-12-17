import React from 'react';
import {
  Box,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Link,
  List,
  ListItem,
  Lozenge,
  SectionMessage,
  Stack,
  Strong,
  Text,
  Tooltip,
  xcss,
} from '@forge/react';
import type { FixAnalysis } from '../../domain/fixes';
import type { Trail, TrailItem, TrailReady } from '../../shared/types';
import { fmtDate, fmtShort, statusAppearance } from '../format';

const card = xcss({
  padding: 'space.150',
  borderRadius: 'border.radius.200',
  backgroundColor: 'elevation.surface.raised',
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

const insightBox = xcss({
  padding: 'space.200',
  borderRadius: 'border.radius.200',
  backgroundColor: 'color.background.discovery',
  borderColor: 'color.border.discovery',
  borderStyle: 'solid',
  borderWidth: 'border.width',
});

export function RepeatLozenge({ status }: { status: TrailReady['repeatStatus'] }) {
  if (status === 'chronic')
    return (
      <Lozenge appearance="removed" isBold>
        Chronic defect
      </Lozenge>
    );
  if (status === 'possible')
    return (
      <Lozenge appearance="moved" isBold>
        Possible repeat
      </Lozenge>
    );
  return (
    <Lozenge appearance="success" isBold>
      First occurrence
    </Lozenge>
  );
}

export function DeferralLozenge({ item }: { item: Pick<TrailItem, 'deferralState' | 'deferralLabel' | 'deferralCategory'> }) {
  if (!item.deferralLabel) return null;
  const appearance =
    item.deferralState === 'overdue' ? 'removed' : item.deferralState === 'due-today' || item.deferralState === 'due-soon' ? 'moved' : 'default';
  return (
    <Lozenge appearance={appearance} isBold={item.deferralState === 'overdue'}>
      {item.deferralCategory ? `${item.deferralCategory} · ` : ''}
      {item.deferralLabel}
    </Lozenge>
  );
}

export function chapterLabel(trail: Pick<TrailReady, 'ata' | 'ataTitle'>) {
  if (!trail.ata) return 'No ATA chapter';
  return trail.ataTitle ? `ATA ${trail.ata} · ${trail.ataTitle}` : `ATA ${trail.ata}`;
}

/** The full Squawk Trail, used by the issue panel and the sidebar modal. */
export function TrailFull({ trail }: { trail: TrailReady }) {
  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <RepeatLozenge status={trail.repeatStatus} />
          <Strong>{trail.tail || 'No tail number'}</Strong>
          <Text color="color.text.subtle">{chapterLabel(trail)}</Text>
        </Inline>
        <Summary trail={trail} />
      </Stack>

      {trail.fixes && (trail.fixes.patterns.length > 0 || trail.fixes.considerNext.length > 0) && <FixInsight fixes={trail.fixes} />}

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
          <Heading size="xsmall">{`Open deferrals on ${trail.tail}`}</Heading>
          <DynamicTable
            head={{
              cells: [
                { key: 'due', content: 'Due' },
                { key: 'item', content: 'Write-up' },
              ],
            }}
            rows={trail.openDeferrals.map((d) => ({
              key: d.key,
              cells: [
                { key: 'due', content: <DeferralLozenge item={d} /> },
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
          <Heading size="xsmall">{`Other recent write-ups on ${trail.tail}`}</Heading>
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

function Summary({ trail }: { trail: TrailReady }) {
  if (trail.repeatStatus === 'first' && trail.mode === 'squawk') {
    return (
      <Text color="color.text.subtle">
        {`No similar write-up on ${trail.tail} in ATA ${trail.ata} within the last ${trail.windowDays} days.`}
      </Text>
    );
  }
  const n = trail.group.length;
  return (
    <SectionMessage
      appearance={trail.repeatStatus === 'chronic' ? 'warning' : 'information'}
      title={`${n} write-ups of the same fault in ${trail.spanDays} days`}
    >
      <Stack space="space.050">
        {trail.chronic && trail.mode === 'squawk' && (
          <Text>
            Tracked as <Link href={`/browse/${trail.chronic.key}`}>{trail.chronic.key}</Link> · {trail.chronic.summary}
          </Text>
        )}
        {trail.fixes && <Text>{trail.fixes.headline}.</Text>}
      </Stack>
    </SectionMessage>
  );
}

export function FixInsight({ fixes }: { fixes: FixAnalysis }) {
  return (
    <Box xcss={insightBox}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Heading size="xsmall">Fix effectiveness</Heading>
          {fixes.escalate && (
            <Lozenge appearance="removed" isBold>
              Engineering review
            </Lozenge>
          )}
        </Inline>
        {fixes.patterns.length > 0 && (
          <List type="unordered">
            {fixes.patterns.map((p) => (
              <ListItem key={p.text}>
                <Text>{p.text}</Text>
              </ListItem>
            ))}
          </List>
        )}
        {fixes.considerNext.length > 0 && (
          <Stack space="space.075">
            <Text>
              <Strong>Consider next</Strong>
            </Text>
            <List type="ordered">
              {fixes.considerNext.map((c) => (
                <ListItem key={c}>
                  <Text>{c}</Text>
                </ListItem>
              ))}
            </List>
          </Stack>
        )}
      </Stack>
    </Box>
  );
}

function TimelineEntry({ item, index }: { item: TrailItem; index: number }) {
  return (
    <Box xcss={item.current ? currentCard : card}>
      <Stack space="space.075">
        <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance="neutral">{`#${index}`}</Lozenge>
            <Strong>{fmtDate(item.reportedAt)}</Strong>
            {item.station && <Text color="color.text.subtle">{item.station}</Text>}
            <Link href={`/browse/${item.key}`}>{item.key}</Link>
            {item.current && <Lozenge appearance="inprogress">Viewing</Lozenge>}
          </Inline>
          <Inline space="space.100" alignBlock="center">
            {item.score !== undefined && (
              <Tooltip content="Text similarity to the write-up you are viewing, after expanding abbreviations">
                <Lozenge appearance="discovery">{`${Math.round(item.score * 100)}% match`}</Lozenge>
              </Tooltip>
            )}
            <Lozenge appearance={statusAppearance(item.statusCategory)}>{item.status}</Lozenge>
          </Inline>
        </Inline>
        <Text>
          <Strong>{item.summary}</Strong>
        </Text>
        {item.correctiveAction ? (
          <Text color="color.text.subtle">{`Fix tried: ${item.correctiveAction}`}</Text>
        ) : item.deferralLabel ? (
          <Inline space="space.100" alignBlock="center">
            <Text color="color.text.subtle">Deferred</Text>
            <DeferralLozenge item={item} />
          </Inline>
        ) : (
          <Text color="color.text.subtlest">No corrective action yet</Text>
        )}
      </Stack>
    </Box>
  );
}

export function TrailBody({ trail }: { trail: Trail }) {
  if (trail.mode === 'error') {
    return (
      <SectionMessage appearance="warning" title="Squawk Trail is unavailable">
        <Text>{trail.message}</Text>
      </SectionMessage>
    );
  }
  if (trail.mode === 'not-ready') {
    return (
      <EmptyState
        header="Squawk Back is not set up yet"
        description="A Jira admin can set it up in a minute from Apps → Manage apps → Squawk Back, including one-click sample fleet data."
      />
    );
  }
  if (trail.mode === 'other') {
    return <Text color="color.text.subtle">Squawk Trail appears on write-ups in the Tech Log project.</Text>;
  }
  if (trail.mode === 'no-access') {
    return <Text color="color.text.subtle">You don't have access to the Tech Log project. Ask a Jira admin for Browse projects permission.</Text>;
  }
  return <TrailFull trail={trail} />;
}


import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  EmptyState,
  Heading,
  Inline,
  Lozenge,
  Pressable,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  Tooltip,
  xcss,
} from '@forge/react';
import { router } from '@forge/bridge';
import { call } from './call';
import { fmtShort } from './format';
import type { FleetCell, FleetView } from '../backend/reliability';

type Ready = Extract<FleetView, { mode: 'ready' }>;

const go = (href: string) => () => void router.navigate(href);

/* ---------- styles ---------- */

const page = xcss({ maxWidth: '1180px', paddingBlockEnd: 'space.600' });

const cardStyle = {
  padding: 'space.300',
  borderRadius: 'border.radius.300',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  backgroundColor: 'color.background.input',
} as const;
const card = xcss(cardStyle);
const halfCard = xcss({ ...cardStyle, flexGrow: 1, width: '360px', minWidth: '360px' });
const heatScroll = xcss({ overflowX: 'auto', paddingBlockEnd: 'space.050' });

const tileBase = {
  flexGrow: 1,
  paddingInline: 'space.250',
  paddingBlock: 'space.200',
  borderRadius: 'border.radius.300',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  minWidth: '150px',
  ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' },
} as const;
const tile = xcss({ ...tileBase, borderColor: 'color.border', backgroundColor: 'color.background.input' });
const tileDanger = xcss({
  ...tileBase,
  borderColor: 'color.border.danger',
  backgroundColor: 'color.background.danger',
  ':hover': { backgroundColor: 'color.background.danger.hovered' },
});
const tileWarning = xcss({
  ...tileBase,
  borderColor: 'color.border.warning',
  backgroundColor: 'color.background.warning',
  ':hover': { backgroundColor: 'color.background.warning.hovered' },
});

const CELL = '32px';
const cellBase = {
  width: CELL,
  height: '28px',
  borderRadius: 'border.radius.100',
  textAlign: 'center',
  paddingBlock: 'space.050',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderColor: 'color.border.inverse',
} as const;
const cellEmpty = xcss({ ...cellBase, backgroundColor: 'color.background.accent.gray.subtlest' });
const cellShades = [
  xcss({ ...cellBase, backgroundColor: 'color.background.accent.blue.subtlest', ':hover': { borderColor: 'color.border.focused' } }),
  xcss({ ...cellBase, backgroundColor: 'color.background.accent.blue.subtler', ':hover': { borderColor: 'color.border.focused' } }),
  xcss({ ...cellBase, backgroundColor: 'color.background.accent.blue.subtle', ':hover': { borderColor: 'color.border.focused' } }),
  xcss({ ...cellBase, backgroundColor: 'color.background.accent.blue.bolder', ':hover': { borderColor: 'color.border.focused' } }),
];
const cellChronic = xcss({
  ...cellBase,
  backgroundColor: 'color.background.accent.red.subtle',
  borderWidth: 'border.width.outline',
  borderColor: 'color.border.danger',
  ':hover': { backgroundColor: 'color.background.accent.red.bolder' },
});
const cellClosed = xcss({
  ...cellBase,
  backgroundColor: 'color.background.accent.orange.subtler',
  ':hover': { borderColor: 'color.border.focused' },
});
const tailCol = xcss({ width: '84px', paddingInlineEnd: 'space.100' });
const linkish = xcss({
  borderRadius: 'border.radius.100',
  paddingInline: 'space.050',
  backgroundColor: 'color.background.neutral.subtle',
  ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' },
});
const headCell = xcss({ width: CELL, textAlign: 'center', backgroundColor: 'color.background.neutral.subtle', ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' }, borderRadius: 'border.radius.100' });
const legendSwatch = (style: ReturnType<typeof xcss>) => <Box xcss={style} />;
const swatch = { width: '16px', height: '16px', borderRadius: 'border.radius.100' } as const;
const swLow = xcss({ ...swatch, backgroundColor: 'color.background.accent.blue.subtlest' });
const swMid = xcss({ ...swatch, backgroundColor: 'color.background.accent.blue.subtle' });
const swHigh = xcss({ ...swatch, backgroundColor: 'color.background.accent.blue.bolder' });
const swChronic = xcss({ ...swatch, backgroundColor: 'color.background.accent.red.subtle', borderColor: 'color.border.danger', borderStyle: 'solid', borderWidth: 'border.width.outline' });
const swClosed = xcss({ ...swatch, backgroundColor: 'color.background.accent.orange.subtler' });

const row = xcss({
  padding: 'space.150',
  borderRadius: 'border.radius.200',
  width: '100%',
  backgroundColor: 'color.background.neutral.subtle',
  textAlign: 'start',
  ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' },
});

/* ---------- pieces ---------- */

function StatTile(props: { value: string; label: string; hint: string; href: string; tone?: 'danger' | 'warning' }) {
  const style = props.tone === 'danger' ? tileDanger : props.tone === 'warning' ? tileWarning : tile;
  return (
    <Pressable xcss={style} onClick={go(props.href)}>
      <Stack space="space.050">
        <Heading size="xlarge">{props.value}</Heading>
        <Text weight="semibold">{props.label}</Text>
        <Text size="small" color="color.text.subtle">
          {props.hint}
        </Text>
      </Stack>
    </Pressable>
  );
}

function cellStyle(c: FleetCell, max: number) {
  if (c.chronic === 'open') return cellChronic;
  if (c.chronic === 'closed') return cellClosed;
  if (!c.count) return cellEmpty;
  const ratio = c.count / Math.max(max, 4);
  return cellShades[Math.min(3, Math.floor(ratio * 4))];
}

function cellTip(tail: string, ataLabel: string, c: FleetCell) {
  const n = `${c.count} write-up${c.count === 1 ? '' : 's'}`;
  const tag = c.chronic === 'open' ? ' · open chronic defect' : c.chronic === 'closed' ? ' · chronic defect closed' : '';
  return `${tail} · ${ataLabel} · ${n}${tag}`;
}

function HeatMap({ view }: { view: Ready }) {
  const label = (ata: string) => {
    const t = view.atas.find((a) => a.ata === ata)?.title;
    return t ? `ATA ${ata} ${t}` : `ATA ${ata}`;
  };
  return (
    <Box xcss={card}>
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center" shouldWrap>
          <Stack space="space.050">
            <Heading size="medium">Where the fleet keeps breaking</Heading>
            <Text color="color.text.subtle">Write-ups per aircraft and ATA chapter. Red cells are open chronic defects. Click any cell.</Text>
          </Stack>
          <Inline space="space.150" alignBlock="center">
            <Inline space="space.050" alignBlock="center">
              {legendSwatch(swLow)}
              {legendSwatch(swMid)}
              {legendSwatch(swHigh)}
              <Text size="small" color="color.text.subtle">
                fewer → more
              </Text>
            </Inline>
            <Inline space="space.050" alignBlock="center">
              {legendSwatch(swChronic)}
              <Text size="small" color="color.text.subtle">
                chronic open
              </Text>
            </Inline>
            <Inline space="space.050" alignBlock="center">
              {legendSwatch(swClosed)}
              <Text size="small" color="color.text.subtle">
                chronic closed
              </Text>
            </Inline>
          </Inline>
        </Inline>

        <Box xcss={heatScroll}>
        <Stack space="space.025">
          <Inline space="space.025" alignBlock="end">
            <Box xcss={tailCol}>
              <Text size="small" color="color.text.subtle">
                Aircraft
              </Text>
            </Box>
            {view.atas.map((a) => (
              <Tooltip key={a.ata} content={label(a.ata)}>
                <Pressable xcss={headCell} onClick={go(a.href)}>
                  <Text size="small" weight={a.openChronic ? 'bold' : 'medium'} color={a.openChronic ? 'color.text.danger' : 'color.text.subtle'}>
                    {a.ata}
                  </Text>
                </Pressable>
              </Tooltip>
            ))}
          </Inline>
          {view.rows.map((r) => (
            <Inline key={r.tail} space="space.025" alignBlock="center">
              <Box xcss={tailCol}>
                <Tooltip content={`${r.writeUps30d} write-ups in the last 30 days`}>
                  <Pressable xcss={linkish} onClick={go(r.href)}>
                    <Text weight="semibold">{r.tail}</Text>
                  </Pressable>
                </Tooltip>
              </Box>
              {r.cells.map((c) => (
                <Tooltip key={c.ata} content={cellTip(r.tail, label(c.ata), c)}>
                  <Pressable xcss={cellStyle(c, view.max)} onClick={c.count ? go(c.href) : undefined} isDisabled={!c.count}>
                    {c.count ? (
                      <Text
                        size="small"
                        weight={c.chronic === 'open' ? 'bold' : 'medium'}
                        color={cellStyle(c, view.max) === cellShades[3] ? 'color.text.inverse' : c.chronic === 'open' ? 'color.text.danger' : 'color.text'}
                      >
                        {String(c.count)}
                      </Text>
                    ) : null}
                  </Pressable>
                </Tooltip>
              ))}
            </Inline>
          ))}
        </Stack>
        </Box>
      </Stack>
    </Box>
  );
}

const plainSummary = (s: string) => s.replace(/^N\w+ · ATA \d+ · /, '');

function ChronicList({ view }: { view: Ready }) {
  return (
    <Box xcss={halfCard}>
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center">
          <Heading size="small">Top chronic defects</Heading>
          <Pressable xcss={linkish} onClick={go(view.links.chronic)}>
            <Text size="small" color="color.link">
              View all
            </Text>
          </Pressable>
        </Inline>
        {view.chronics.length ? (
          <Stack space="space.050">
            {view.chronics.map((c) => (
              <Pressable key={c.key} xcss={row} onClick={go(`/browse/${c.key}`)}>
                <Stack space="space.050">
                  <Inline space="space.100" alignBlock="center" shouldWrap>
                    <Lozenge appearance="removed" isBold>
                      Chronic
                    </Lozenge>
                    <Text weight="semibold">{c.tail}</Text>
                    <Text color="color.text.subtle">ATA {c.ata}</Text>
                    {c.escalate ? <Lozenge appearance="new">Engineering review</Lozenge> : null}
                  </Inline>
                  <Text>{plainSummary(c.summary)}</Text>
                  <Text size="small" color="color.text.subtle">
                    {c.key} · {c.headline} · last {fmtShort(c.lastReported)}
                  </Text>
                </Stack>
              </Pressable>
            ))}
          </Stack>
        ) : (
          <Text color="color.text.subtle">No open chronic defects. Repeats will show here as soon as one is found.</Text>
        )}
      </Stack>
    </Box>
  );
}

function DeferralList({ view }: { view: Ready }) {
  return (
    <Box xcss={halfCard}>
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center">
          <Heading size="small">MEL deferrals due</Heading>
          <Text size="small" color="color.text.subtle">
            overdue and next 7 days
          </Text>
        </Inline>
        {view.deferrals.length ? (
          <Stack space="space.050">
            {view.deferrals.map((d) => (
              <Pressable key={d.key} xcss={row} onClick={go(`/browse/${d.key}`)}>
                <Stack space="space.050">
                  <Inline space="space.100" alignBlock="center" shouldWrap>
                    <Lozenge
                      appearance={d.state === 'overdue' ? 'removed' : d.state === 'ok' ? 'default' : 'moved'}
                      isBold={d.state === 'overdue'}
                    >
                      {d.category} · {d.label}
                    </Lozenge>
                    <Text weight="semibold">{d.tail}</Text>
                    <Text color="color.text.subtle">ATA {d.ata}</Text>
                  </Inline>
                  <Text>{d.summary}</Text>
                  <Text size="small" color="color.text.subtle">
                    {d.key}
                  </Text>
                </Stack>
              </Pressable>
            ))}
          </Stack>
        ) : (
          <Text color="color.text.subtle">No open deferrals due in the next 7 days.</Text>
        )}
      </Stack>
    </Box>
  );
}

function Dashboard({ view }: { view: Ready }) {
  const s = view.stats;
  return (
    <Stack space="space.300">
      <Inline space="space.200" shouldWrap>
        <StatTile
          value={`${s.repeatRate30d}%`}
          label="30-day repeat rate"
          hint={`of ${s.writeUps30d} write-ups matched an earlier one`}
          href={view.links.repeats}
        />
        <StatTile value={String(s.openChronic)} label="Open chronic defects" hint="same fault, same aircraft, again" href={view.links.chronic} />
        <StatTile
          value={String(s.overdueDeferrals)}
          label="Deferrals overdue"
          hint={s.overdueDeferrals ? 'past the MEL limit' : 'all within MEL limits'}
          href={view.links.overdue}
          tone={s.overdueDeferrals ? 'danger' : undefined}
        />
        <StatTile
          value={String(s.dueSoonDeferrals)}
          label="Due within 3 days"
          hint="MEL deferrals to clear soon"
          href={view.links.dueSoon}
          tone={s.dueSoonDeferrals ? 'warning' : undefined}
        />
      </Inline>
      <HeatMap view={view} />
      <Inline space="space.300" alignBlock="start" shouldWrap>
        <ChronicList view={view} />
        <DeferralList view={view} />
      </Inline>
    </Stack>
  );
}

function App() {
  const [view, setView] = useState<FleetView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<FleetView>('getFleetView')
      .then(setView)
      .catch(() => setError('The fleet view could not be loaded. Refresh the page to try again.'));
  }, []);

  return (
    <Box xcss={page}>
      <Stack space="space.300">
        <Stack space="space.100">
          <Inline space="space.150" alignBlock="center" shouldWrap>
            <Text color="color.text.subtle">
              Repeat defects, chronic faults and MEL deferrals across the fleet. Decision support only, not a certified maintenance
              record.
            </Text>
            {view?.mode === 'ready' ? <Lozenge>{`${view.stats.aircraft} aircraft · ${view.stats.writeUps} write-ups`}</Lozenge> : null}
          </Inline>
        </Stack>

        {error ? (
          <SectionMessage appearance="error" title="Something went wrong">
            <Text>{error}</Text>
          </SectionMessage>
        ) : !view ? (
          <Inline space="space.100" alignBlock="center">
            <Spinner size="medium" />
            <Text color="color.text.subtle">Reading the fleet…</Text>
          </Inline>
        ) : view.mode === 'ready' ? (
          <Dashboard view={view} />
        ) : (
          <EmptyState
            header={view.mode === 'not-ready' ? 'Squawk Back is not set up yet' : 'No write-ups yet'}
            description={
              view.mode === 'not-ready'
                ? 'A Jira admin can load a fictional sample fleet in one click from Apps → Manage apps → Squawk Back.'
                : `The ${view.projectKey} Tech Log has no write-ups yet. Log a squawk, or load the sample fleet from the Squawk Back admin page.`
            }
          />
        )}
        {view?.mode === 'ready' ? (
          <Text size="small" color="color.text.subtlest">
            <Strong>Updated</Strong> {fmtShort(view.updatedAt)} · All sample data is fictional.
          </Text>
        ) : null}
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

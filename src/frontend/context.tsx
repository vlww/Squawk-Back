import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Inline,
  Link,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Spinner,
  Stack,
  Text,
  xcss,
} from '@forge/react';
import { rovo } from '@forge/bridge';
import { localizeTrail } from '../shared/localize';
import type { Trail, TrailReady } from '../shared/types';
import { call } from './call';
import { chapterLabel, DeferralLozenge, RepeatLozenge, TrailBody } from './ui/trail-view';

function App() {
  const [trail, setTrail] = useState<Trail | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    call<Trail>('getTrail')
      .then((t) => setTrail(t.mode === 'squawk' || t.mode === 'chronic' ? localizeTrail(t) : t))
      .catch(() => setTrail({ mode: 'error', message: 'Could not load repeat status. Refresh to try again.' }));
  }, []);

  if (!trail) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading" />
        <Text color="color.text.subtle">Checking for repeats…</Text>
      </Inline>
    );
  }
  if (trail.mode !== 'squawk' && trail.mode !== 'chronic') return <TrailBody trail={trail} />;

  return (
    <>
      <Glance trail={trail} onOpen={() => setOpen(true)} />
      <ModalTransition>
        {open && (
          <Modal onClose={() => setOpen(false)} width="x-large">
            <ModalHeader>
              <ModalTitle>{`Squawk Trail · ${trail.tail} · ${chapterLabel(trail)}`}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <TrailBody trail={trail} />
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setOpen(false)}>
                Close
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </>
  );
}

const brand = xcss({
  padding: 'space.150',
  borderRadius: 'border.radius.200',
  backgroundColor: 'color.background.accent.purple.subtlest',
  borderLeftWidth: 'border.width.outline',
  borderLeftStyle: 'solid',
  borderLeftColor: 'color.border.accent.purple',
});

function askSquawkBox(trail: TrailReady) {
  const prompt =
    trail.repeatStatus === 'first'
      ? `What's the recent history of ${trail.tail}?`
      : `What's been tried on ${trail.tail}'s ATA ${trail.ata} problem?`;
  rovo.open({ type: 'forge', agentKey: 'squawk-box', agentName: 'Squawk Box', prompt }).catch(() => undefined);
}

function Glance({ trail, onOpen }: { trail: TrailReady; onOpen: () => void }) {
  const isChronic = trail.mode === 'chronic';
  const detail = trail.badge.includes('·') ? trail.badge.split('·')[1].trim() : undefined;
  return (
    <Box xcss={brand}>
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <RepeatLozenge status={trail.repeatStatus} />
        {isChronic ? (
          trail.fixes && <Text>{trail.fixes.headline}</Text>
        ) : (
          detail && <Text>{detail}</Text>
        )}
      </Inline>

      {!isChronic && trail.chronic && (
        <Text>
          Tracked as <Link href={`/browse/${trail.chronic.key}`}>{trail.chronic.key}</Link>
        </Text>
      )}

      {trail.self?.deferralLabel && (
        <Inline space="space.100" alignBlock="center">
          <Text color="color.text.subtle">Deferral</Text>
          <DeferralLozenge item={trail.self} />
        </Inline>
      )}

      {trail.fixes?.escalate && (
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance="moved">Engineering review</Lozenge>
          <Text size="small" color="color.text.subtle">
            {trail.fixes.failedFixes > 0 ? `${trail.fixes.failedFixes} fixes did not hold` : 'Recurring fault'}
          </Text>
        </Inline>
      )}

      {trail.repeatStatus === 'first' && !isChronic && (
        <Text size="small" color="color.text.subtle">
          {`No similar write-up on ${trail.tail} in ATA ${trail.ata} in the last ${trail.windowDays} days.`}
        </Text>
      )}

      <Button appearance="default" onClick={onOpen} shouldFitContainer>
        {trail.group.length > 1 ? 'Open full Squawk Trail' : `View ${trail.tail} history`}
      </Button>
      <Button appearance="discovery" onClick={() => askSquawkBox(trail)} shouldFitContainer>
        Ask Squawk Box
      </Button>
    </Stack>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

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
import { rovo, router, view } from '@forge/bridge';
import { localizeTrail } from '../shared/localize';
import type { Trail, TrailReady } from '../shared/types';
import { call, CONSENT_TEXT, needsConsent } from './call';
import { chapterLabel, DeferralLozenge, RepeatLozenge, TrailBody } from './ui/trail-view';

let projectKey: string | undefined;

/** Squawk Back home, inside this project (the Tech Log project page). */
function goHome() {
  void router.navigate(
    projectKey ? { target: 'module', moduleKey: 'squawk-back-project', projectKey } : { target: 'module', moduleKey: 'fleet-reliability' },
  );
}

function HomeLink() {
  return (
    <Button appearance="subtle" onClick={goHome}>
      Squawk Back home →
    </Button>
  );
}

function App() {
  const [trail, setTrail] = useState<Trail | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    view
      .getContext()
      .then((ctx: any) => (projectKey = ctx?.extension?.project?.key))
      .catch(() => undefined);
    call<Trail>('getTrail')
      .then((t) => setTrail(t.mode === 'squawk' || t.mode === 'chronic' ? localizeTrail(t) : t))
      .catch((e) => setTrail({ mode: 'error', message: needsConsent(e) ? CONSENT_TEXT : 'Could not load repeat status. Refresh to try again.' }));
  }, []);

  if (!trail) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading" />
        <Text color="color.text.subtle">Checking for repeats…</Text>
      </Inline>
    );
  }
  if (trail.mode !== 'squawk' && trail.mode !== 'chronic') {
    return (
      <Stack space="space.100">
        <TrailBody trail={trail} />
        <HomeLink />
      </Stack>
    );
  }

  return (
    <>
      <GlanceWithHome trail={trail} onOpen={() => setOpen(true)} />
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
  backgroundColor: 'elevation.surface.raised',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
});

function askSquawkBox(trail: TrailReady) {
  const prompt =
    trail.repeatStatus === 'first'
      ? `What's the recent history of ${trail.tail}?`
      : `What's been tried on ${trail.tail}'s ATA ${trail.ata} problem?`;
  rovo.open({ type: 'forge', agentKey: 'squawk-box-agent', agentName: 'Squawk Box', prompt }).catch(() => undefined);
}

function Glance({ trail, onOpen }: { trail: TrailReady; onOpen: () => void }) {
  const count = trail.badge.split('·')[1]?.trim();
  const failed = trail.fixes?.failedFixes ?? 0;
  return (
    <Box xcss={brand}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          {trail.repeatStatus === 'chronic' ? (
            <Lozenge appearance="removed" isBold>{`Chronic${count ? ` · ${count}` : ''}`}</Lozenge>
          ) : trail.repeatStatus === 'possible' ? (
            <Lozenge appearance="moved" isBold>Possible repeat</Lozenge>
          ) : (
            <Lozenge>No repeats</Lozenge>
          )}
          {trail.fixes?.escalate && <Lozenge appearance="moved">Engineering review</Lozenge>}
        </Inline>

        {(failed > 0 || (trail.mode !== 'chronic' && trail.chronic)) && (
          <Inline space="space.100" alignBlock="center" shouldWrap>
            {failed > 0 && <Text>{`${failed} fix${failed === 1 ? '' : 'es'} failed`}</Text>}
            {trail.mode !== 'chronic' && trail.chronic && <Link href={`/browse/${trail.chronic.key}`}>{trail.chronic.key}</Link>}
          </Inline>
        )}

        {trail.self?.deferralLabel && <DeferralLozenge item={trail.self} />}

        <Inline space="space.100">
          <Button appearance="default" onClick={onOpen}>
            {trail.group.length > 1 ? 'View trail' : 'History'}
          </Button>
          <Button appearance="discovery" onClick={() => askSquawkBox(trail)}>
            Ask Squawk Box
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
}

function GlanceWithHome(props: { trail: TrailReady; onOpen: () => void }) {
  return (
    <Stack space="space.100">
      <Glance {...props} />
      <Box>
        <HomeLink />
      </Box>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

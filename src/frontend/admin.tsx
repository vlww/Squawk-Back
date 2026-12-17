import React, { useCallback, useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  HelperMessage,
  Icon,
  Inline,
  Label,
  LinkButton,
  List,
  ListItem,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  Textfield,
  xcss,
} from '@forge/react';
import { router } from '@forge/bridge';
import { call, CONSENT_TEXT, needsConsent } from './call';
import type { DetectionConfig } from '../engine';
import type { JobState } from '../backend/store';
import type { Check } from '../backend/checks';

interface Status {
  checks?: Check[];
  project?: { key: string; name: string };
  chronicIsParent?: boolean;
  counts?: { squawks: number; chronic: number };
  job?: JobState;
  config: DetectionConfig;
  /** Set when the user is not a Jira admin; nothing else is returned then. */
  noAccess?: boolean;
  message?: string;
}

const panel = xcss({
  padding: 'space.300',
  borderRadius: 'border.radius.300',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  backgroundColor: 'color.background.input',
});

const page = xcss({ maxWidth: '880px' });

const stat = xcss({
  paddingInline: 'space.200',
  paddingBlock: 'space.150',
  borderRadius: 'border.radius.200',
  backgroundColor: 'color.background.neutral',
  minWidth: '140px',
});

const isBusy = (job?: JobState) => job?.status === 'queued' || job?.status === 'running';

function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const s = await call<Status>('getStatus');
      setStatus(s);
      setError(null);
      if (isBusy(s.job)) timer.current = setTimeout(refresh, 2000);
    } catch (e) {
      setError(needsConsent(e) ? CONSENT_TEXT : 'Squawk Back could not read its status. Refresh the page to try again.');
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refresh]);

  const start = async (kind: 'load' | 'rescan' | 'reset') => {
    try {
      const res = await call<{ ok: boolean; message?: string }>('startJob', { kind });
      if (!res.ok) setError(res.message ?? 'Could not start.');
    } catch {
      setError('The job could not be started. Please try again in a moment.');
    }
    await refresh();
  };

  return (
    <Box xcss={page}>
      <Stack space="space.300">
        <Stack space="space.100">
          <Text>
            A <Strong>squawk</Strong> is a defect write-up. Squawk Back spots the same fault coming back on the same
            aircraft, even in different words, and groups it as a <Strong>Chronic Defect</Strong>.
          </Text>
        </Stack>

        {error && (
          <SectionMessage appearance="error" title="Something went wrong">
            <Text>{error}</Text>
          </SectionMessage>
        )}

        {!status ? (
          <Inline space="space.100" alignBlock="center">
            <Spinner size="small" label="Loading" />
            <Text color="color.text.subtle">Loading…</Text>
          </Inline>
        ) : status.noAccess ? (
          <SectionMessage appearance="information" title="Jira admins only">
            <Text>{status.message ?? 'Only a Jira admin can manage Squawk Back.'}</Text>
          </SectionMessage>
        ) : (
          <>
            {status.checks && <ChecklistPanel checks={status.checks} />}
            <FleetPanel status={status} onStart={start} />
            <SettingsPanel status={status} onSaved={refresh} onRescan={() => start('rescan')} />
            <AboutPanel />
          </>
        )}
      </Stack>
    </Box>
  );
}

const checkIcon: Record<Check['state'], { glyph: any; color: any; text: string }> = {
  ok: { glyph: 'check-circle', color: 'color.icon.success', text: 'Ready' },
  todo: { glyph: 'radio', color: 'color.icon.subtle', text: 'To do' },
  waiting: { glyph: 'recent', color: 'color.icon.information', text: 'Waiting' },
  unknown: { glyph: 'question-circle', color: 'color.icon.warning', text: 'Check' },
};

const checkRow = xcss({ paddingBlock: 'space.075' });

function ChecklistPanel({ checks }: { checks: Check[] }) {
  const done = checks.filter((c) => c.state === 'ok').length;
  return (
    <Box xcss={panel}>
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center">
          <Heading size="medium">Setup status</Heading>
          <Text color="color.text.subtle">{`${done} of ${checks.length} ready`}</Text>
        </Inline>
        <Stack space="space.0">
          {checks.map((c) => {
            const look = checkIcon[c.state];
            return (
              <Box key={c.id} xcss={checkRow}>
                <Inline space="space.150" alignBlock="start">
                  <Icon glyph={look.glyph} label={look.text} color={look.color} />
                  <Stack space="space.025">
                    <Text weight="semibold">{c.label}</Text>
                    <Text size="small" color="color.text.subtle">
                      {c.detail}
                    </Text>
                  </Stack>
                </Inline>
              </Box>
            );
          })}
        </Stack>
      </Stack>
    </Box>
  );
}

function FleetPanel({ status, onStart }: { status: Status; onStart: (k: 'load' | 'rescan' | 'reset') => void }) {
  const job = status.job;
  const busy = isBusy(job);
  const [confirmReset, setConfirmReset] = useState(false);
  const empty = !status.counts?.squawks;
  return (
    <Box xcss={panel}>
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center">
          <Heading size="medium">{empty ? 'Get started in one click' : 'Sample fleet'}</Heading>
          {status.project ? <Lozenge appearance="success">Tech Log ready</Lozenge> : <Lozenge>Not set up</Lozenge>}
        </Inline>
        <Text>
          10 fictional aircraft, about 150 write-ups, 8 hidden repeat defects. The first load also creates the Tech Log
          project. About two minutes.
        </Text>

        {status.counts && !empty && (
          <Inline space="space.150" shouldWrap>
            <Box xcss={stat}>
              <Stack space="space.0">
                <Heading size="large">{String(status.counts.squawks)}</Heading>
                <Text color="color.text.subtle">write-ups</Text>
              </Stack>
            </Box>
            <Box xcss={stat}>
              <Stack space="space.0">
                <Heading size="large">{String(status.counts.chronic)}</Heading>
                <Text color="color.text.subtle">chronic defects</Text>
              </Stack>
            </Box>
          </Inline>
        )}

        {busy && job && (
          <Stack space="space.100">
            <ProgressBar value={Math.max(0.02, job.progress / 100)} ariaLabel="Job progress" />
            <Text color="color.text.subtle">{job.step}…</Text>
          </Stack>
        )}

        {job?.status === 'done' && job.result && (
          <SectionMessage appearance="success" title={job.kind === 'load' ? 'Sample fleet loaded' : job.kind === 'reset' ? 'Sample data reset' : 'Re-scan complete'}>
            <Text>
              {job.kind === 'load'
                ? job.result.created
                  ? `${job.result.created} write-ups created${job.result.existing ? `, ${job.result.existing} were already there` : ''}. `
                  : `All ${job.result.existing ?? 0} sample write-ups were already loaded. `
                : ''}
              {`${job.result.chronic ?? 0} chronic defects linked across ${job.result.linked ?? 0} write-ups.`}
            </Text>
          </SectionMessage>
        )}

        {job?.status === 'error' && (
          <SectionMessage appearance="error" title="The job stopped">
            <Text>{job.error}</Text>
            <Text>It is safe to run it again; finished work is kept.</Text>
          </SectionMessage>
        )}

        <Inline space="space.100" shouldWrap>
          {status.project && !empty && (
            <Button
              appearance="primary"
              isDisabled={busy}
              onClick={() => void router.navigate({ target: 'module', moduleKey: 'squawk-back-project', projectKey: status.project!.key })}
            >
              Open Squawk Back
            </Button>
          )}
          <Button appearance={empty ? 'primary' : 'default'} isDisabled={busy} onClick={() => onStart('load')}>
            {busy && job?.kind === 'load' ? 'Loading…' : empty ? 'Load sample data' : 'Load again'}
          </Button>
          {status.project && !empty && (
            <LinkButton href={`/browse/${status.project.key}`} appearance="subtle">
              Open Tech Log
            </LinkButton>
          )}
          {status.project && (
            <Button appearance="subtle" isDisabled={busy} onClick={() => setConfirmReset(true)}>
              Reset sample data
            </Button>
          )}
        </Inline>
      </Stack>
      <ModalTransition>
        {confirmReset && (
          <Modal onClose={() => setConfirmReset(false)}>
            <ModalHeader>
              <ModalTitle appearance="warning">Reset sample data?</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack space="space.100">
                <Text>
                  This deletes the sample write-ups (label squawk-back-sample) and every Chronic Defect, then loads a fresh
                  sample fleet and re-scans. Write-ups you logged yourself are kept and re-checked.
                </Text>
                <Text>Deleted work items cannot be restored.</Text>
              </Stack>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
              <Button
                appearance="warning"
                onClick={() => {
                  setConfirmReset(false);
                  onStart('reset');
                }}
              >
                Reset sample data
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </Box>
  );
}

function SettingsPanel({ status, onSaved, onRescan }: { status: Status; onSaved: () => void; onRescan: () => void }) {
  const [threshold, setThreshold] = useState(String(status.config.threshold));
  const [windowDays, setWindowDays] = useState(String(status.config.windowDays));
  const [minOccurrences, setMinOccurrences] = useState(String(status.config.minOccurrences));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = isBusy(status.job);

  const save = async () => {
    setSaving(true);
    const res = await call<{ ok: boolean; message?: string }>('saveConfig', {
      threshold: Number(threshold),
      windowDays: Number(windowDays),
      minOccurrences: Number(minOccurrences),
    }).catch(() => ({ ok: false, message: 'Settings could not be saved. Please try again.' }));
    setSaving(false);
    setMessage(res.ok ? { ok: true, text: 'Saved. New write-ups use these settings.' } : { ok: false, text: res.message ?? 'Not saved.' });
    if (res.ok) onSaved();
  };

  return (
    <Box xcss={panel}>
      <Stack space="space.200">
        <Heading size="medium">Detection settings</Heading>
        <Text>
          When a write-up is created, Squawk Back compares it with earlier write-ups on the same aircraft and ATA chapter.
        </Text>
        <Inline space="space.300" shouldWrap>
          <Stack space="space.050">
            <Label labelFor="threshold">Similarity threshold</Label>
            <Textfield id="threshold" value={threshold} onChange={(e) => setThreshold(e.target.value)} width={120} />
            <HelperMessage>0.10–0.95. Default 0.45.</HelperMessage>
          </Stack>
          <Stack space="space.050">
            <Label labelFor="window">Look-back window (days)</Label>
            <Textfield id="window" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} width={120} />
            <HelperMessage>Default 30.</HelperMessage>
          </Stack>
          <Stack space="space.050">
            <Label labelFor="occurrences">Write-ups to call it chronic</Label>
            <Textfield id="occurrences" value={minOccurrences} onChange={(e) => setMinOccurrences(e.target.value)} width={120} />
            <HelperMessage>Default 2.</HelperMessage>
          </Stack>
        </Inline>
        {message && (
          <SectionMessage appearance={message.ok ? 'success' : 'warning'}>
            <Text>{message.text}</Text>
          </SectionMessage>
        )}
        <Inline space="space.100">
          <Button onClick={save} isDisabled={saving}>
            Save settings
          </Button>
          <Button onClick={onRescan} isDisabled={busy || !status.project}>
            Re-scan Tech Log
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
}

function AboutPanel() {
  return (
    <Box xcss={panel}>
      <Stack space="space.150">
        <Heading size="medium">How it works</Heading>
        <List type="ordered">
          <ListItem>
            <Text>
              Shorthand is expanded (<Strong>HYD PRESS LO L SYS</Strong> → hydraulic pressure low left system) and synonyms
              are folded (caution, light and message all mean an alert).
            </Text>
          </ListItem>
          <ListItem>
            <Text>Write-ups are compared with TF-IDF cosine similarity, weighting component names above generic words.</Text>
          </ListItem>
          <ListItem>
            <Text>Matches are linked as Repeat Defect and grouped under a Chronic Defect work item.</Text>
          </ListItem>
          <ListItem>
            <Text>Every write-up gets a Squawk Trail panel: the repeat timeline, fixes tried and open deferrals.</Text>
          </ListItem>
        </List>
        <Text size="small" color="color.text.subtlest">
          Runs entirely on Atlassian: no external calls, no AI models, data stays in your Jira site. Decision support only; not a
          certified maintenance record system. Sample data is fictional.
        </Text>
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

import React, { useCallback, useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  HelperMessage,
  Inline,
  Label,
  LinkButton,
  List,
  ListItem,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  Textfield,
  xcss,
} from '@forge/react';
import { call } from './call';
import type { DetectionConfig } from '../engine';
import type { JobState } from '../backend/store';

interface Status {
  project?: { key: string; name: string };
  chronicIsParent?: boolean;
  counts?: { squawks: number; chronic: number };
  job?: JobState;
  config: DetectionConfig;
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
    } catch (e: any) {
      setError(String(e?.message ?? e));
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refresh]);

  const start = async (kind: 'load' | 'rescan' | 'reset') => {
    const res = await call<{ ok: boolean; message?: string }>('startJob', { kind });
    if (!res.ok) setError(res.message ?? 'Could not start.');
    await refresh();
  };

  return (
    <Box xcss={page}>
      <Stack space="space.300">
        <Stack space="space.100">
          <Text color="color.text.subtle">
            Catches repeat aircraft defects written up in different words, so chronic faults get a root-cause fix instead of
            another reset.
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
        ) : (
          <>
            <FleetPanel status={status} onStart={start} />
            <SettingsPanel status={status} onSaved={refresh} onRescan={() => start('rescan')} />
            <AboutPanel />
          </>
        )}
      </Stack>
    </Box>
  );
}

function FleetPanel({ status, onStart }: { status: Status; onStart: (k: 'load' | 'rescan' | 'reset') => void }) {
  const job = status.job;
  const busy = isBusy(job);
  return (
    <Box xcss={panel}>
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center">
          <Heading size="medium">Tech Log</Heading>
          {status.project ? <Lozenge appearance="success">Ready</Lozenge> : <Lozenge>Not set up</Lozenge>}
        </Inline>
        <Text>
          Load a fictional fleet of 10 aircraft (N401SB–N410SB) with about 150 write-ups from the last 60 days. Eight repeat
          defects are hidden in it, each written in different words. The first load also creates the Tech Log project, its
          fields and issue types. Loading again only adds what is missing.
        </Text>

        {status.counts && (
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

        <Inline space="space.100">
          <Button appearance="primary" isDisabled={busy} onClick={() => onStart('load')}>
            {busy && job?.kind === 'load' ? 'Loading…' : 'Load sample fleet data'}
          </Button>
          {status.project && (
            <Button appearance="subtle" isDisabled={busy} onClick={() => onStart('reset')}>
              Reset sample data
            </Button>
          )}
          {status.project && (
            <LinkButton href={`/browse/${status.project.key}`} appearance="default">
              Open Tech Log
            </LinkButton>
          )}
        </Inline>
      </Stack>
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
    });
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
          <Button appearance="primary" onClick={save} isDisabled={saving}>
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

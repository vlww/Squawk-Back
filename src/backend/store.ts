import { kvs } from '@forge/kvs';
import { DEFAULT_CONFIG, type DetectionConfig } from '../engine';
import { KV, type FieldIds } from './constants';

export interface SetupState {
  projectId: string;
  projectKey: string;
  squawkTypeId: string;
  chronicTypeId: string;
  /** True when Chronic Defect sits above Squawk in the hierarchy (real parent). */
  chronicIsParent: boolean;
  fieldIds: FieldIds;
  doneTransitionStatus?: string;
  /** Work type id → avatar id we set, so icons upload once. */
  iconsFor?: Record<string, number>;
}

export type JobKind = 'load' | 'rescan' | 'reset';

export interface JobState {
  kind: JobKind;
  status: 'queued' | 'running' | 'done' | 'error';
  step: string;
  /** 0–100 */
  progress: number;
  startedAt: string;
  finishedAt?: string;
  error?: string;
  result?: { created?: number; existing?: number; chronic?: number; linked?: number; removed?: number };
}

export async function getSetup(): Promise<SetupState | undefined> {
  return (await kvs.get<SetupState>(KV.setup)) ?? undefined;
}

export async function saveSetup(s: SetupState): Promise<void> {
  await kvs.set(KV.setup, s);
}

export async function getConfig(): Promise<DetectionConfig> {
  const stored = await kvs.get<Partial<DetectionConfig>>(KV.config);
  return { ...DEFAULT_CONFIG, ...(stored ?? {}) };
}

export async function saveConfig(c: DetectionConfig): Promise<void> {
  await kvs.set(KV.config, c);
}

export async function getJob(): Promise<JobState | undefined> {
  return (await kvs.get<JobState>(KV.job)) ?? undefined;
}

export async function saveJob(j: JobState): Promise<void> {
  await kvs.set(KV.job, j);
}

export async function updateJob(patch: Partial<JobState>): Promise<void> {
  const current = await getJob();
  if (!current) return;
  await saveJob({ ...current, ...patch });
}

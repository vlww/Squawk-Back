/** Types shared by the backend, the UI and the Rovo actions. */
import type { FixAnalysis } from '../domain/fixes';
import type { DeferralState } from '../domain/mel';

export interface CachedSquawk {
  key: string;
  summary: string;
  ata: string;
  station?: string;
  reportedAt: string;
  status: string;
  statusCategory: string;
  correctiveAction?: string;
  deferralCategory?: string;
  deferralDue?: string;
  chronicKey?: string;
  matches?: Array<{ key: string; score: number }>;
}

export interface CachedChronic {
  key: string;
  summary: string;
  ata: string;
  status: string;
  statusCategory: string;
  /** Member squawk keys, oldest first. */
  members: string[];
}

export interface TailCache {
  version: number;
  tail: string;
  updatedAt: string;
  squawks: CachedSquawk[];
  chronics: CachedChronic[];
}

export interface TrailItem {
  key: string;
  summary: string;
  reportedAt: string;
  station?: string;
  ata: string;
  status: string;
  statusCategory: string;
  correctiveAction?: string;
  deferralCategory?: string;
  deferralDue?: string;
  deferralState?: DeferralState;
  deferralLabel?: string;
  /** Similarity to the write-up being viewed (0–1). */
  score?: number;
  current?: boolean;
}

export type RepeatStatus = 'chronic' | 'possible' | 'first';

export interface TrailReady {
  mode: 'squawk' | 'chronic';
  key: string;
  tail: string;
  ata: string;
  ataTitle?: string;
  repeatStatus: RepeatStatus;
  /** "Chronic defect · 5 in 26 days" */
  badge: string;
  chronic?: { key: string; summary: string; status: string; statusCategory: string };
  group: TrailItem[];
  spanDays: number;
  fixes?: FixAnalysis;
  self?: TrailItem;
  tailHistory: TrailItem[];
  openDeferrals: TrailItem[];
  windowDays: number;
  disclaimer: string;
  cached: boolean;
}

export type Trail = { mode: 'not-ready' } | { mode: 'other' } | { mode: 'no-access' } | { mode: 'error'; message: string } | TrailReady;

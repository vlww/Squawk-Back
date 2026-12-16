import { invoke, rovo, router } from '@forge/bridge';

export function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  return invoke(name, payload) as Promise<T>;
}

export const AGENT = { key: 'squawk-box-agent', name: 'Squawk Box' };

/**
 * Open Rovo Chat on the Squawk Box agent (not the general Rovo agent),
 * with an optional question already filled in.
 */
export async function askSquawkBox(prompt?: string): Promise<boolean> {
  try {
    await rovo.open({ type: 'forge', agentKey: AGENT.key, agentName: AGENT.name, prompt });
    return true;
  } catch (e) {
    console.warn('Could not open Squawk Box', e);
    return false;
  }
}

export const go = (href: string) => void router.navigate(href);

/** Manifest keys of the home view: the global page and the Tech Log project page. */
export const HOME_MODULE = 'fleet-reliability';
export const PROJECT_MODULE = 'squawk-back-project';

/** Squawk Back home: inside the project when we know it, so the project sidebar stays. */
export const goHome = (projectKey?: string) =>
  void router.navigate(projectKey ? { target: 'module', moduleKey: PROJECT_MODULE, projectKey } : { target: 'module', moduleKey: HOME_MODULE });

/** The Tech Log's list of squawks, newest first. */
export const techLogHref = (projectKey: string) =>
  `/jira/software/c/projects/${encodeURIComponent(projectKey)}/list?jql=${encodeURIComponent(`project = ${projectKey} ORDER BY created DESC`)}`;
export const browse = (key: string) => go(`/browse/${encodeURIComponent(key)}`);
export const search = (jql: string) => go(`/issues/?jql=${encodeURIComponent(jql)}`);

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtShort(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

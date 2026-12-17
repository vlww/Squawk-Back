import { invoke } from '@forge/bridge';

/** True when a resolver failed because the user hasn't allowed the app to act as them yet. */
export function needsConsent(e: unknown): boolean {
  return /NEEDS_AUTHENTICATION|Authentication Required/i.test(String((e as any)?.message ?? e));
}

export const CONSENT_TEXT = 'Squawk Back needs your permission to read Jira as you. Reload the page and click Allow access.';

/** Typed resolver call. */
export function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  return invoke(name, payload) as unknown as Promise<T>;
}

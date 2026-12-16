import { invoke } from '@forge/bridge';

/** Typed resolver call. */
export function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  return invoke(name, payload) as unknown as Promise<T>;
}

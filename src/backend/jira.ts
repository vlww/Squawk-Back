import api, { assumeTrustedRoute, route, type Route } from '@forge/api';

/**
 * Small wrappers over the Jira REST API.
 *
 * - jiraAsUser(): as the person using the app. Every read made while a user is
 *   present (panel, sidebar, home page, admin page, Rovo) goes through it, so
 *   Jira applies that user's own permissions.
 * - jira(): as the app. Used only where no user is present (work item triggers,
 *   the background job queue) or where app-level rights are required (setup that
 *   creates the project, fields, work types and link type). Paths are built only
 *   from our own constants and Jira-issued ids/keys.
 */

/** Who a Jira call runs as. */
export type Actor = 'user' | 'app';

/** True when an asUser() call failed because the user hasn't allowed the app access yet. */
export function isNeedsAuth(e: unknown): boolean {
  return (e as any)?.name === 'NEEDS_AUTHENTICATION_ERR';
}
export class JiraError extends Error {
  constructor(
    public readonly status: number,
    public readonly method: string,
    public readonly path: string,
    public readonly body: string,
  ) {
    super(`Jira ${method} ${path} failed with ${status}: ${body.slice(0, 500)}`);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

const init = (method: Method, body?: unknown) => ({
  method,
  headers: {
    Accept: 'application/json',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
  },
  body: body !== undefined ? JSON.stringify(body) : undefined,
});

async function parse<T>(res: { ok: boolean; status: number; text: () => Promise<string> }, method: Method, path: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new JiraError(res.status, method, path, text);
  return (text ? JSON.parse(text) : undefined) as T;
}

/**
 * Jira REST call as the app. Only for code paths with no user present (triggers,
 * background jobs) or that need app-level rights (setup); see the call sites.
 */
export async function jira<T = any>(method: Method, path: string, body?: unknown): Promise<T> {
  // App-level access: callers are triggers, the job queue and setup, where no user is present.
  const res = await api.asApp().requestJira(assumeTrustedRoute(path), init(method, body));
  return parse<T>(res, method, path);
}

/**
 * Jira REST call as the current user, with a path built by the `route` tagged template.
 * If the user hasn't allowed access yet this throws Forge's NeedsAuthenticationError;
 * resolvers let it propagate so Forge shows the "Allow access" prompt.
 */
export async function jiraAsUser<T = any>(method: Method, path: Route, body?: unknown): Promise<T> {
  const res = await api.asUser().requestJira(path, init(method, body));
  return parse<T>(res, method, path.value);
}

/** Same as `jira` but returns undefined on 404 instead of throwing. */
export async function jiraOptional<T = any>(method: Method, path: string, body?: unknown): Promise<T | undefined> {
  try {
    return await jira<T>(method, path, body);
  } catch (e) {
    if (e instanceof JiraError && e.status === 404) return undefined;
    throw e;
  }
}

export const enc = encodeURIComponent;

/** Run async work over items with bounded concurrency. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Plain text -> minimal Atlassian Document Format. */
export function adf(...paragraphs: string[]) {
  return {
    type: 'doc',
    version: 1,
    content: paragraphs
      .filter((p) => p.length > 0)
      .map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
  };
}

/** Search issues with the enhanced JQL endpoint, following page tokens, as the user or the app. */
export async function searchAll(jql: string, fields: string[], properties: string[] = [], max = 1000, as: Actor = 'app'): Promise<any[]> {
  const out: any[] = [];
  let nextPageToken: string | undefined;
  do {
    const body = { jql, fields, properties, maxResults: 100, nextPageToken };
    const page: { issues: any[]; nextPageToken?: string } =
      as === 'user' ? await jiraAsUser('POST', route`/rest/api/3/search/jql`, body) : await jira('POST', '/rest/api/3/search/jql', body);
    out.push(...page.issues);
    nextPageToken = page.nextPageToken;
  } while (nextPageToken && out.length < max);
  return out;
}

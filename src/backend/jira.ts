import api, { assumeTrustedRoute } from '@forge/api';

/**
 * Small wrapper over the Jira REST API, called as the app.
 * Paths are built only from our own constants and Jira-issued ids/keys.
 */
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

export async function jira<T = any>(method: Method, path: string, body?: unknown): Promise<T> {
  const res = await api.asApp().requestJira(assumeTrustedRoute(path), {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new JiraError(res.status, method, path, text);
  return (text ? JSON.parse(text) : undefined) as T;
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

/** Search issues with the enhanced JQL endpoint, following page tokens. */
export async function searchAll(jql: string, fields: string[], properties: string[] = [], max = 1000): Promise<any[]> {
  const out: any[] = [];
  let nextPageToken: string | undefined;
  do {
    const page = await jira<{ issues: any[]; nextPageToken?: string }>('POST', '/rest/api/3/search/jql', {
      jql,
      fields,
      properties,
      maxResults: 100,
      nextPageToken,
    });
    out.push(...page.issues);
    nextPageToken = page.nextPageToken;
  } while (nextPageToken && out.length < max);
  return out;
}

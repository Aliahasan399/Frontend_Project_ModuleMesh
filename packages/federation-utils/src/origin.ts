/**
 * Origin and URL safety checks.
 *
 * Module Federation loads a remote's JavaScript into the host page. It is not a sandbox:
 * a remote from an untrusted origin runs with the same privileges as the host. These
 * helpers only keep obviously wrong entries (non-http schemes, malformed URLs) out of the
 * runtime and make the trust decision explicit in the UI.
 */

export const DEMO_ORIGINS = [
  'http://localhost:5000',
  'http://localhost:5001',
  'http://localhost:5002',
  'http://localhost:5003',
  'http://127.0.0.1:5000',
  'http://127.0.0.1:5001',
  'http://127.0.0.1:5002',
  'http://127.0.0.1:5003',
] as const;

export function parseEntryUrl(entry: string): URL | null {
  try {
    const url = new URL(entry);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url;
  } catch {
    return null;
  }
}

export function isAllowedEntry(entry: string): boolean {
  return parseEntryUrl(entry) !== null;
}

export function originOf(entry: string): string | null {
  return parseEntryUrl(entry)?.origin ?? null;
}

/**
 * Same-origin and the local demo ports are trusted by default because they are the
 * remotes shipped with this repository. Any other origin needs `trusted: true` on the
 * registry entry, which the registry UI only sets after an explicit acknowledgement.
 */
export function isTrustedOrigin(entry: string, trusted: boolean): boolean {
  const origin = originOf(entry);
  if (!origin) return false;
  if (trusted) return true;
  if (typeof window !== 'undefined' && origin === window.location.origin) return true;
  return (DEMO_ORIGINS as readonly string[]).includes(origin);
}

export function normalizeEntry(entry: string): string {
  return entry.trim();
}

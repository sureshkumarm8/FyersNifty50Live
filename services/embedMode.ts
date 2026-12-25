/**
 * EMBEDDED READ-ONLY MODE (2026-12-25).
 *
 * Inside the Android app (?embed=1) the web screens are a viewer: the phone has its own native
 * feed, and the Mac is the single writer of research data. Without this, a phone WebView pointed
 * at the Mac (USB) fed the Mac co-pilot and local Redis a second, interleaved stream next to the
 * Mac's own tab (two readings per 30 s in ticks.jsonl), and on Vercel it wrote cloud snapshots.
 *
 * installEmbedWriteGuard() wraps window.fetch once: write requests to the data sinks below are
 * answered locally with {success:true, skipped:"embedded-read-only"} and never leave the phone.
 * Reads, the Paytm login (/api/paytm-generate), AI calls and the kill switch are untouched.
 */
export const isEmbedded = (): boolean =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('embed') === '1';

/** Data sinks the embedded viewer must not write to. */
const WRITE_SINKS = [/^\/api\/save-redis-data/, /^\/api\/ops\/state/, /^\/api\/journal\//, /^\/api\/ops\/agent-note/, /^\/api\/clear-history/];

export function isBlockedWrite(url: string, method: string): boolean {
  if (method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD') return false;
  let path = url;
  try { path = new URL(url, 'http://local').pathname; } catch { /* relative */ }
  return WRITE_SINKS.some(re => re.test(path));
}

let installed = false;
export function installEmbedWriteGuard(): void {
  if (installed || !isEmbedded() || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
    if (isBlockedWrite(url, method)) {
      return Promise.resolve(new Response(JSON.stringify({ success: true, skipped: 'embedded-read-only' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return original(input as RequestInfo, init);
  };
  console.info('[Embed] read-only: Redis, co-pilot and journal writes are skipped on this device');
}

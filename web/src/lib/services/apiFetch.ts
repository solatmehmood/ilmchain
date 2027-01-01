/**
 * fetch for the role API clients. A read that drops (network change, 503) is tried once more, and one that never
 * answers fails after 45s, so the screen can offer Try Again. Writes are sent exactly once.
 */
export async function apiFetch(url: string, init: RequestInit & { method: string }): Promise<Response> {
  if (init.method !== "GET") return fetch(url, init);
  const read = () => fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
  try {
    const res = await read();
    if (res.status !== 503) return res;
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") throw e;
  }
  await new Promise((done) => setTimeout(done, 1000));
  return read();
}

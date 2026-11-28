export async function fetchJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { accept: 'application/json', 'user-agent': 'AIJobHunter/0.1 (projeto de portfolio)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('timeout');
    throw new Error((e as Error).message.startsWith('HTTP') ? (e as Error).message : 'falha de rede');
  } finally {
    clearTimeout(timer);
  }
}

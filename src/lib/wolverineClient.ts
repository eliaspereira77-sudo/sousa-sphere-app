/**
 * Motor Wolverine (Host React) — Autocura e Autocorreção de Rede
 * Aplica timeout seguro, retry com backoff exponencial e circuit breaker
 * para requisições HTTP do ecossistema SOUSA SPHERE.
 */

interface CircuitState {
  failures: number;
  openUntil: number;
}

const circuits = new Map<string, CircuitState>();

function shouldRetryStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getCircuitKey(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url.split('?')[0];
  }
}

function isCircuitOpen(key: string): boolean {
  const entry = circuits.get(key);
  if (!entry) return false;
  if (entry.openUntil > Date.now()) return true;
  if (entry.openUntil > 0) {
    circuits.set(key, { failures: 0, openUntil: 0 });
  }
  return false;
}

function recordFailure(key: string): void {
  const prev = circuits.get(key) ?? { failures: 0, openUntil: 0 };
  const failures = prev.failures + 1;
  circuits.set(key, {
    failures,
    openUntil: failures >= 3 ? Date.now() + 20_000 : 0,
  });
}

function recordSuccess(key: string): void {
  circuits.delete(key);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    circuits.clear();
  });
}

export interface WolverineFetchOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
}

export async function wolverineFetch(
  inputUrl: string,
  options: WolverineFetchOptions = {}
): Promise<Response> {
  const { timeoutMs = 10_000, retries = 2, ...fetchInit } = options;
  const resolvedUrl = inputUrl.startsWith('/')
    ? `${window.location.origin}${inputUrl}`
    : inputUrl;
  const key = getCircuitKey(resolvedUrl);

  if (isCircuitOpen(key)) {
    throw new Error('Serviço temporariamente em recuperação automática (Wolverine). Tente em alguns segundos.');
  }

  let lastError: unknown = null;
  const totalAttempts = Math.max(1, retries + 1);

  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(resolvedUrl, {
        ...fetchInit,
        signal: fetchInit.signal ?? controller.signal,
      });
      window.clearTimeout(timer);

      if (shouldRetryStatus(response.status) && attempt < totalAttempts) {
        await sleep(attempt === 1 ? 400 : 1000);
        continue;
      }

      if (response.ok || response.status < 500) {
        recordSuccess(key);
      } else {
        recordFailure(key);
      }
      return response;
    } catch (err) {
      window.clearTimeout(timer);
      lastError = err;
      if (attempt < totalAttempts) {
        await sleep(attempt === 1 ? 450 : 1100);
        continue;
      }
    }
  }

  recordFailure(key);
  throw lastError instanceof Error
    ? lastError
    : new Error('Falha de rede após tentativas de autocorreção Wolverine.');
}

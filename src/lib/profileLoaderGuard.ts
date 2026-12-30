/* SOUSA Sphere — proteção anti-loop para carregamento de perfil (SSOT <= 350 linhas). */
const CACHE_PREFIX = 'sousa_sphere_profile_';
const DEFAULT_TIMEOUT_MS = 4500;
export const CACHE_TTL_MS = 30 * 60 * 1000; // TTL30: 30 minutos
const inflightRequests = new Map<string, Promise<unknown>>();

export function lerCachePerfil<T>(handle: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + handle);
    if (!raw) return null;
    const entry = JSON.parse(raw) as T & { _cachedAt?: number };
    const cachedAt = Number(entry?._cachedAt || 0);
    const ageMs = Date.now() - cachedAt; if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !Number.isFinite(cachedAt) || ageMs < 0 || ageMs > CACHE_TTL_MS) {
      localStorage.removeItem(CACHE_PREFIX + handle);
      return null;
    }
    return entry as T;
  } catch { return null; }
}

export function salvarCachePerfil<T>(handle: string, dados: T): void {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return; try { localStorage.setItem(CACHE_PREFIX + handle, JSON.stringify({ ...dados as object, _cachedAt: Date.now() })); }
  catch { /* Cache é best effort; storage cheio/bloqueado não impede o perfil. */ }
}

export async function carregarPerfilSemLoop<T>(
  handle: string,
  fetcherFn: (handle: string, options: { signal: AbortSignal }) => Promise<T | null>,
  options: { timeoutMs?: number; onLoading?: (active: boolean) => void; onSuccess?: (data: T, meta: { fromCache: boolean }) => void; onError?: (error: unknown, info: { usedCache: boolean }) => void } = {},
): Promise<T | null> {
  const key = String(handle || '').replace(/^@/, '').toLowerCase();
  const cache = lerCachePerfil<T>(key);
  if (cache) options.onSuccess?.(cache, { fromCache: true });
  const existing = inflightRequests.get(key) as Promise<T | null> | undefined;
  if (existing) return cache || existing;
  if (cache) return cache;

  options.onLoading?.(true);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => { controller.abort(); resolve(null); }, options.timeoutMs || DEFAULT_TIMEOUT_MS);
  });
  const request = Promise.race([fetcherFn(handle, { signal: controller.signal }), timeout])
    .then((data) => {
      if (!data) throw new Error('Perfil não encontrado ou tempo limite excedido');
      salvarCachePerfil(key, data);
      options.onSuccess?.(data, { fromCache: false });
      return data;
    })
    .catch((error) => {
      options.onError?.(error, { usedCache: Boolean(cache) });
      return cache;
    })
    .finally(() => {
      if (timer) clearTimeout(timer);
      inflightRequests.delete(key);
      options.onLoading?.(false);
    });
  inflightRequests.set(key, request);
  return request;
}

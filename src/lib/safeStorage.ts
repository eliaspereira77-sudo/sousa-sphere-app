const memoryLocal = new Map<string, string>();
const memorySession = new Map<string, string>();

function getNativeStorage(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = kind === 'local' ? window.localStorage : window.sessionStorage;
    if (!storage) return null;
    return storage;
  } catch {
    return null;
  }
}

export function safeLocalGet(key: string, fallback = ''): string {
  try {
    const storage = getNativeStorage('local');
    if (storage) {
      const val = storage.getItem(key);
      if (val !== null) return val;
    }
  } catch {
    // Fallback to memory store below
  }
  return memoryLocal.has(key) ? (memoryLocal.get(key) ?? fallback) : fallback;
}

export function safeLocalSet(key: string, value: string): boolean {
  memoryLocal.set(key, value);
  try {
    const storage = getNativeStorage('local');
    if (storage) {
      storage.setItem(key, value);
      return true;
    }
  } catch {
    // Ignored safely when storage is blocked or full
  }
  return false;
}

export function safeLocalRemove(key: string): void {
  memoryLocal.delete(key);
  try {
    const storage = getNativeStorage('local');
    storage?.removeItem(key);
  } catch {
    // noop
  }
}

export function safeLocalClearAll(): void {
  memoryLocal.clear();
  try {
    const storage = getNativeStorage('local');
    storage?.clear();
  } catch {
    // noop
  }
}

export function safeSessionGet(key: string, fallback = ''): string {
  try {
    const storage = getNativeStorage('session');
    if (storage) {
      const val = storage.getItem(key);
      if (val !== null) return val;
    }
  } catch {
    // Fallback to memory store below
  }
  return memorySession.has(key) ? (memorySession.get(key) ?? fallback) : fallback;
}

export function safeSessionSet(key: string, value: string): boolean {
  memorySession.set(key, value);
  try {
    const storage = getNativeStorage('session');
    if (storage) {
      storage.setItem(key, value);
      return true;
    }
  } catch {
    // Ignored safely when sessionStorage is blocked
  }
  return false;
}

export function safeSessionRemove(key: string): void {
  memorySession.delete(key);
  try {
    const storage = getNativeStorage('session');
    storage?.removeItem(key);
  } catch {
    // noop
  }
}

export function safeSessionClearAll(): void {
  memorySession.clear();
  try {
    const storage = getNativeStorage('session');
    storage?.clear();
  } catch {
    // noop
  }
}

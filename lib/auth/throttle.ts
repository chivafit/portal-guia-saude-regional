// Camada extra contra tentativas abusivas na interface. A proteção principal é o
// limite de taxa do próprio Supabase Auth (servidor); esta só evita insistência
// no mesmo navegador: após 5 falhas em 15 min, espera crescente (30 s, 60 s, …, 15 min).
export type ThrottleStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };

const WINDOW_MS = 15 * 60 * 1000;
const FREE_ATTEMPTS = 5;
const MAX_WAIT_MS = 15 * 60 * 1000;

function read(storage: ThrottleStorage, key: string): number[] {
  try {
    const parsed = JSON.parse(storage.getItem(`gs-throttle:${key}`) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === "number") : [];
  } catch {
    return [];
  }
}

export function waitMs(storage: ThrottleStorage, key: string, now = Date.now()): number {
  const failures = read(storage, key).filter((time) => now - time < WINDOW_MS);
  if (failures.length < FREE_ATTEMPTS) return 0;
  const wait = Math.min(MAX_WAIT_MS, 30_000 * 2 ** (failures.length - FREE_ATTEMPTS));
  return Math.max(0, failures[failures.length - 1] + wait - now);
}

export function recordFailure(storage: ThrottleStorage, key: string, now = Date.now()): void {
  const failures = [...read(storage, key).filter((time) => now - time < WINDOW_MS), now].slice(-20);
  storage.setItem(`gs-throttle:${key}`, JSON.stringify(failures));
}

export function clearFailures(storage: ThrottleStorage, key: string): void {
  storage.removeItem(`gs-throttle:${key}`);
}

export function browserStorage(): ThrottleStorage {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    /* navegação privada */
  }
  const memory = new Map<string, string>();
  return { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value), removeItem: (key) => void memory.delete(key) };
}

/** Local persistence (spec §13: a JSON blob is completely fine). */

export interface RunSave {
  v: 1;
  stage: 'duel' | 'shop';
  duel: number;
  money: number;
  duelsWon: number;
  totalEarned: number;
  bestShot: number;
  owned: string[];
  locks: [number, string][];
  rails: string[];
  spinMax: number;
  spinCharges: number;
}

export interface MetaSave {
  bestShot: number;
  bestDuel: number;
}

export interface Settings {
  music: number;
  sfx: number;
}

const RUN_KEY = 'cuebound.run.v1';
const META_KEY = 'cuebound.meta.v1';
const SET_KEY = 'cuebound.settings.v1';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota — play on without saves */
  }
}

export function saveRun(data: RunSave): void {
  write(RUN_KEY, data);
}

export function loadRun(): RunSave | null {
  const s = read<RunSave>(RUN_KEY);
  return s && s.v === 1 ? s : null;
}

export function clearRun(): void {
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    /* ignore */
  }
}

export function loadMeta(): MetaSave {
  return read<MetaSave>(META_KEY) ?? { bestShot: 0, bestDuel: 0 };
}

export function updateMeta(patch: Partial<MetaSave>): MetaSave {
  const m = loadMeta();
  const next: MetaSave = {
    bestShot: Math.max(m.bestShot, patch.bestShot ?? 0),
    bestDuel: Math.max(m.bestDuel, patch.bestDuel ?? 0)
  };
  write(META_KEY, next);
  return next;
}

export function loadSettings(): Settings {
  const s = read<Settings>(SET_KEY);
  return { music: s?.music ?? 0.6, sfx: s?.sfx ?? 0.8 };
}

export function saveSettings(s: Settings): void {
  write(SET_KEY, s);
}

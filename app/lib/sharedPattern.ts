import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';

export type SharedPatternType =
  | 'plain'
  | 'stripe'
  | 'dot'
  | 'grid'
  | 'gingham'
  | 'checker'
  | 'houndstooth';

export type LabItemId = 'obi' | 'kimono' | 'zori' | 'haneri' | 'obiage';

export interface SharedPatternState {
  patternType: SharedPatternType;
  stripeDir: StripeDirection;
  dotLayout: DotLayout;
  bgColor: string;
  patternColor: string;
  primaryMm: number;
  secondaryMm: number;
  sourceItem?: LabItemId;
  updatedAt?: number;
}

const STORAGE_KEY_PATTERN = 'iro-lab:shared-pattern:v1';
const STORAGE_KEY_SYNC = 'iro-lab:pattern-sync:v1';
const STORAGE_KEY_RECENT_COLORS = 'iro-lab:recent-colors:v1';
const EVENT_NAME = 'iro-lab:shared-pattern-change';

const VALID_PATTERN_TYPES: readonly SharedPatternType[] = [
  'plain',
  'stripe',
  'dot',
  'grid',
  'gingham',
  'checker',
  'houndstooth',
];
const VALID_STRIPE_DIRS: readonly StripeDirection[] = [
  'vertical',
  'horizontal',
  'diagonal',
];
const VALID_DOT_LAYOUTS: readonly DotLayout[] = ['staggered', 'grid'];
const VALID_ITEM_IDS: readonly LabItemId[] = [
  'obi',
  'kimono',
  'zori',
  'haneri',
  'obiage',
];

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function sanitizePattern(raw: unknown): SharedPatternState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const patternType =
    typeof obj.patternType === 'string' &&
    (VALID_PATTERN_TYPES as readonly string[]).includes(obj.patternType)
      ? (obj.patternType as SharedPatternType)
      : null;
  if (!patternType) return null;

  const stripeDir: StripeDirection =
    typeof obj.stripeDir === 'string' &&
    (VALID_STRIPE_DIRS as readonly string[]).includes(obj.stripeDir)
      ? (obj.stripeDir as StripeDirection)
      : 'vertical';

  const dotLayout: DotLayout =
    typeof obj.dotLayout === 'string' &&
    (VALID_DOT_LAYOUTS as readonly string[]).includes(obj.dotLayout)
      ? (obj.dotLayout as DotLayout)
      : 'staggered';

  const bgColor = isHexColor(obj.bgColor) ? obj.bgColor : '#f6f5ec';
  const patternColor = isHexColor(obj.patternColor)
    ? obj.patternColor
    : '#163b5c';

  // 極小千鳥（1リピート 1mm・遠目は無地風）まで扱えるよう下限を 0.5 に緩和
  const primaryMm = clampNumber(obj.primaryMm, 0.5, 120, 6);
  const secondaryMm = clampNumber(obj.secondaryMm, 0, 60, 8);

  const sourceItem =
    typeof obj.sourceItem === 'string' &&
    (VALID_ITEM_IDS as readonly string[]).includes(obj.sourceItem)
      ? (obj.sourceItem as LabItemId)
      : undefined;

  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
      ? obj.updatedAt
      : undefined;

  return {
    patternType,
    stripeDir,
    dotLayout,
    bgColor,
    patternColor,
    primaryMm,
    secondaryMm,
    sourceItem,
    updatedAt,
  };
}

function emitChange(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  } catch {
    // 非対応環境では無視
  }
}

export function loadSharedPattern(): SharedPatternState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PATTERN);
    if (!raw) return null;
    return sanitizePattern(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveSharedPattern(
  pattern: SharedPatternState,
  sourceItem?: LabItemId
): void {
  if (typeof window === 'undefined') return;
  const payload: SharedPatternState = {
    patternType: pattern.patternType,
    stripeDir: pattern.stripeDir,
    dotLayout: pattern.dotLayout,
    bgColor: isHexColor(pattern.bgColor) ? pattern.bgColor : '#f6f5ec',
    patternColor: isHexColor(pattern.patternColor)
      ? pattern.patternColor
      : '#163b5c',
    primaryMm: clampNumber(pattern.primaryMm, 0.5, 120, 6),
    secondaryMm: clampNumber(pattern.secondaryMm, 0, 60, 8),
    sourceItem: sourceItem ?? pattern.sourceItem,
    updatedAt: Date.now(),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY_PATTERN, JSON.stringify(payload));
    emitChange();
  } catch {
    // ストレージ容量超過・プライベートモードでは無視
  }
}

export function clearSharedPattern(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY_PATTERN);
    emitChange();
  } catch {
    // 無視
  }
}

export function loadRecentColors(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_RECENT_COLORS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => isHexColor(v)).slice(0, 8);
  } catch {
    return [];
  }
}

export function pushRecentColor(hex: string): string[] {
  if (typeof window === 'undefined' || !isHexColor(hex)) {
    return loadRecentColors();
  }
  const normalized = hex.toLowerCase();
  const next = [
    normalized,
    ...loadRecentColors().filter((c) => c.toLowerCase() !== normalized),
  ].slice(0, 8);
  try {
    window.localStorage.setItem(STORAGE_KEY_RECENT_COLORS, JSON.stringify(next));
  } catch {
    // 無視
  }
  return next;
}

export function isPatternSyncEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SYNC);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function setPatternSyncEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_SYNC, enabled ? '1' : '0');
    emitChange();
  } catch {
    // 無視
  }
}

export function subscribeSharedPattern(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === STORAGE_KEY_PATTERN ||
      event.key === STORAGE_KEY_SYNC ||
      event.key === null
    ) {
      listener();
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener('storage', handleStorage);
  };
}

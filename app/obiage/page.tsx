'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import LabHeader from '../components/LabHeader';
import { TRADITIONAL_COLORS } from '../lib/constants';
import { getColorByHex, isLightColor } from '../lib/colors';
import { processMakeshopOrder } from '../lib/orders/makeshop';
import {
  isPatternSyncEnabled,
  loadRecentColors,
  loadSharedPattern,
  pushRecentColor,
  saveSharedPattern,
  subscribeSharedPattern,
} from '../lib/sharedPattern';
import type { SharedPatternState, SharedPatternType } from '../lib/sharedPattern';
import {
  DEFAULT_STAMP_HEIGHT_CM,
  DEFAULT_STAMP_MARGIN_END_CM,
  DEFAULT_STAMP_WIDTH_CM,
  OBIAGE_DEFAULT_END_HEX,
  OBIAGE_TRICOLOR_CM,
  buildPatternTile,
  createPlainSharedPattern,
  exportObiagePrintPng,
  exportObiagePrintSvg,
  getPrintDimensions,
  renderPrintStampPreviewDataUrl,
} from '../lib/printExport';
import type {
  ObiageTricolorPrintInput,
  PatternTileInfo,
  PrintStampOptions,
  PrintStampPosition,
  PrintStampTheme,
} from '../lib/printExport';
import { generateStripeSvg } from '../utils/geometricPatterns';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';

type ObiageMode = 'tricolor' | 'single';
type ObiageZoneId = 'sideA' | 'center' | 'sideB';
type ObiageLayerGroupId = 'back' | 'right' | 'left';
type QuadCornerKey = 'tl' | 'tr' | 'br' | 'bl';
type ShadingMode = 'none' | 'weak' | 'strong';
type MobileTabId = 'preview' | 'pattern' | 'color' | 'order';
type ColorFamily = 'all' | 'red' | 'yellow' | 'green' | 'blue' | 'purple' | 'mono';
type AdjustSubTab = 'stage' | 'mesh';
type GroupFieldKey =
  | 'widthMm'
  | 'lengthMm'
  | 'scale'
  | 'texRot'
  | 'shiftX'
  | 'shiftY'
  | 'segments'
  | 'flatRot';

interface Point2D { x: number; y: number; }
interface HomographyMatrix { a: number; b: number; c: number; d: number; e: number; f: number; g: number; h: number; valid: boolean; }
interface ObiageQuadCorners { tl: [number, number]; tr: [number, number]; br: [number, number]; bl: [number, number]; }
interface ObiageStageView {
  zoom: number;
  offsetX: number;
  offsetY: number;
}
interface ObiageLayerGroupSpec {
  id: ObiageLayerGroupId;
  shortLabel: string;
  label: string;
  filesLabel: string;
  quad: ObiageQuadCorners;
  widthMm: number;
  lengthMm: number;
  scale: number;
  texRot: number;
  shiftX: number;
  shiftY: number;
  segments: number;
  flatRot: number;
}
interface ObiagePatternOutput extends PatternTileInfo {
  bgColor: string;
  patternLabel: string;
  specSummary: string;
}
interface TricolorBlocks {
  sideA: SharedPatternState;
  center: SharedPatternState;
  sideB: SharedPatternState;
}
interface TricolorPreset { id: string; label: string; suggestedTitle: string; blocks: TricolorBlocks; }
interface SinglePreset { id: string; label: string; suggestedTitle: string; pattern: SharedPatternState; }
interface ObiageRenderLayer {
  id: string;
  src: string;
  z: number;
  groupId: ObiageLayerGroupId;
  output: ObiagePatternOutput;
  patternType: SharedPatternType;
  isBack: boolean;
}
interface SpecTokenPayload {
  m: 't' | 's';
  a: SharedPatternState;
  c: SharedPatternState;
  b: SharedPatternState;
  s: SharedPatternState;
  t?: string;
  id?: string;
  se?: 0 | 1;
  st?: PrintStampTheme;
  sp?: PrintStampPosition;
}

// 落款プレート既定値（月次スケジュールに合わせた見本・候補）
const SAMPLE_FORMAL_SERIAL = '202701-001';
const DEFAULT_PROD_YEAR_MONTH = '2027.02';
const PROD_YEAR_MONTH_PRESETS: readonly string[] = ['2027.02', '2027.04'];

const STAMP_THEME_LABELS: Record<PrintStampTheme, string> = {
  light: '生成白地',
  dark: '墨地',
  auto: '自動反転',
};

// 再調整中は true にして画面上に「サイズ・位置調整」ボタンを表示（確定後に false に戻すと ?debug=1 専用になります）
const ENABLE_ADJUST_UI_BUTTON = true;
const ADJUST_DRAFT_STORAGE_KEY = 'iro-lab:obiage-adjust-draft:v1';

// 画像全体の表示サイズ・位置（枠フィット初期値）
const INITIAL_STAGE_VIEW: ObiageStageView = {
  zoom: 1.24,
  offsetX: 0,
  offsetY: 2,
};

// 4点パース・柄サイズ位置の初期値
const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = [
  {
    id: 'back', shortLabel: '01 裏面', label: '折り返し裏（中央の裏）', filesLabel: 'obiage01.png',
    quad: { tl: [68.0, 17.0], tr: [82.0, 19.0], br: [75.0, 32.0], bl: [64.0, 29.0] },
    widthMm: 120, lengthMm: 120, scale: 100, texRot: 0, shiftX: 0, shiftY: 0, segments: 8, flatRot: 40,
  },
  {
    id: 'right', shortLabel: '02・04 右面', label: '右面・本体（02 中央＋04 端A）', filesLabel: 'obiage02.png / obiage04.png',
    quad: { tl: [83.4, 9.3], tr: [115.8, 18.9], br: [54.7, 91.7], bl: [11.1, 64.3] },
    widthMm: 160, lengthMm: 420, scale: 100, texRot: 0, shiftX: 0, shiftY: 0, segments: 14, flatRot: 40,
  },
  {
    id: 'left', shortLabel: '03・05 左面', label: '左羽根（03 中央＋05 端B）', filesLabel: 'obiage03.png / obiage05.png',
    quad: { tl: [65.0, 18.2], tr: [79.8, 34.6], br: [10.0, 69.6], bl: [-3.2, 42.8] },
    widthMm: 150, lengthMm: 440, scale: 100, texRot: 0, shiftX: 0, shiftY: 0, segments: 14, flatRot: 52,
  },
];
const INITIAL_BACK_DESAT_PCT = 35;

// 枠外の4点ハンドル（-25%〜125%）がカード内に収まってドラッグしやすくなる縮小率
const HANDLE_EDIT_VIEW_SCALE = 0.72;

// 左半分で極小（0.5mm＝1リピート1mm・遠目無地風）〜小千鳥（6mm）を細かく狙える非線形ステップ
const HOUNDSTOOTH_MM_STEPS: readonly number[] = [
  0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0,
  3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 7.0, 8.0, 9.0, 10, 12, 14, 16, 18, 20, 24, 28,
  32, 36, 42, 50, 60, 75, 90, 105, 120,
];
const OBIAGE_DEFAULT_HOUNDSTOOTH_MM = 4.5;

const OBIAGE_IMAGES = {
  back: '/obiage01.png',
  rightBase: '/obiage02.png',
  leftBase: '/obiage03.png',
  rightOverlay: '/obiage04.png',
  leftOverlay: '/obiage05.png',
};
const ALL_OBIAGE_SRCS: string[] = [
  OBIAGE_IMAGES.back,
  OBIAGE_IMAGES.rightBase,
  OBIAGE_IMAGES.leftBase,
  OBIAGE_IMAGES.rightOverlay,
  OBIAGE_IMAGES.leftOverlay,
];
const GROUP_BADGE_NUMBERS: Record<ObiageLayerGroupId, string> = { back: '1', right: '2', left: '3' };
const CORNER_META: Array<{ key: QuadCornerKey; label: string; short: string }> = [
  { key: 'tl', label: 'TL 奥・左', short: 'TL' },
  { key: 'tr', label: 'TR 奥・右', short: 'TR' },
  { key: 'br', label: 'BR 手前・右', short: 'BR' },
  { key: 'bl', label: 'BL 手前・左', short: 'BL' },
];

const QUICK_CLASSIC_HEXES: Array<{ label: string; hex: string }> = [
  { label: '生成', hex: OBIAGE_DEFAULT_END_HEX },
  { label: '白練', hex: '#f3f3f2' },
  { label: '漆黒', hex: '#17161a' },
  { label: '藍色', hex: '#163b5c' },
  { label: '紺', hex: '#223a70' },
  { label: '臙脂', hex: '#b94047' },
  { label: '青磁', hex: '#7ebea5' },
  { label: '山吹', hex: '#e6b422' },
  { label: '鴇', hex: '#f4b3c2' },
];

const OBIAGE_TOTAL_LENGTH_CM = OBIAGE_TRICOLOR_CM.sideA + OBIAGE_TRICOLOR_CM.center + OBIAGE_TRICOLOR_CM.sideB;
const OBIAGE_WIDTH_CM = 27;
const OBIAGE_LOGICAL_WIDTH_MM = 420;
const TILE_CANVAS_SIZE = 384;
const QUICK_ROT_DEGREES: number[] = [-90, 0, 90, 180];
const SHADING_OPACITY: Record<ShadingMode, number> = { none: 0, weak: 0.55, strong: 0.95 };

const PATTERN_OPTIONS: Array<{ value: SharedPatternType; label: string }> = [
  { value: 'plain', label: '無地' },
  { value: 'stripe', label: '縞' },
  { value: 'dot', label: '水玉' },
  { value: 'grid', label: '格子' },
  { value: 'gingham', label: 'ギンガム' },
  { value: 'checker', label: '市松' },
  { value: 'houndstooth', label: '千鳥格子' },
];
const PATTERN_LABELS: Record<SharedPatternType, string> = {
  plain: '無地', stripe: '縞', dot: '水玉', grid: '格子', gingham: 'ギンガム', checker: '市松', houndstooth: '千鳥格子',
};
const COLOR_FAMILIES: Array<{ id: ColorFamily; label: string }> = [
  { id: 'all', label: 'すべて' },
  { id: 'red', label: '赤' },
  { id: 'yellow', label: '黄' },
  { id: 'green', label: '緑' },
  { id: 'blue', label: '青' },
  { id: 'purple', label: '紫' },
  { id: 'mono', label: '無彩' },
];
const ZONE_META: Array<{ id: ObiageZoneId; shortLabel: string; cm: number; partNote: string }> = [
  { id: 'sideA', shortLabel: '端A', cm: OBIAGE_TRICOLOR_CM.sideA, partNote: '04 手前' },
  { id: 'center', shortLabel: '中央', cm: OBIAGE_TRICOLOR_CM.center, partNote: '02・03・01裏' },
  { id: 'sideB', shortLabel: '端B', cm: OBIAGE_TRICOLOR_CM.sideB, partNote: '05 左端' },
];

const mkPat = (
  patternType: SharedPatternType,
  bgColor: string,
  patternColor: string,
  primaryMm: number,
  secondaryMm: number,
  stripeDir: StripeDirection = 'vertical',
  dotLayout: DotLayout = 'staggered'
): SharedPatternState => ({ patternType, stripeDir, dotLayout, bgColor, patternColor, primaryMm, secondaryMm });

const DEFAULT_TRICOLOR_BLOCKS: TricolorBlocks = {
  sideA: mkPat('dot', '#7ebea5', '#f3f3f2', 4, 9),
  center: mkPat('plain', OBIAGE_DEFAULT_END_HEX, '#163b5c', 6, 8),
  sideB: mkPat('stripe', '#f3f3f2', '#b94047', 4, 6, 'horizontal'),
};
const DEFAULT_SINGLE_PATTERN: SharedPatternState = mkPat('houndstooth', OBIAGE_DEFAULT_END_HEX, '#17161a', OBIAGE_DEFAULT_HOUNDSTOOTH_MM, 8);

const TRICOLOR_PRESETS: TricolorPreset[] = [
  { id: 'mix-dot-stripe', label: '水玉×無地×縞', suggestedTitle: '青磁水玉と臙脂縞のトリコロール', blocks: { sideA: { ...DEFAULT_TRICOLOR_BLOCKS.sideA }, center: { ...DEFAULT_TRICOLOR_BLOCKS.center }, sideB: { ...DEFAULT_TRICOLOR_BLOCKS.sideB } } },
  { id: 'houndstooth-tri', label: '小千鳥×生成×臙脂', suggestedTitle: '小千鳥と臙脂のトリコロール', blocks: { sideA: mkPat('houndstooth', OBIAGE_DEFAULT_END_HEX, '#17161a', 4.5, 8), center: mkPat('plain', OBIAGE_DEFAULT_END_HEX, '#17161a', 6, 8), sideB: mkPat('plain', '#b94047', '#f3f3f2', 6, 8) } },
  { id: 'houndstooth-micro-tri', label: '微塵千鳥×白練×藍', suggestedTitle: '微塵千鳥と藍のトリコロール', blocks: { sideA: mkPat('houndstooth', '#f3f3f2', '#163b5c', 1.0, 8), center: mkPat('plain', '#f3f3f2', '#163b5c', 6, 8), sideB: mkPat('plain', '#163b5c', '#f3f3f2', 6, 8) } },
  { id: 'classic-no3', label: '山吹×紅×漆黒', suggestedTitle: '山吹と紅のトリコロール', blocks: { sideA: mkPat('plain', '#e6b422', '#17161a', 8, 8), center: mkPat('plain', '#a22041', '#f3f3f2', 8, 8), sideB: mkPat('plain', '#17161a', '#f3f3f2', 8, 8) } },
  { id: 'pastel-toki', label: '鴇×青磁×生成', suggestedTitle: '鴇と青磁のトリコロール', blocks: { sideA: mkPat('plain', '#f4b3c2', '#f3f3f2', 6, 8), center: mkPat('plain', '#7ebea5', '#f3f3f2', 6, 8), sideB: mkPat('plain', '#f2eada', '#b94047', 6, 8) } },
  { id: 'modern-ichimatsu', label: '紺×白練×市松', suggestedTitle: '紺と市松のトリコロール', blocks: { sideA: mkPat('plain', '#223a70', '#f3f3f2', 8, 8), center: mkPat('plain', '#f3f3f2', '#17161a', 8, 8), sideB: mkPat('checker', OBIAGE_DEFAULT_END_HEX, '#17161a', 8, 8) } },
];
const SINGLE_PRESETS: SinglePreset[] = [
  { id: 's-houndstooth-small', label: '小千鳥（生成×漆黒）', suggestedTitle: '漆黒小千鳥の帯揚げ', pattern: mkPat('houndstooth', OBIAGE_DEFAULT_END_HEX, '#17161a', 4.5, 8) },
  { id: 's-houndstooth-micro', label: '微塵千鳥（白練×藍）', suggestedTitle: '藍微塵千鳥の帯揚げ', pattern: mkPat('houndstooth', '#f3f3f2', '#163b5c', 1.0, 8) },
  { id: 's-plain', label: '生成 無地', suggestedTitle: '生成の無地帯揚げ', pattern: mkPat('plain', OBIAGE_DEFAULT_END_HEX, '#163b5c', 8, 8) },
  { id: 's-checker', label: '市松（生成×藍）', suggestedTitle: '藍色の市松帯揚げ', pattern: mkPat('checker', OBIAGE_DEFAULT_END_HEX, '#163b5c', 8, 8) },
  { id: 's-stripe', label: '縦縞（白練×漆黒）', suggestedTitle: '漆黒縦縞の帯揚げ', pattern: mkPat('stripe', '#f3f3f2', '#17161a', 4, 6) },
  { id: 's-dot', label: '水玉（青磁×白練）', suggestedTitle: '青磁水玉の帯揚げ', pattern: mkPat('dot', '#7ebea5', '#f3f3f2', 4, 9) },
];

function fmtMm(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function incrementFormalSerial(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/^([A-Za-z0-9]+)-(\d+)$/);
  if (m) {
    const nextNum = parseInt(m[2], 10) + 1;
    return m[1] + '-' + String(nextNum).padStart(m[2].length, '0');
  }
  if (/^\d+$/.test(trimmed)) {
    return String(parseInt(trimmed, 10) + 1).padStart(trimmed.length, '0');
  }
  return SAMPLE_FORMAL_SERIAL;
}

function findClosestHoundstoothIndex(mm: number): number {
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < HOUNDSTOOTH_MM_STEPS.length; i += 1) {
    const diff = Math.abs(HOUNDSTOOTH_MM_STEPS[i] - mm);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

const cloneGroups = (groups: ObiageLayerGroupSpec[]): ObiageLayerGroupSpec[] =>
  groups.map((g) => ({ ...g, quad: { tl: [g.quad.tl[0], g.quad.tl[1]], tr: [g.quad.tr[0], g.quad.tr[1]], br: [g.quad.br[0], g.quad.br[1]], bl: [g.quad.bl[0], g.quad.bl[1]] } }));
const withQuadCorner = (q: ObiageQuadCorners, key: QuadCornerKey, pt: [number, number]): ObiageQuadCorners => ({
  ...q,
  [key]: [Math.round(Math.max(-30, Math.min(130, pt[0])) * 10) / 10, Math.round(Math.max(-30, Math.min(130, pt[1])) * 10) / 10],
});
const fmtTuple = (pt: [number, number]): string => '[' + pt[0].toFixed(1) + ', ' + pt[1].toFixed(1) + ']';
const fmtSignedDeg = (deg: number): string => {
  const r = Math.round(deg * 10) / 10;
  return (r > 0 ? '+' : '') + String(r) + '°';
};
const fmtSignedPct = (pct: number): string => {
  const r = Math.round(pct * 10) / 10;
  return (r > 0 ? '+' : '') + r.toFixed(1) + '%';
};
const createSerialId = (): string => 'IRO-OBG-' + String(Math.floor(1000 + Math.random() * 9000));
const randomInt = (min: number, max: number): number => Math.floor(min + Math.random() * (max - min + 1));

function formatAllAdjustAsCode(
  stageView: ObiageStageView,
  groups: ObiageLayerGroupSpec[],
  backDesatPct: number
): string {
  const lines = [
    'const INITIAL_STAGE_VIEW: ObiageStageView = {',
    '  zoom: ' + Number(stageView.zoom.toFixed(2)) + ',',
    '  offsetX: ' + Number(stageView.offsetX.toFixed(1)) + ',',
    '  offsetY: ' + Number(stageView.offsetY.toFixed(1)) + ',',
    '};',
    '',
    'const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = [',
  ];
  for (let i = 0; i < groups.length; i += 1) {
    const g = groups[i];
    lines.push('  {');
    lines.push("    id: '" + g.id + "', shortLabel: '" + g.shortLabel + "', label: '" + g.label + "', filesLabel: '" + g.filesLabel + "',");
    lines.push('    quad: { tl: ' + fmtTuple(g.quad.tl) + ', tr: ' + fmtTuple(g.quad.tr) + ', br: ' + fmtTuple(g.quad.br) + ', bl: ' + fmtTuple(g.quad.bl) + ' },');
    lines.push('    widthMm: ' + Math.round(g.widthMm) + ', lengthMm: ' + Math.round(g.lengthMm) + ', scale: ' + Math.round(g.scale) + ', texRot: ' + (Math.round(g.texRot * 10) / 10) + ', shiftX: ' + (Math.round(g.shiftX * 10) / 10) + ', shiftY: ' + (Math.round(g.shiftY * 10) / 10) + ', segments: ' + Math.round(g.segments) + ', flatRot: ' + (Math.round(g.flatRot * 10) / 10) + ',');
    lines.push('  },');
  }
  lines.push('];');
  lines.push('const INITIAL_BACK_DESAT_PCT = ' + Math.round(backDesatPct) + ';');
  return lines.join('\n');
}

function getColorFamily(hex: string): Exclude<ColorFamily, 'all'> {
  const h = hex.replace('#', '');
  if (h.length !== 6) return 'mono';
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.14 || (l > 0.9 && s < 0.5) || l < 0.12) return 'mono';
  let hue = 0;
  if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) hue = ((b - r) / d + 2) * 60;
  else hue = ((r - g) / d + 4) * 60;
  if (hue < 25 || hue >= 335) return 'red';
  if (hue < 72) return 'yellow';
  if (hue < 170) return 'green';
  if (hue < 258) return 'blue';
  return 'purple';
}

const getMasterColorName = (hex: string): string | undefined => {
  const f = TRADITIONAL_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  return f ? f.name.split(' ')[0] : undefined;
};
const formatColorShort = (hex: string): string => getColorByHex(hex)?.name ?? getMasterColorName(hex) ?? hex.toUpperCase();
const formatColorSpec = (hex: string): string => {
  const meta = getColorByHex(hex);
  if (meta) return meta.name + ' (#' + meta.code + ') ' + hex.toUpperCase();
  const m = getMasterColorName(hex);
  return m ? m + ' ' + hex.toUpperCase() : hex.toUpperCase();
};

function pickRandomDistinctHexes(count: number): string[] {
  const copy = TRADITIONAL_COLORS.map((c) => c.hex);
  if (copy.length === 0) return [OBIAGE_DEFAULT_END_HEX, '#163b5c', '#b94047'];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
  }
  return Array.from({ length: count }, (_, k) => copy[k % copy.length]);
}

function sanitizeSharedState(raw: unknown, fallback: SharedPatternState): SharedPatternState {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const o = raw as Record<string, unknown>;
  const types: SharedPatternType[] = ['plain', 'stripe', 'dot', 'grid', 'gingham', 'checker', 'houndstooth'];
  const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
  const layouts: DotLayout[] = ['staggered', 'grid'];
  const pt = typeof o.patternType === 'string' && types.includes(o.patternType as SharedPatternType) ? (o.patternType as SharedPatternType) : fallback.patternType;
  const sd = typeof o.stripeDir === 'string' && dirs.includes(o.stripeDir as StripeDirection) ? (o.stripeDir as StripeDirection) : fallback.stripeDir;
  const dl = typeof o.dotLayout === 'string' && layouts.includes(o.dotLayout as DotLayout) ? (o.dotLayout as DotLayout) : fallback.dotLayout;
  const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  const num = (v: unknown, lo: number, hi: number, fb: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb;
  return {
    patternType: pt, stripeDir: sd, dotLayout: dl,
    bgColor: isHex(o.bgColor) ? o.bgColor : fallback.bgColor,
    patternColor: isHex(o.patternColor) ? o.patternColor : fallback.patternColor,
    primaryMm: num(o.primaryMm, 0.5, 120, fallback.primaryMm),
    secondaryMm: num(o.secondaryMm, 0, 60, fallback.secondaryMm),
  };
}

function encodeSpecToken(data: SpecTokenPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSpecToken(token: string): SpecTokenPayload | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const o = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (!o || typeof o !== 'object') return null;
    const se: 0 | 1 | undefined = o.se === 0 ? 0 : o.se === 1 ? 1 : undefined;
    const st: PrintStampTheme | undefined =
      o.st === 'light' || o.st === 'dark' || o.st === 'auto' ? o.st : undefined;
    const sp: PrintStampPosition | undefined =
      o.sp === 'top' || o.sp === 'bottom' ? o.sp : undefined;
    return {
      m: o.m === 's' ? 's' : 't',
      a: sanitizeSharedState(o.a, DEFAULT_TRICOLOR_BLOCKS.sideA),
      c: sanitizeSharedState(o.c, DEFAULT_TRICOLOR_BLOCKS.center),
      b: sanitizeSharedState(o.b, DEFAULT_TRICOLOR_BLOCKS.sideB),
      s: sanitizeSharedState(o.s, DEFAULT_SINGLE_PATTERN),
      t: typeof o.t === 'string' ? o.t : undefined,
      id: typeof o.id === 'string' ? o.id : undefined,
      se,
      st,
      sp,
    };
  } catch {
    return null;
  }
}

function buildObiagePatternOutput(state: SharedPatternState): ObiagePatternOutput {
  const tile = buildPatternTile(state);
  const patternLabel = PATTERN_LABELS[state.patternType];
  let sizeDetail = '';
  if (state.patternType === 'stripe') {
    sizeDetail = (state.stripeDir === 'vertical' ? '縦縞' : state.stripeDir === 'horizontal' ? '横縞' : '斜め縞') + ' / 線幅 ' + fmtMm(state.primaryMm) + 'mm・間隔 ' + fmtMm(state.secondaryMm) + 'mm';
  } else if (state.patternType === 'dot') {
    sizeDetail = (state.dotLayout === 'staggered' ? '千鳥' : '正方格子') + ' / 直径 ' + fmtMm(state.primaryMm * 2) + 'mm・間隔 ' + fmtMm(state.secondaryMm) + 'mm';
  } else if (state.patternType === 'checker' || state.patternType === 'houndstooth') {
    sizeDetail = '1柄サイズ ' + fmtMm(state.primaryMm) + 'mm角';
  } else if (state.patternType !== 'plain') {
    sizeDetail = '線幅 ' + fmtMm(state.primaryMm) + 'mm・間隔 ' + fmtMm(state.secondaryMm) + 'mm';
  }
  const specSummary =
    state.patternType === 'plain'
      ? '柄種: 無地 / 色: ' + formatColorSpec(state.bgColor)
      : '柄種: ' + patternLabel + '（' + sizeDetail + ' / 1リピート ' + fmtMm(tile.tileSizeMm) + 'mm角）\n地色: ' + formatColorSpec(state.bgColor) + '\n柄色: ' + formatColorSpec(state.patternColor);
  return { ...tile, bgColor: state.bgColor, patternLabel, specSummary };
}

function buildHorizontalStripStyle(state: SharedPatternState, output: ObiagePatternOutput, scale = 0.78): CSSProperties {
  if (state.patternType === 'plain') return { backgroundColor: output.bgColor };
  let svgDataUrl = output.svgDataUrl;
  if (state.patternType === 'stripe' && state.stripeDir !== 'diagonal') {
    const swappedDir: StripeDirection = state.stripeDir === 'vertical' ? 'horizontal' : 'vertical';
    const rotSvg = generateStripeSvg({
      direction: swappedDir,
      lineWidth: state.primaryMm,
      gap: state.secondaryMm,
      bgColor: state.bgColor,
      stripeColor: state.patternColor,
    });
    svgDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(rotSvg);
  }
  const px = Math.max(2, Math.min(36, Number((output.tileSizeMm * scale).toFixed(1))));
  return { backgroundColor: output.bgColor, backgroundImage: 'url("' + svgDataUrl + '")', backgroundRepeat: 'repeat', backgroundPosition: 'center', backgroundSize: px + 'px ' + px + 'px' };
}

function computeHomography(quad: ObiageQuadCorners, width: number, height: number): HomographyMatrix {
  const x0 = (quad.tl[0] / 100) * width, y0 = (quad.tl[1] / 100) * height;
  const x1 = (quad.tr[0] / 100) * width, y1 = (quad.tr[1] / 100) * height;
  const x2 = (quad.br[0] / 100) * width, y2 = (quad.br[1] / 100) * height;
  const x3 = (quad.bl[0] / 100) * width, y3 = (quad.bl[1] / 100) * height;
  const dx1 = x1 - x2, dy1 = y1 - y2, dx2 = x3 - x2, dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  if (Math.abs(sx) < 1e-5 && Math.abs(sy) < 1e-5) return { a: x1 - x0, b: x2 - x1, c: x0, d: y1 - y0, e: y2 - y1, f: y0, g: 0, h: 0, valid: true };
  const denom = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denom) < 1e-5) return { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, valid: false };
  const g = (sx * dy2 - dx2 * sy) / denom, h = (dx1 * sy - sx * dy1) / denom;
  if (!Number.isFinite(g) || !Number.isFinite(h)) return { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, valid: false };
  return { a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0, d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0, g, h, valid: true };
}

function projectQuad(h: HomographyMatrix, q: ObiageQuadCorners, u: number, v: number, w: number, ht: number): Point2D {
  if (h.valid) {
    const ww = h.g * u + h.h * v + 1;
    if (Number.isFinite(ww) && ww > 0.05) {
      const x = (h.a * u + h.b * v + h.c) / ww, y = (h.d * u + h.e * v + h.f) / ww;
      if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
    }
  }
  const mu = 1 - u, mv = 1 - v;
  return {
    x: (mu * mv * q.tl[0] + u * mv * q.tr[0] + u * v * q.br[0] + mu * v * q.bl[0]) * (w / 100),
    y: (mu * mv * q.tl[1] + u * mv * q.tr[1] + u * v * q.br[1] + mu * v * q.bl[1]) * (ht / 100),
  };
}

function expandPt(pt: Point2D, cx: number, cy: number, px: number): Point2D {
  const vx = pt.x - cx, vy = pt.y - cy, len = Math.hypot(vx, vy);
  return len < 1e-4 ? pt : { x: pt.x + (vx / len) * px, y: pt.y + (vy / len) * px };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D, pattern: CanvasPattern,
  d0: Point2D, d1: Point2D, d2: Point2D,
  s0: Point2D, s1: Point2D, s2: Point2D, expandPx: number
) {
  const ds1x = s1.x - s0.x, ds1y = s1.y - s0.y, ds2x = s2.x - s0.x, ds2y = s2.y - s0.y;
  const det = ds1x * ds2y - ds2x * ds1y;
  if (Math.abs(det) < 1e-5) return;
  const dd1x = d1.x - d0.x, dd1y = d1.y - d0.y, dd2x = d2.x - d0.x, dd2y = d2.y - d0.y;
  if (Math.abs(dd1x * dd2y - dd2x * dd1y) < 0.05) return;
  const a = (dd1x * ds2y - dd2x * ds1y) / det, b = (dd1y * ds2y - dd2y * ds1y) / det;
  const c = (dd2x * ds1x - dd1x * ds2x) / det, d = (dd2y * ds1x - dd1y * ds2x) / det;
  const e = d0.x - a * s0.x - c * s0.y, f = d0.y - b * s0.x - d * s0.y;
  const cx = (d0.x + d1.x + d2.x) / 3, cy = (d0.y + d1.y + d2.y) / 3;
  const e0 = expandPt(d0, cx, cy, expandPx), e1 = expandPt(d1, cx, cy, expandPx), e2 = expandPt(d2, cx, cy, expandPx);
  const minU = Math.min(s0.x, s1.x, s2.x), maxU = Math.max(s0.x, s1.x, s2.x);
  const minV = Math.min(s0.y, s1.y, s2.y), maxV = Math.max(s0.y, s1.y, s2.y);
  const pad = Math.max(8, (maxU - minU) * 0.35, (maxV - minV) * 0.35);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(e0.x, e0.y); ctx.lineTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.fillStyle = pattern;
  ctx.fillRect(minU - pad, minV - pad, maxU - minU + pad * 2, maxV - minV + pad * 2);
  ctx.restore();
}

function mapFabricPt(u: number, v: number, g: ObiageLayerGroupSpec, tileSizeMm: number, tilePx: number): Point2D {
  const xmm = (u - 0.5) * g.widthMm, ymm = (v - 0.5) * g.lengthMm;
  const rad = (-g.texRot * Math.PI) / 180;
  const rx = xmm * Math.cos(rad) - ymm * Math.sin(rad), ry = xmm * Math.sin(rad) + ymm * Math.cos(rad);
  const effMm = Math.max(0.5, tileSizeMm * (g.scale / 100));
  return { x: (rx / effMm - g.shiftX / 100) * tilePx, y: (ry / effMm - g.shiftY / 100) * tilePx };
}

function applyBacksideDesaturation(ctx: CanvasRenderingContext2D, w: number, h: number, desatPct: number) {
  if (desatPct <= 0) return;
  const ratio = Math.max(0, Math.min(1, desatPct / 100));
  const sat = 1 - ratio, veil = ratio * 0.14;
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const nr = luma + (r - luma) * sat, ng = luma + (g - luma) * sat, nb = luma + (b - luma) * sat;
      data[i] = Math.round(nr + (248 - nr) * veil);
      data[i + 1] = Math.round(ng + (248 - ng) * veil);
      data[i + 2] = Math.round(nb + (248 - nb) * veil);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    ctx.save(); ctx.fillStyle = 'rgba(245,245,245,' + (ratio * 0.38).toFixed(2) + ')'; ctx.fillRect(0, 0, w, h); ctx.restore();
  }
}

function pickMipCanvas(mips: HTMLCanvasElement[], targetTilePx: number): HTMLCanvasElement {
  const desired = Math.max(4, targetTilePx * 1.5);
  for (let i = mips.length - 1; i >= 0; i -= 1) {
    if (mips[i].width >= desired) return mips[i];
  }
  return mips[0];
}

function drawPerspectiveLayer(p: {
  targetCtx: CanvasRenderingContext2D; scratch: HTMLCanvasElement; width: number; height: number;
  maskImg: HTMLImageElement; tileMips: HTMLCanvasElement[] | null; patternType: SharedPatternType;
  output: ObiagePatternOutput; group: ObiageLayerGroupSpec; fillMissingBg: boolean; perspEnabled: boolean;
  isBack: boolean; backDesatPct: number; applyDesat: boolean; shadingOpacity: number; applyShading: boolean;
}) {
  const { targetCtx, scratch, width, height, maskImg, tileMips, patternType, output, group, fillMissingBg, perspEnabled, isBack, backDesatPct, applyDesat, shadingOpacity, applyShading } = p;
  if (scratch.width !== width) scratch.width = width;
  if (scratch.height !== height) scratch.height = height;
  const lCtx = scratch.getContext('2d');
  if (!lCtx) return;
  lCtx.setTransform(1, 0, 0, 1, 0, 0);
  lCtx.globalCompositeOperation = 'source-over';
  lCtx.globalAlpha = 1;
  lCtx.imageSmoothingEnabled = true;
  lCtx.clearRect(0, 0, width, height);
  if (fillMissingBg || !perspEnabled) { lCtx.fillStyle = output.bgColor; lCtx.fillRect(0, 0, width, height); }
  if (perspEnabled) {
    if (patternType === 'plain') {
      if (!fillMissingBg) {
        lCtx.fillStyle = output.bgColor;
        lCtx.beginPath();
        lCtx.moveTo((group.quad.tl[0] / 100) * width, (group.quad.tl[1] / 100) * height);
        lCtx.lineTo((group.quad.tr[0] / 100) * width, (group.quad.tr[1] / 100) * height);
        lCtx.lineTo((group.quad.br[0] / 100) * width, (group.quad.br[1] / 100) * height);
        lCtx.lineTo((group.quad.bl[0] / 100) * width, (group.quad.bl[1] / 100) * height);
        lCtx.closePath(); lCtx.fill();
      }
    } else if (tileMips && tileMips.length > 0) {
      const effMm = Math.max(0.5, output.tileSizeMm * (group.scale / 100));
      const widPx = Math.hypot(((group.quad.tr[0] - group.quad.tl[0]) / 100) * width, ((group.quad.tr[1] - group.quad.tl[1]) / 100) * height);
      const lenPx = Math.hypot(((group.quad.bl[0] - group.quad.tl[0]) / 100) * width, ((group.quad.bl[1] - group.quad.tl[1]) / 100) * height);
      const approxTilePx = Math.max(1.2, Math.min(widPx / Math.max(1, group.widthMm / effMm), lenPx / Math.max(1, group.lengthMm / effMm)));
      const mipCanvas = pickMipCanvas(tileMips, approxTilePx);
      const pattern = lCtx.createPattern(mipCanvas, 'repeat');
      if (pattern) {
        const h = computeHomography(group.quad, width, height);
        const vSegs = Math.max(4, Math.min(24, Math.round(group.segments)));
        const uSegs = Math.max(4, Math.min(16, Math.round(vSegs * 0.65)));
        const expandPx = Math.max(0.65, Math.min(width, height) * 0.0008);
        for (let j = 0; j < vSegs; j += 1) {
          const v0 = j / vSegs, v1 = (j + 1) / vSegs;
          for (let i = 0; i < uSegs; i += 1) {
            const u0 = i / uSegs, u1 = (i + 1) / uSegs;
            const d00 = projectQuad(h, group.quad, u0, v0, width, height), d10 = projectQuad(h, group.quad, u1, v0, width, height);
            const d11 = projectQuad(h, group.quad, u1, v1, width, height), d01 = projectQuad(h, group.quad, u0, v1, width, height);
            const s00 = mapFabricPt(u0, v0, group, output.tileSizeMm, mipCanvas.width), s10 = mapFabricPt(u1, v0, group, output.tileSizeMm, mipCanvas.width);
            const s11 = mapFabricPt(u1, v1, group, output.tileSizeMm, mipCanvas.width), s01 = mapFabricPt(u0, v1, group, output.tileSizeMm, mipCanvas.width);
            drawTexturedTriangle(lCtx, pattern, d00, d10, d11, s00, s10, s11, expandPx);
            drawTexturedTriangle(lCtx, pattern, d00, d11, d01, s00, s11, s01, expandPx);
          }
        }
      }
    }
  } else if (patternType !== 'plain' && tileMips && tileMips.length > 0) {
    const tilePx = Math.max(1.2, width * (output.tileSizeMm / OBIAGE_LOGICAL_WIDTH_MM) * (group.scale / 100));
    const mipCanvas = pickMipCanvas(tileMips, tilePx);
    const pattern = lCtx.createPattern(mipCanvas, 'repeat');
    if (pattern) {
      const k = tilePx / mipCanvas.width;
      const drawSpan = Math.ceil(Math.hypot(width, height)) / k + mipCanvas.width;
      lCtx.save();
      lCtx.translate(width / 2, height / 2);
      lCtx.rotate(((group.flatRot + group.texRot) * Math.PI) / 180);
      lCtx.translate((group.shiftX / 100) * width * 0.25, (group.shiftY / 100) * height * 0.25);
      lCtx.scale(k, k); lCtx.translate(-mipCanvas.width / 2, -mipCanvas.height / 2);
      lCtx.fillStyle = pattern; lCtx.fillRect(-drawSpan, -drawSpan, drawSpan * 2, drawSpan * 2);
      lCtx.restore();
    }
  }
  if (applyDesat && isBack && backDesatPct > 0) applyBacksideDesaturation(lCtx, width, height, backDesatPct);
  if (applyShading && shadingOpacity > 0) {
    lCtx.save(); lCtx.globalCompositeOperation = 'multiply'; lCtx.globalAlpha = shadingOpacity;
    lCtx.drawImage(maskImg, 0, 0, width, height); lCtx.restore();
  }
  lCtx.globalCompositeOperation = 'destination-in';
  lCtx.drawImage(maskImg, 0, 0, width, height);
  targetCtx.drawImage(scratch, 0, 0);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src.slice(0, 5) !== 'data:') img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像の読み込みに失敗しました: ' + src));
    img.src = src;
  });
}

async function createPatternTileMips(output: ObiagePatternOutput, baseSize: number): Promise<HTMLCanvasElement[]> {
  const img = await loadImage(output.svgDataUrl);
  const base = document.createElement('canvas'); base.width = baseSize; base.height = baseSize;
  const ctx = base.getContext('2d');
  if (ctx) { ctx.fillStyle = output.bgColor; ctx.fillRect(0, 0, baseSize, baseSize); ctx.drawImage(img, 0, 0, baseSize, baseSize); }
  const mips: HTMLCanvasElement[] = [base];
  let prev = base;
  while (prev.width >= 12) {
    const nextSize = Math.floor(prev.width / 2);
    const next = document.createElement('canvas'); next.width = nextSize; next.height = nextSize;
    const nCtx = next.getContext('2d');
    if (nCtx) { nCtx.imageSmoothingEnabled = true; nCtx.imageSmoothingQuality = 'high'; nCtx.drawImage(prev, 0, 0, nextSize, nextSize); }
    mips.push(next);
    prev = next;
  }
  return mips;
}

async function renderObiageCompositePngDataUrl(params: {
  layers: ObiageRenderLayer[]; groups: ObiageLayerGroupSpec[]; shadingOpacity: number;
  backDesatPct: number; perspEnabled: boolean; maxSize: number; zoomCrop: boolean;
  stageView: ObiageStageView;
}): Promise<string> {
  const { layers, groups, shadingOpacity, backDesatPct, perspEnabled, maxSize, zoomCrop, stageView } = params;
  const ordered = [...layers].sort((a, b) => a.z - b.z);
  const loadedImgs = await Promise.all(ordered.map((l) => loadImage(l.src)));
  const natW = loadedImgs[0]?.naturalWidth || 1000, natH = loadedImgs[0]?.naturalHeight || 1000;
  const maxDim = Math.max(natW, natH);
  const k = maxDim > maxSize ? maxSize / maxDim : 1;
  const imgW = Math.max(1, Math.round(natW * k)), imgH = Math.max(1, Math.round(natH * k));
  const rawCanvas = document.createElement('canvas'); rawCanvas.width = imgW; rawCanvas.height = imgH;
  const scratch = document.createElement('canvas');
  const tileCache = new Map<string, HTMLCanvasElement[]>();
  try {
    const ctx = rawCanvas.getContext('2d');
    if (!ctx) throw new Error('合成用キャンバスの初期化に失敗しました。');
    for (let i = 0; i < ordered.length; i += 1) {
      const layer = ordered[i];
      const group = groups.find((g) => g.id === layer.groupId) ?? groups[0];
      let tileMips: HTMLCanvasElement[] | null = null;
      if (layer.patternType !== 'plain') {
        const key = layer.output.svgDataUrl + '|' + layer.output.bgColor;
        tileMips = tileCache.get(key) ?? null;
        if (!tileMips) { tileMips = await createPatternTileMips(layer.output, TILE_CANVAS_SIZE); tileCache.set(key, tileMips); }
      }
      drawPerspectiveLayer({
        targetCtx: ctx, scratch, width: imgW, height: imgH, maskImg: loadedImgs[i], tileMips,
        patternType: layer.patternType, output: layer.output, group,
        fillMissingBg: true, perspEnabled, isBack: layer.isBack, backDesatPct,
        applyDesat: true, shadingOpacity, applyShading: true,
      });
    }

    const side = Math.max(imgW, imgH);
    const out = document.createElement('canvas'); out.width = side; out.height = side;
    const oCtx = out.getContext('2d');
    if (!oCtx) return rawCanvas.toDataURL('image/png');
    oCtx.fillStyle = '#ffffff'; oCtx.fillRect(0, 0, side, side);
    const containScale = Math.min(side / imgW, side / imgH);
    const baseW = imgW * containScale, baseH = imgH * containScale;
    const z = zoomCrop ? stageView.zoom : 1;
    const oxPct = zoomCrop ? stageView.offsetX : 0;
    const oyPct = zoomCrop ? stageView.offsetY : 0;
    const zw = baseW * z, zh = baseH * z;
    const ox = (side - zw) / 2 + (side * oxPct) / 100;
    const oy = (side - zh) / 2 + (side * oyPct) / 100;
    oCtx.drawImage(rawCanvas, ox, oy, zw, zh);
    const dataUrl = out.toDataURL('image/png');
    out.width = 0; out.height = 0;
    return dataUrl;
  } finally {
    tileCache.forEach((mips) => mips.forEach((c) => { c.width = 0; c.height = 0; }));
    scratch.width = 0; scratch.height = 0;
    rawCanvas.width = 0; rawCanvas.height = 0;
  }
}

function PatternGlyph({ type }: { type: SharedPatternType }) {
  if (type === 'plain') return <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><rect x="2" y="2" width="12" height="12" /></svg>;
  if (type === 'stripe') return <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="2" height="12" /><rect x="7" y="2" width="2" height="12" /><rect x="12" y="2" width="2" height="12" /></svg>;
  if (type === 'dot') return <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><circle cx="4" cy="4" r="1.5" /><circle cx="12" cy="4" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="4" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /></svg>;
  if (type === 'grid') return <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true"><rect x="2" y="2" width="12" height="12" /><line x1="6" y1="2" x2="6" y2="14" /><line x1="10" y1="2" x2="10" y2="14" /><line x1="2" y1="6" x2="14" y2="6" /><line x1="2" y1="10" x2="14" y2="10" /></svg>;
  if (type === 'gingham') return <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="0.8" /><rect x="2" y="2" width="4" height="12" fillOpacity="0.35" /><rect x="10" y="2" width="4" height="12" fillOpacity="0.35" /><rect x="2" y="2" width="12" height="4" fillOpacity="0.35" /><rect x="2" y="10" width="12" height="4" fillOpacity="0.35" /></svg>;
  if (type === 'houndstooth') {
    return (
      <svg viewBox="0 0 100 100" width="12" height="12" fill="currentColor" aria-hidden="true">
        <path d="M0 0H75L50 25V50L0 100V75L25 50H0ZM100 0V25L75 50H50ZM50 75V100H25Z" />
      </svg>
    );
  }
  return <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="4" height="4" /><rect x="10" y="2" width="4" height="4" /><rect x="6" y="6" width="4" height="4" /><rect x="2" y="10" width="4" height="4" /><rect x="10" y="10" width="4" height="4" /></svg>;
}

function ObiageWarpedCanvas({
  maskImg, tileMips, layer, group, fillMissingBg, perspEnabled, maxRenderSize,
}: {
  maskImg: HTMLImageElement; tileMips: HTMLCanvasElement[] | null; layer: ObiageRenderLayer;
  group: ObiageLayerGroupSpec; fillMissingBg: boolean; perspEnabled: boolean; maxRenderSize: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scratchRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!scratchRef.current) scratchRef.current = document.createElement('canvas');
    const natW = maskImg.naturalWidth || 1000, natH = maskImg.naturalHeight || 1000;
    const targetW = Math.min(natW, maxRenderSize), targetH = Math.max(1, Math.round(targetW * (natH / natW)));
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const frameId = window.requestAnimationFrame(() => {
      ctx.clearRect(0, 0, targetW, targetH);
      drawPerspectiveLayer({
        targetCtx: ctx, scratch: scratchRef.current as HTMLCanvasElement, width: targetW, height: targetH,
        maskImg, tileMips, patternType: layer.patternType, output: layer.output, group,
        fillMissingBg, perspEnabled, isBack: false, backDesatPct: 0, applyDesat: false, shadingOpacity: 0, applyShading: false,
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [maskImg, tileMips, layer.patternType, layer.output, group, fillMissingBg, perspEnabled, maxRenderSize]);
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />;
}

function ObiageQuadOverlay({
  groups, activeGroupId, imageAspect, onSelectGroup, onUpdateCorner,
}: {
  groups: ObiageLayerGroupSpec[]; activeGroupId: ObiageLayerGroupId; imageAspect: number;
  onSelectGroup: (id: ObiageLayerGroupId) => void;
  onUpdateCorner: (id: ObiageLayerGroupId, key: QuadCornerKey, pt: [number, number]) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ groupId: ObiageLayerGroupId; key: QuadCornerKey } | null>(null);
  const [draggingKey, setDraggingKey] = useState<QuadCornerKey | null>(null);
  const handleDown = (e: ReactPointerEvent<SVGCircleElement>, groupId: ObiageLayerGroupId, key: QuadCornerKey) => {
    e.preventDefault(); e.stopPropagation(); onSelectGroup(groupId);
    dragRef.current = { groupId, key }; setDraggingKey(key);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const handleMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current, svg = svgRef.current;
    if (!drag || !svg) return;
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    onUpdateCorner(drag.groupId, drag.key, [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]);
  };
  const endDrag = () => { dragRef.current = null; setDraggingKey(null); };
  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? groups[0];
  const activeH = computeHomography(activeGroup.quad, 100, 100);
  const gridLines: Array<{ key: string; x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 1; i < 4; i += 1) {
    const a = projectQuad(activeH, activeGroup.quad, i / 4, 0, 100, 100), b = projectQuad(activeH, activeGroup.quad, i / 4, 1, 100, 100);
    gridLines.push({ key: 'u' + i, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  for (let j = 1; j < 6; j += 1) {
    const a = projectQuad(activeH, activeGroup.quad, 0, j / 6, 100, 100), b = projectQuad(activeH, activeGroup.quad, 1, j / 6, 100, 100);
    gridLines.push({ key: 'v' + j, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  const poly = (q: ObiageQuadCorners) => q.tl.join(',') + ' ' + q.tr.join(',') + ' ' + q.br.join(',') + ' ' + q.bl.join(',');

  const containW = imageAspect >= 1 ? 100 : imageAspect * 100;
  const containH = imageAspect >= 1 ? 100 / imageAspect : 100;
  const boxStyle: CSSProperties = {
    width: containW.toFixed(3) + '%',
    height: containH.toFixed(3) + '%',
    left: ((100 - containW) / 2).toFixed(3) + '%',
    top: ((100 - containH) / 2).toFixed(3) + '%',
  };

  return (
    <div className="absolute z-50" style={boxStyle}>
      <svg ref={svgRef} viewBox="0 0 100 100" preserveAspectRatio="none" onPointerMove={handleMove} onPointerUp={endDrag} onPointerCancel={endDrag} className="h-full w-full touch-none select-none overflow-visible">
        <rect x="0" y="0" width="100" height="100" fill="none" stroke="#a3a3a3" strokeWidth="0.3" strokeDasharray="1.2 1.0" />
        {groups.map((g) => {
          if (g.id === activeGroup.id) return null;
          const c = projectQuad(computeHomography(g.quad, 100, 100), g.quad, 0.5, 0.5, 100, 100);
          return (
            <g key={g.id} onClick={() => onSelectGroup(g.id)} className="cursor-pointer">
              <polygon points={poly(g.quad)} fill="rgba(115,115,115,0.05)" stroke="#a3a3a3" strokeWidth="0.3" strokeDasharray="0.9 0.7" />
              <circle cx={c.x} cy={c.y} r="2.3" fill="#fff" stroke="#525252" strokeWidth="0.35" />
              <text x={c.x} y={c.y + 0.75} textAnchor="middle" fontSize="2.1" fontFamily="monospace" fill="#262626">{GROUP_BADGE_NUMBERS[g.id]}</text>
            </g>
          );
        })}
        <polygon points={poly(activeGroup.quad)} fill="rgba(10,10,10,0.05)" stroke="#0a0a0a" strokeWidth="0.4" />
        {gridLines.map((l) => <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#0a0a0a" strokeOpacity="0.4" strokeWidth="0.22" strokeDasharray="0.8 0.6" />)}
        {CORNER_META.map((item) => {
          const pt = activeGroup.quad[item.key];
          const half = draggingKey === item.key ? 1.7 : 1.35;
          return (
            <g key={item.key}>
              <rect x={pt[0] - half} y={pt[1] - half} width={half * 2} height={half * 2} fill={draggingKey === item.key ? '#0a0a0a' : '#fff'} stroke="#0a0a0a" strokeWidth="0.45" />
              <text x={pt[0]} y={item.key === 'tl' || item.key === 'tr' ? pt[1] - 2.5 : pt[1] + 4.2} textAnchor="middle" fontSize="2.4" fontFamily="monospace" fill="#0a0a0a" stroke="#fff" strokeWidth="0.55" paintOrder="stroke fill">{item.short}</text>
              <circle cx={pt[0]} cy={pt[1]} r="4.8" fill="transparent" onPointerDown={(e) => handleDown(e, activeGroup.id, item.key)} className="cursor-grab active:cursor-grabbing" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ObiagePreviewStage({
  layers, groups, maskImages, tileMipCache, shadingOpacity, backDesatPct, perspEnabled,
  isolateGroupId, showMeshOverlay, handleEditZoomOut, showFrameGuide,
  activeGroupId, onSelectGroup, onUpdateCorner, stageView, maxRenderSize, onImageError,
}: {
  layers: ObiageRenderLayer[]; groups: ObiageLayerGroupSpec[]; maskImages: Record<string, HTMLImageElement>;
  tileMipCache: Record<string, HTMLCanvasElement[]>; shadingOpacity: number; backDesatPct: number; perspEnabled: boolean;
  isolateGroupId: ObiageLayerGroupId | null; showMeshOverlay: boolean; handleEditZoomOut: boolean; showFrameGuide: boolean;
  activeGroupId: ObiageLayerGroupId; onSelectGroup: (id: ObiageLayerGroupId) => void;
  onUpdateCorner: (id: ObiageLayerGroupId, key: QuadCornerKey, pt: [number, number]) => void;
  stageView: ObiageStageView; maxRenderSize: number; onImageError: (src: string) => void;
}) {
  const ordered = useMemo(() => [...layers].sort((a, b) => a.z - b.z), [layers]);
  const satFactor = Math.max(0, 1 - backDesatPct / 100);
  const backVeilOpacity = (backDesatPct / 100) * 0.14;

  const imageAspect = useMemo(() => {
    const sample = maskImages[OBIAGE_IMAGES.rightBase] ?? Object.values(maskImages)[0];
    if (!sample || !sample.naturalWidth || !sample.naturalHeight) return 1;
    return sample.naturalWidth / sample.naturalHeight;
  }, [maskImages]);

  const stageTransform: CSSProperties = handleEditZoomOut
    ? { transform: 'scale(' + HANDLE_EDIT_VIEW_SCALE + ')', transformOrigin: 'center center' }
    : {
        transform:
          'translate(' +
          stageView.offsetX.toFixed(2) +
          '%, ' +
          stageView.offsetY.toFixed(2) +
          '%) scale(' +
          stageView.zoom.toFixed(3) +
          ')',
        transformOrigin: 'center center',
      };

  return (
    <div className={'relative aspect-square h-full max-h-full max-w-full mx-auto bg-white ' + (handleEditZoomOut ? 'overflow-visible bg-neutral-50/60' : 'overflow-hidden')}>
      <div className="absolute inset-0 bg-white" style={stageTransform}>
        <div className="pointer-events-none absolute inset-0">
          {ordered.map((layer) => {
            const group = groups.find((g) => g.id === layer.groupId) ?? groups[0];
            const maskImg = maskImages[layer.src];
            const tileMips = tileMipCache[layer.output.svgDataUrl + '|' + layer.output.bgColor] ?? null;
            const canDrawCanvas = Boolean(maskImg) && (layer.patternType === 'plain' || Boolean(tileMips && tileMips.length > 0));
            const maskUrl = 'url("' + layer.src + '")';
            const maskStyle: CSSProperties = {
              WebkitMaskImage: maskUrl, maskImage: maskUrl, WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center', maskPosition: 'center', WebkitMaskSize: 'contain', maskSize: 'contain',
            };
            const backFilterStyle: CSSProperties | undefined =
              layer.isBack && backDesatPct > 0
                ? { filter: 'saturate(' + satFactor.toFixed(2) + ') brightness(' + (1 + backVeilOpacity * 0.35).toFixed(2) + ')' }
                : undefined;
            const tilePct = ((layer.output.tileSizeMm * (group.scale / 100)) / (OBIAGE_LOGICAL_WIDTH_MM * 2.5)) * 100;

            return (
              <div key={layer.id} className="pointer-events-none absolute inset-0 h-full w-full transition-opacity" style={{ zIndex: layer.z, opacity: isolateGroupId && isolateGroupId !== layer.groupId ? 0.15 : 1 }}>
                {showMeshOverlay && <div aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-25" style={{ ...maskStyle, backgroundColor: '#737373' }} />}
                {canDrawCanvas && maskImg ? (
                  <div className="pointer-events-none absolute inset-0 h-full w-full" style={backFilterStyle}>
                    <ObiageWarpedCanvas maskImg={maskImg} tileMips={tileMips} layer={layer} group={group} fillMissingBg={!showMeshOverlay} perspEnabled={perspEnabled} maxRenderSize={maxRenderSize} />
                    {layer.isBack && backVeilOpacity > 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" style={{ ...maskStyle, backgroundColor: '#f8f8f8', opacity: backVeilOpacity }} />}
                  </div>
                ) : (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden" style={{ ...maskStyle, ...backFilterStyle }}>
                    <div style={layer.patternType === 'plain' ? { width: '100%', height: '100%', backgroundColor: layer.output.bgColor } : {
                      position: 'absolute', top: '-75%', left: '-75%', width: '250%', height: '250%',
                      backgroundColor: layer.output.bgColor, backgroundImage: 'url("' + layer.output.svgDataUrl + '")',
                      backgroundRepeat: 'repeat', backgroundPosition: 'center', backgroundSize: tilePct.toFixed(4) + '% auto',
                      transform: 'rotate(' + (group.flatRot + group.texRot) + 'deg) translate(' + (group.shiftX * 0.4) + '%, ' + (group.shiftY * 0.4) + '%)',
                    }} />
                  </div>
                )}
                <img src={layer.src} alt="" aria-hidden="true" onError={() => onImageError(layer.src)} className="pointer-events-none absolute inset-0 h-full w-full object-contain" style={{ mixBlendMode: 'multiply', opacity: shadingOpacity }} />
              </div>
            );
          })}
        </div>
        {showMeshOverlay && <ObiageQuadOverlay groups={groups} activeGroupId={activeGroupId} imageAspect={imageAspect} onSelectGroup={onSelectGroup} onUpdateCorner={onUpdateCorner} />}
      </div>

      {showFrameGuide && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-40">
          <div className="absolute inset-0 border-2 border-neutral-950/50" />
          <div className="absolute inset-[3%] border border-dashed border-neutral-500/45" />
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-neutral-400/40" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-neutral-400/40" />
        </div>
      )}
    </div>
  );
}

function TricolorDiagramCard({
  blocks, outputs, activeZone, onSelectZone, onRotate, compact = false,
}: {
  blocks: TricolorBlocks; outputs: Record<ObiageZoneId, ObiagePatternOutput>;
  activeZone: ObiageZoneId; onSelectZone: (zone: ObiageZoneId) => void;
  onRotate: () => void; compact?: boolean;
}) {
  const flatGrid: CSSProperties = {
    gridTemplateColumns: OBIAGE_TRICOLOR_CM.sideA + 'fr ' + OBIAGE_TRICOLOR_CM.center + 'fr ' + OBIAGE_TRICOLOR_CM.sideB + 'fr',
  };
  return (
    <div className={compact ? 'space-y-3' : 'bg-white border border-neutral-200 p-4 space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-medium tracking-[0.06em] text-neutral-900">展開図と結び方の見え方</span>
          <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 tabular-nums">
            {OBIAGE_TRICOLOR_CM.sideA} : {OBIAGE_TRICOLOR_CM.center} : {OBIAGE_TRICOLOR_CM.sideB} cm
          </span>
        </div>
        <button type="button" onClick={onRotate} className="font-mono text-[9.5px] border border-neutral-200 bg-neutral-50 hover:border-neutral-950 px-2 py-0.5 text-neutral-600 transition-colors">⇄ ROTATE</button>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between font-mono text-[9px] text-neutral-400">
          <span>FLAT / 約{OBIAGE_TOTAL_LENGTH_CM} × {OBIAGE_WIDTH_CM} cm</span>
          <span>タップで面切替</span>
        </div>
        <div className="grid w-full h-10 border border-neutral-300 overflow-hidden bg-white" style={flatGrid}>
          {ZONE_META.map((z, i) => (
            <button key={z.id} type="button" onClick={() => onSelectZone(z.id)} style={buildHorizontalStripStyle(blocks[z.id], outputs[z.id], 0.78)} className={'relative h-full w-full' + (i > 0 ? ' border-l border-neutral-900/20' : '') + (activeZone === z.id ? ' ring-2 ring-inset ring-neutral-950 z-10' : ' opacity-90 hover:opacity-100')}>
              <span className="sr-only">{z.shortLabel}</span>
            </button>
          ))}
        </div>
        <div className="grid w-full text-center" style={flatGrid}>
          {ZONE_META.map((z) => (
            <button key={z.id} type="button" onClick={() => onSelectZone(z.id)} className={'pt-0.5 text-[10px] ' + (activeZone === z.id ? 'font-semibold text-neutral-950' : 'text-neutral-500 hover:text-neutral-900')}>
              {z.shortLabel}<span className="ml-1 font-mono text-[8.5px] text-neutral-400 tabular-nums">{z.cm}cm</span>
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-neutral-200 pt-3 space-y-2">
        <div className="font-mono text-[9px] tracking-[0.12em] text-neutral-400">3-WAY STYLING / 結び方による表情の変化</div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <div className="grid h-5 border border-neutral-200 overflow-hidden" style={{ gridTemplateColumns: '42fr 16fr 42fr' }}>
              <div style={buildHorizontalStripStyle(blocks.center, outputs.center, 0.55)} />
              <div className="border-x border-black/15" style={buildHorizontalStripStyle(blocks.sideA, outputs.sideA, 0.55)} />
              <div style={buildHorizontalStripStyle(blocks.center, outputs.center, 0.55)} />
            </div>
            <div className="text-[9.5px] text-neutral-600 leading-tight">① 端A一結び</div>
          </div>
          <div className="space-y-1">
            <div className="grid h-5 border border-neutral-200 overflow-hidden" style={{ gridTemplateColumns: '42fr 16fr 42fr' }}>
              <div style={buildHorizontalStripStyle(blocks.center, outputs.center, 0.55)} />
              <div className="border-x border-black/15" style={buildHorizontalStripStyle(blocks.sideB, outputs.sideB, 0.55)} />
              <div style={buildHorizontalStripStyle(blocks.center, outputs.center, 0.55)} />
            </div>
            <div className="text-[9.5px] text-neutral-600 leading-tight">② 端B一結び</div>
          </div>
          <div className="space-y-1">
            <div className="grid h-5 border border-neutral-200 overflow-hidden" style={{ gridTemplateColumns: '34fr 16fr 16fr 34fr' }}>
              <div style={buildHorizontalStripStyle(blocks.center, outputs.center, 0.55)} />
              <div className="border-l border-black/15" style={buildHorizontalStripStyle(blocks.sideA, outputs.sideA, 0.55)} />
              <div className="border-x border-black/15" style={buildHorizontalStripStyle(blocks.sideB, outputs.sideB, 0.55)} />
              <div style={buildHorizontalStripStyle(blocks.center, outputs.center, 0.55)} />
            </div>
            <div className="text-[9.5px] text-neutral-600 leading-tight">③ 3色見せ</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ObiageFullAdjustPanel({
  adjustSubTab, onChangeSubTab, stageView, onUpdateStageView,
  groups, backDesatPct, activeGroupId, isolateActive, perspEnabled, handleZoomOut, copyGroupFeedback,
  onSelectGroup, onToggleIsolate, onTogglePersp, onToggleHandleZoomOut,
  onApplyTestPattern, onUpdateCorner, onUpdateField, onUpdateBackDesat, onCopyCode, onResetAll, onClose,
}: {
  adjustSubTab: AdjustSubTab; onChangeSubTab: (t: AdjustSubTab) => void;
  stageView: ObiageStageView; onUpdateStageView: (patch: Partial<ObiageStageView>) => void;
  groups: ObiageLayerGroupSpec[]; backDesatPct: number; activeGroupId: ObiageLayerGroupId;
  isolateActive: boolean; perspEnabled: boolean; handleZoomOut: boolean; copyGroupFeedback: 'idle' | 'copied' | 'error';
  onSelectGroup: (id: ObiageLayerGroupId) => void; onToggleIsolate: () => void;
  onTogglePersp: (v: boolean) => void; onToggleHandleZoomOut: () => void;
  onApplyTestPattern: (kind: 'stripe' | 'checker' | 'houndstooth') => void;
  onUpdateCorner: (id: ObiageLayerGroupId, key: QuadCornerKey, pt: [number, number]) => void;
  onUpdateField: (id: ObiageLayerGroupId, field: GroupFieldKey, value: number) => void;
  onUpdateBackDesat: (v: number) => void; onCopyCode: () => void; onResetAll: () => void; onClose: () => void;
}) {
  const g = groups.find((item) => item.id === activeGroupId) ?? groups[0];
  const sliders: Array<{ field: GroupFieldKey; label: string; min: number; max: number; step: number; fmt: (v: number) => string }> = [
    { field: 'widthMm', label: 'WIDTH MM（幅基準）', min: 60, max: 400, step: 5, fmt: (v) => Math.round(v) + 'mm' },
    { field: 'lengthMm', label: 'LENGTH MM（長手基準）', min: 60, max: 800, step: 5, fmt: (v) => Math.round(v) + 'mm' },
    { field: 'scale', label: 'SCALE（柄倍率）', min: 40, max: 200, step: 1, fmt: (v) => Math.round(v) + '%' },
    { field: 'segments', label: 'SEGMENTS（分割）', min: 4, max: 24, step: 1, fmt: (v) => String(Math.round(v)) },
    { field: 'shiftX', label: 'SHIFT X（柄の横送り）', min: -50, max: 50, step: 0.5, fmt: (v) => v.toFixed(1) + '%' },
    { field: 'shiftY', label: 'SHIFT Y（柄の縦送り）', min: -50, max: 50, step: 0.5, fmt: (v) => v.toFixed(1) + '%' },
  ];

  return (
    <div className="bg-white border-2 border-neutral-950 p-3.5 text-left space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200">
        <div>
          <h4 className="text-[11.5px] font-semibold text-neutral-950">帯揚げ サイズ・位置調整モード</h4>
          <p className="text-[10px] text-neutral-500">調整内容は自動保存されます。決まったら下のボタンでコードをコピーしてください。</p>
        </div>
        <button type="button" onClick={onClose} className="shrink-0 px-2 py-1 border border-neutral-300 text-[10px] hover:border-neutral-950">閉じる ×</button>
      </div>

      <div className="grid grid-cols-2 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
        <button type="button" onClick={() => onChangeSubTab('stage')} className={'py-2 text-[11px] ' + (adjustSubTab === 'stage' ? 'bg-neutral-950 text-white font-semibold' : 'text-neutral-600 hover:text-neutral-950')}>① 画像サイズ・位置</button>
        <button type="button" onClick={() => onChangeSubTab('mesh')} className={'py-2 text-[11px] ' + (adjustSubTab === 'mesh' ? 'bg-neutral-950 text-white font-semibold' : 'text-neutral-600 hover:text-neutral-950')}>② 柄のパース・位置</button>
      </div>

      {adjustSubTab === 'stage' ? (
        <div className="space-y-3 bg-neutral-50 border border-neutral-200 p-3">
          <p className="text-[10.5px] text-neutral-600 leading-relaxed">正方形枠の点線ガイド（内側3%）を目安に、端が切れない最大の大きさ・中心位置へ合わせてください。</p>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-800">ZOOM / 全体の拡大率</span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => onUpdateStageView({ zoom: Math.max(0.8, Math.round((stageView.zoom - 0.02) * 100) / 100) })} className="h-6 w-6 border border-neutral-300 bg-white text-xs">−</button>
                <span className="min-w-[52px] text-center font-mono text-[11.5px] font-semibold">{Math.round(stageView.zoom * 100)}%</span>
                <button type="button" onClick={() => onUpdateStageView({ zoom: Math.min(1.8, Math.round((stageView.zoom + 0.02) * 100) / 100) })} className="h-6 w-6 border border-neutral-300 bg-white text-xs">＋</button>
              </div>
            </div>
            <input type="range" min="0.80" max="1.80" step="0.01" value={stageView.zoom} onChange={(e) => onUpdateStageView({ zoom: Number(e.target.value) })} className="lab-slider" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-800">OFFSET X / 左右位置</span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => onUpdateStageView({ offsetX: Math.max(-30, Math.round((stageView.offsetX - 0.5) * 10) / 10) })} className="h-6 w-6 border border-neutral-300 bg-white text-xs">←</button>
                <span className="min-w-[52px] text-center font-mono text-[11.5px] font-semibold">{fmtSignedPct(stageView.offsetX)}</span>
                <button type="button" onClick={() => onUpdateStageView({ offsetX: Math.min(30, Math.round((stageView.offsetX + 0.5) * 10) / 10) })} className="h-6 w-6 border border-neutral-300 bg-white text-xs">→</button>
              </div>
            </div>
            <input type="range" min="-30" max="30" step="0.5" value={stageView.offsetX} onChange={(e) => onUpdateStageView({ offsetX: Number(e.target.value) })} className="lab-slider" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-800">OFFSET Y / 上下位置</span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => onUpdateStageView({ offsetY: Math.max(-30, Math.round((stageView.offsetY - 0.5) * 10) / 10) })} className="h-6 w-6 border border-neutral-300 bg-white text-xs">↑</button>
                <span className="min-w-[52px] text-center font-mono text-[11.5px] font-semibold">{fmtSignedPct(stageView.offsetY)}</span>
                <button type="button" onClick={() => onUpdateStageView({ offsetY: Math.min(30, Math.round((stageView.offsetY + 0.5) * 10) / 10) })} className="h-6 w-6 border border-neutral-300 bg-white text-xs">↓</button>
              </div>
            </div>
            <input type="range" min="-30" max="30" step="0.5" value={stageView.offsetY} onChange={(e) => onUpdateStageView({ offsetY: Number(e.target.value) })} className="lab-slider" />
          </div>
          <div className="flex gap-1.5 pt-1">
            <button type="button" onClick={() => onUpdateStageView({ zoom: 1, offsetX: 0, offsetY: 0 })} className="px-2.5 py-1 border border-neutral-300 bg-white text-[10px] hover:border-neutral-950">等倍（100%・中央）</button>
            <button type="button" onClick={() => onUpdateStageView({ ...INITIAL_STAGE_VIEW })} className="px-2.5 py-1 border border-neutral-300 bg-white text-[10px] hover:border-neutral-950">画像位置だけ元に戻す</button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={onToggleHandleZoomOut} className={'px-2 py-1 text-[10px] border ' + (handleZoomOut ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300 text-neutral-800')}>{handleZoomOut ? 'ハンドル全体表示中（枠外操作OK）' : '本番ズーム確認中'}</button>
              <button type="button" onClick={onToggleIsolate} className={'px-2 py-1 text-[10px] border ' + (isolateActive ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300')}>選択面のみ強調</button>
              <button type="button" onClick={() => onTogglePersp(!perspEnabled)} className={'px-2 py-1 text-[10px] border ' + (perspEnabled ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300')}>{perspEnabled ? '4点パースON' : '平面'}</button>
            </div>
            <div className="flex gap-1">
              <button type="button" onClick={() => onApplyTestPattern('stripe')} className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950">細縞</button>
              <button type="button" onClick={() => onApplyTestPattern('checker')} className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950">市松</button>
              <button type="button" onClick={() => onApplyTestPattern('houndstooth')} className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950">千鳥</button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
            {groups.map((item) => (
              <button key={item.id} type="button" onClick={() => onSelectGroup(item.id)} className={'py-1.5 text-[10.5px] ' + (item.id === g.id ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600')}>{item.shortLabel}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {CORNER_META.map((item) => {
              const pt = g.quad[item.key];
              return (
                <div key={item.key} className="bg-neutral-50 border border-neutral-200 p-2 space-y-1.5">
                  <div className="flex justify-between text-[9.5px] font-mono"><span>{item.short}</span><span>{pt[0].toFixed(1)}, {pt[1].toFixed(1)}</span></div>
                  <input type="range" min="-25" max="125" step="0.2" value={pt[0]} onChange={(e) => onUpdateCorner(g.id, item.key, [Number(e.target.value), pt[1]])} className="lab-slider" />
                  <input type="range" min="-25" max="125" step="0.2" value={pt[1]} onChange={(e) => onUpdateCorner(g.id, item.key, [pt[0], Number(e.target.value)])} className="lab-slider" />
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            {sliders.map((s) => (
              <div key={s.field}>
                <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1"><span>{s.label}</span><span className="font-mono text-neutral-900">{s.fmt(g[s.field])}</span></div>
                <input type="range" min={s.min} max={s.max} step={s.step} value={g[s.field]} onChange={(e) => onUpdateField(g.id, s.field, Number(e.target.value))} className="lab-slider" />
              </div>
            ))}
            <div className="col-span-2">
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1"><span>TEX ROT / 柄の回転角</span><span className="font-mono text-neutral-900">{fmtSignedDeg(g.texRot)}</span></div>
              <input type="range" min="-180" max="180" step="0.5" value={g.texRot} onChange={(e) => onUpdateField(g.id, 'texRot', Number(e.target.value))} className="lab-slider" />
              <div className="mt-1.5 flex gap-1">{QUICK_ROT_DEGREES.map((deg) => <button key={deg} type="button" onClick={() => onUpdateField(g.id, 'texRot', deg)} className="flex-1 py-0.5 font-mono text-[9.5px] border border-neutral-200 bg-white">{fmtSignedDeg(deg)}</button>)}</div>
            </div>
            <div className="col-span-2">
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1"><span>01 裏面彩度ダウン</span><span className="font-mono text-neutral-900">-{Math.round(backDesatPct)}%</span></div>
              <input type="range" min="0" max="85" step="5" value={backDesatPct} onChange={(e) => onUpdateBackDesat(Number(e.target.value))} className="lab-slider" />
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-1 border-t border-neutral-200">
        <button type="button" onClick={onCopyCode} className="flex-1 py-2.5 bg-neutral-950 text-white text-[11px] font-medium hover:bg-neutral-800">
          {copyGroupFeedback === 'copied' ? '調整コードをコピーしました！（チャットに貼ってください）' : copyGroupFeedback === 'error' ? 'コピー失敗' : '調整コードをコピー（画像位置＋3面パース一括）'}
        </button>
        <button type="button" onClick={onResetAll} className="px-3 py-2 border border-neutral-300 bg-white text-[10.5px] hover:border-neutral-950">初期値に戻す</button>
      </div>
    </div>
  );
}

function HoundstoothScaleSlider({ value, onChange }: { value: number; onChange: (mm: number) => void }) {
  const idx = findClosestHoundstoothIndex(value);
  const maxIdx = HOUNDSTOOTH_MM_STEPS.length - 1;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-neutral-700">千鳥1柄の大きさ</span>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => onChange(HOUNDSTOOTH_MM_STEPS[Math.max(0, idx - 1)])} className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100" aria-label="千鳥を細かくする">−</button>
          <span className="min-w-[50px] text-center font-mono text-[12px] font-medium tabular-nums">{fmtMm(value)}mm</span>
          <button type="button" onClick={() => onChange(HOUNDSTOOTH_MM_STEPS[Math.min(maxIdx, idx + 1)])} className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100" aria-label="千鳥を大きくする">＋</button>
        </div>
      </div>
      <input type="range" min={0} max={maxIdx} step={1} value={idx} onChange={(e) => onChange(HOUNDSTOOTH_MM_STEPS[Number(e.target.value)])} className="lab-slider" />
      <div className="flex justify-between text-[9.5px] text-neutral-400">
        <span>← 極小（遠目無地風）</span>
        <span>小千鳥</span>
        <span>大千鳥 →</span>
      </div>
    </div>
  );
}

function StepperSlider({
  label, value, unit, min, max, step = 1, onChange,
}: {
  label: string; value: number; unit: string; min: number; max: number; step?: number; onChange: (v: number) => void;
}) {
  const shown = unit === '×2' ? value * 2 : value;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-neutral-700">{label}</span>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => onChange(Math.round(Math.max(min, value - step) * 10) / 10)} className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100" aria-label={label + 'を減らす'}>−</button>
          <span className="min-w-[50px] text-center font-mono text-[12px] font-medium tabular-nums">{fmtMm(shown)}mm</span>
          <button type="button" onClick={() => onChange(Math.round(Math.min(max, value + step) * 10) / 10)} className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100" aria-label={label + 'を増やす'}>＋</button>
        </div>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="lab-slider" />
    </div>
  );
}

function SpecimenColorGrid({
  selectedHex, onSelect, query, onQueryChange, family, onFamilyChange, recentColors, compact = false,
}: {
  selectedHex: string; onSelect: (hex: string) => void; query: string; onQueryChange: (v: string) => void;
  family: ColorFamily; onFamilyChange: (f: ColorFamily) => void; recentColors: string[]; compact?: boolean;
}) {
  const t = query.trim().toLowerCase();
  const filtered = useMemo(
    () => TRADITIONAL_COLORS.filter((c) => {
      if (family !== 'all' && getColorFamily(c.hex) !== family) return false;
      if (!t) return true;
      return c.name.toLowerCase().includes(t) || c.text.toLowerCase().includes(t) || c.hex.toLowerCase().includes(t);
    }),
    [t, family]
  );
  return (
    <div className="space-y-2">
      <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-thin items-center">
        {recentColors.length > 0 && (
          <React.Fragment>
            <span className="shrink-0 font-mono text-[8.5px] text-neutral-400 pr-0.5">最近</span>
            {recentColors.slice(0, 5).map((hex) => {
              const sel = hex.toLowerCase() === selectedHex.toLowerCase();
              return (
                <button key={'r-' + hex} type="button" onClick={() => onSelect(hex)} title={formatColorShort(hex)} className={'shrink-0 h-6 w-6 border ' + (sel ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-300')} style={{ backgroundColor: hex }} />
              );
            })}
            <span className="shrink-0 w-px h-4 bg-neutral-200 mx-0.5" aria-hidden="true" />
          </React.Fragment>
        )}
        <span className="shrink-0 font-mono text-[8.5px] text-neutral-400 pr-0.5">定番</span>
        {QUICK_CLASSIC_HEXES.map((item) => {
          const sel = item.hex.toLowerCase() === selectedHex.toLowerCase();
          return (
            <button key={'q-' + item.hex} type="button" onClick={() => onSelect(item.hex)} className={'shrink-0 flex items-center gap-1 border px-1.5 py-0.5 text-[9.5px] ' + (sel ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-200 bg-white text-neutral-700')}>
              <span className="h-2.5 w-2.5 border border-black/15" style={{ backgroundColor: item.hex }} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-thin">
        {COLOR_FAMILIES.map((f) => (
          <button key={f.id} type="button" onClick={() => onFamilyChange(f.id)} className={'shrink-0 px-2 py-1 text-[10px] border transition-colors ' + (family === f.id ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-500')}>{f.label}</button>
        ))}
      </div>
      <div className="relative">
        <input type="text" value={query} onChange={(e) => onQueryChange(e.target.value)} placeholder="色名・よみ・HEX で検索" className="w-full border border-neutral-200 bg-white px-2.5 py-1.5 pr-7 text-[11px] focus:border-neutral-950 focus:outline-none" />
        {query && <button type="button" onClick={() => onQueryChange('')} aria-label="検索クリア" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400">×</button>}
      </div>
      <div className={compact ? 'pr-0.5' : 'max-h-[260px] overflow-y-auto pr-1 scrollbar-thin'}>
        {filtered.length > 0 ? (
          <div className="grid grid-cols-5 gap-1.5">
            {filtered.map((col) => {
              const sel = col.hex.toLowerCase() === selectedHex.toLowerCase();
              return (
                <button key={col.name} type="button" title={col.name + ' ' + col.hex.toUpperCase()} onClick={() => onSelect(col.hex)} className={'flex flex-col bg-white border text-left overflow-hidden ' + (sel ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-500')}>
                  <div className="h-7 w-full border-b border-neutral-200/70" style={{ backgroundColor: col.hex }} />
                  <div className="px-1 py-1 flex items-center justify-between gap-0.5">
                    <span className="text-[8.5px] leading-none text-neutral-700 truncate">{col.name.split(' ')[0]}</span>
                    {sel && <span className="h-1.5 w-1.5 rounded-full bg-neutral-950 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        ) : <p className="py-5 text-center text-[11px] text-neutral-400">一致する色が見つかりませんでした。</p>}
      </div>
    </div>
  );
}

export default function ObiagePage() {
  const [mode, setMode] = useState<ObiageMode>('tricolor');
  const [activeZone, setActiveZone] = useState<ObiageZoneId>('center');
  const [mobileTab, setMobileTab] = useState<MobileTabId>('pattern');
  const [mobilePreviewMode, setMobilePreviewMode] = useState<'auto' | 'large'>('auto');
  const [mobileCompactPreview, setMobileCompactPreview] = useState<boolean>(false);

  const [tricolorBlocks, setTricolorBlocks] = useState<TricolorBlocks>({
    sideA: { ...DEFAULT_TRICOLOR_BLOCKS.sideA },
    center: { ...DEFAULT_TRICOLOR_BLOCKS.center },
    sideB: { ...DEFAULT_TRICOLOR_BLOCKS.sideB },
  });
  const [singlePattern, setSinglePattern] = useState<SharedPatternState>({ ...DEFAULT_SINGLE_PATTERN });

  const [stageView, setStageView] = useState<ObiageStageView>({ ...INITIAL_STAGE_VIEW });
  const [groups, setGroups] = useState<ObiageLayerGroupSpec[]>(() => cloneGroups(INITIAL_OBIAGE_GROUPS));
  const [perspEnabled, setPerspEnabled] = useState<boolean>(true);
  const [backDesatPct, setBackDesatPct] = useState<number>(INITIAL_BACK_DESAT_PCT);
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');

  const [debugAllowed, setDebugAllowed] = useState<boolean>(ENABLE_ADJUST_UI_BUTTON);
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [adjustSubTab, setAdjustSubTab] = useState<AdjustSubTab>('stage');
  const [handleZoomOut, setHandleZoomOut] = useState<boolean>(true);
  const [activeGroupId, setActiveGroupId] = useState<ObiageLayerGroupId>('right');
  const [isolateActive, setIsolateActive] = useState<boolean>(false);
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);
  const [isPrintMode, setIsPrintMode] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [maskImages, setMaskImages] = useState<Record<string, HTMLImageElement>>({});
  const [tileMipCache, setTileMipCache] = useState<Record<string, HTMLCanvasElement[]>>({});
  const [openPaletteFor, setOpenPaletteFor] = useState<'bg' | 'pattern'>('bg');
  const [desktopPaletteOpen, setDesktopPaletteOpen] = useState<boolean>(false);
  const [colorQuery, setColorQuery] = useState<string>('');
  const [colorFamily, setColorFamily] = useState<ColorFamily>('all');
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);

  // 落款プレート刻印ステート（正式シリアル・製作年月は工場PC用 ?print=1 バーから入力）
  const [title, setTitle] = useState<string>(TRICOLOR_PRESETS[0].suggestedTitle);
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [stampEnabled, setStampEnabled] = useState<boolean>(true);
  const [stampTheme, setStampTheme] = useState<PrintStampTheme>('light');
  const [stampPosition, setStampPosition] = useState<PrintStampPosition>('bottom');
  const [formalSerial, setFormalSerial] = useState<string>('');
  const [prodYearMonth, setProdYearMonth] = useState<string>(DEFAULT_PROD_YEAR_MONTH);
  const [stampPreviewUrl, setStampPreviewUrl] = useState<string | null>(null);

  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyGroupFeedback, setCopyGroupFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [printMessage, setPrintMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{ message: string; redirectUrl?: string } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const groupCopyTimerRef = useRef<number | null>(null);
  const blurTimerRef = useRef<number | null>(null);
  const printDims = useMemo(() => getPrintDimensions('obiage'), []);

  const markImageFailed = useCallback((src: string) => setFailedSrcs((p) => (p[src] ? p : { ...p, [src]: true })), []);

  // 初回マウント：調整ドラフト・URLパラメータ・共有柄・最近使った色の復元
  useEffect(() => {
    setSerialNumber(createSerialId());
    setRecentColors(loadRecentColors());
    if (typeof window !== 'undefined') {
      try {
        const rawDraft = window.localStorage.getItem(ADJUST_DRAFT_STORAGE_KEY);
        if (rawDraft) {
          const parsed = JSON.parse(rawDraft) as {
            stageView?: ObiageStageView;
            groups?: ObiageLayerGroupSpec[];
            backDesatPct?: number;
          };
          if (parsed.stageView && typeof parsed.stageView.zoom === 'number') {
            setStageView({
              zoom: Math.max(0.8, Math.min(1.8, parsed.stageView.zoom)),
              offsetX: Math.max(-30, Math.min(30, parsed.stageView.offsetX ?? 0)),
              offsetY: Math.max(-30, Math.min(30, parsed.stageView.offsetY ?? 0)),
            });
          }
          if (Array.isArray(parsed.groups) && parsed.groups.length === INITIAL_OBIAGE_GROUPS.length) {
            setGroups(cloneGroups(parsed.groups));
          }
          if (typeof parsed.backDesatPct === 'number') {
            setBackDesatPct(parsed.backDesatPct);
          }
        }
      } catch {}
      setDraftHydrated(true);

      const params = new URLSearchParams(window.location.search);
      const dbg = params.get('debug') === '1' || params.get('adjust') === '1';
      if (dbg) {
        setDebugAllowed(true);
        setShowAdjustPanel(true);
      }

      const printFlag = params.get('print') === '1';
      const specParam = params.get('spec');
      let restoredFromSpec = false;
      if (specParam) {
        const decoded = decodeSpecToken(specParam);
        if (decoded) {
          restoredFromSpec = true;
          setMode(decoded.m === 's' ? 'single' : 'tricolor');
          setTricolorBlocks({ sideA: decoded.a, center: decoded.c, sideB: decoded.b });
          setSinglePattern(decoded.s);
          if (decoded.t) setTitle(decoded.t);
          if (decoded.id) setSerialNumber(decoded.id);
          if (decoded.se !== undefined) setStampEnabled(decoded.se === 1);
          if (decoded.st) setStampTheme(decoded.st);
          if (decoded.sp) setStampPosition(decoded.sp);
        }
      }
      if (printFlag) setIsPrintMode(true);

      if (!restoredFromSpec && isPatternSyncEnabled()) {
        const shared = loadSharedPattern();
        if (shared && shared.sourceItem !== 'obiage') {
          const clean = sanitizeSharedState(shared, DEFAULT_SINGLE_PATTERN);
          setMode('tricolor');
          setActiveZone('center');
          setTricolorBlocks({
            sideA: createPlainSharedPattern(OBIAGE_DEFAULT_END_HEX),
            center: clean,
            sideB: createPlainSharedPattern(OBIAGE_DEFAULT_END_HEX),
          });
          setSinglePattern(clean);
          setSyncNotice('他アイテムの柄を中央に引き継ぎました（両端は生成り）');
        }
      }
    }
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (groupCopyTimerRef.current !== null) window.clearTimeout(groupCopyTimerRef.current);
      if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!draftHydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        ADJUST_DRAFT_STORAGE_KEY,
        JSON.stringify({ stageView, groups, backDesatPct })
      );
    } catch {}
  }, [draftHydrated, stageView, groups, backDesatPct]);

  useEffect(() => subscribeSharedPattern(() => {}), []);

  useEffect(() => {
    let cancelled = false;
    ALL_OBIAGE_SRCS.forEach((src) => {
      loadImage(src).then((img) => { if (!cancelled) setMaskImages((p) => ({ ...p, [src]: img })); }).catch(() => { if (!cancelled) markImageFailed(src); });
    });
    return () => { cancelled = true; };
  }, [markImageFailed]);

  const tricolorOutputs = useMemo<Record<ObiageZoneId, ObiagePatternOutput>>(() => ({
    sideA: buildObiagePatternOutput(tricolorBlocks.sideA),
    center: buildObiagePatternOutput(tricolorBlocks.center),
    sideB: buildObiagePatternOutput(tricolorBlocks.sideB),
  }), [tricolorBlocks]);
  const singleOutput = useMemo(() => buildObiagePatternOutput(singlePattern), [singlePattern]);

  const renderLayers = useMemo<ObiageRenderLayer[]>(() => {
    if (mode === 'single') {
      return [
        { id: 'obiage01', src: OBIAGE_IMAGES.back, z: 10, groupId: 'back', output: singleOutput, patternType: singlePattern.patternType, isBack: true },
        { id: 'obiage02', src: OBIAGE_IMAGES.rightBase, z: 20, groupId: 'right', output: singleOutput, patternType: singlePattern.patternType, isBack: false },
        { id: 'obiage03', src: OBIAGE_IMAGES.leftBase, z: 30, groupId: 'left', output: singleOutput, patternType: singlePattern.patternType, isBack: false },
      ];
    }
    return [
      { id: 'obiage01', src: OBIAGE_IMAGES.back, z: 10, groupId: 'back', output: tricolorOutputs.center, patternType: tricolorBlocks.center.patternType, isBack: true },
      { id: 'obiage02', src: OBIAGE_IMAGES.rightBase, z: 20, groupId: 'right', output: tricolorOutputs.center, patternType: tricolorBlocks.center.patternType, isBack: false },
      { id: 'obiage04', src: OBIAGE_IMAGES.rightOverlay, z: 25, groupId: 'right', output: tricolorOutputs.sideA, patternType: tricolorBlocks.sideA.patternType, isBack: false },
      { id: 'obiage03', src: OBIAGE_IMAGES.leftBase, z: 30, groupId: 'left', output: tricolorOutputs.center, patternType: tricolorBlocks.center.patternType, isBack: false },
      { id: 'obiage05', src: OBIAGE_IMAGES.leftOverlay, z: 35, groupId: 'left', output: tricolorOutputs.sideB, patternType: tricolorBlocks.sideB.patternType, isBack: false },
    ];
  }, [mode, singleOutput, singlePattern.patternType, tricolorOutputs, tricolorBlocks]);

  useEffect(() => {
    let cancelled = false;
    const needed = new Map<string, ObiagePatternOutput>();
    renderLayers.forEach((l) => {
      if (l.patternType === 'plain') return;
      const key = l.output.svgDataUrl + '|' + l.output.bgColor;
      if (!tileMipCache[key]) needed.set(key, l.output);
    });
    needed.forEach((output, key) => {
      createPatternTileMips(output, TILE_CANVAS_SIZE).then((mips) => {
        if (!cancelled) {
          setTileMipCache((prev) => {
            if (prev[key]) return prev;
            const next = Object.keys(prev).length > 24 ? {} : { ...prev };
            next[key] = mips;
            return next;
          });
        }
      }).catch(() => {});
    });
    return () => { cancelled = true; };
  }, [renderLayers, tileMipCache]);

  const missingImages = useMemo(() => renderLayers.map((l) => l.src).filter((s) => Boolean(failedSrcs[s])), [renderLayers, failedSrcs]);
  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle = title.trim() || (mode === 'tricolor' ? 'トリコロール帯揚げ' : 'カスタム帯揚げ');

  const stampTargetBandBg =
    mode === 'single'
      ? singlePattern.bgColor
      : stampPosition === 'top'
        ? tricolorBlocks.sideA.bgColor
        : tricolorBlocks.sideB.bgColor;

  const stampPositionLabel =
    mode === 'tricolor'
      ? stampPosition === 'top'
        ? '上端（端A側）'
        : '下端（端B側）'
      : stampPosition === 'top'
        ? '上端側'
        : '下端側';

  // 実際の原寸PNG／SVG書き出しに渡す刻印オプション
  const printStampOptions = useMemo<PrintStampOptions>(() => ({
    enabled: stampEnabled,
    formalSerial: formalSerial.trim() || undefined,
    title: trimmedTitle,
    prodYearMonth: prodYearMonth.trim() || undefined,
    position: stampPosition,
    theme: stampTheme,
  }), [stampEnabled, formalSerial, trimmedTitle, prodYearMonth, stampPosition, stampTheme]);

  // 落款プレートのリアルタイム見本（クライアント側でのみ生成してハイドレーション警告を回避）
  useEffect(() => {
    if (!stampEnabled) {
      setStampPreviewUrl(null);
      return;
    }
    const previewSerial = formalSerial.trim()
      ? formalSerial.trim()
      : isPrintMode
        ? serialNumber || SAMPLE_FORMAL_SERIAL
        : SAMPLE_FORMAL_SERIAL;
    const previewYm = isPrintMode
      ? prodYearMonth.trim() || undefined
      : prodYearMonth.trim() || DEFAULT_PROD_YEAR_MONTH;
    const url = renderPrintStampPreviewDataUrl({
      itemId: 'obiage',
      serialNumber: previewSerial,
      targetBandBgColor: stampTargetBandBg,
      stamp: {
        enabled: true,
        formalSerial: previewSerial,
        title: trimmedTitle,
        prodYearMonth: previewYm,
        position: stampPosition,
        theme: stampTheme,
      },
      previewDpi: 96,
    });
    setStampPreviewUrl(url);
  }, [
    stampEnabled,
    formalSerial,
    isPrintMode,
    serialNumber,
    prodYearMonth,
    stampTargetBandBg,
    trimmedTitle,
    stampPosition,
    stampTheme,
  ]);

  const printInput = useMemo<ObiageTricolorPrintInput>(() => ({
    mode,
    single: singlePattern,
    sideA: tricolorBlocks.sideA,
    center: tricolorBlocks.center,
    sideB: tricolorBlocks.sideB,
  }), [mode, singlePattern, tricolorBlocks]);

  const buildSpecUrl = useCallback((): string => {
    const token = encodeSpecToken({
      m: mode === 'single' ? 's' : 't',
      a: tricolorBlocks.sideA,
      c: tricolorBlocks.center,
      b: tricolorBlocks.sideB,
      s: singlePattern,
      t: trimmedTitle,
      id: serialNumber || 'IRO-OBG',
      se: stampEnabled ? 1 : 0,
      st: stampTheme,
      sp: stampPosition,
    });
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return origin + '/obiage?print=1&spec=' + token;
  }, [mode, tricolorBlocks, singlePattern, trimmedTitle, serialNumber, stampEnabled, stampTheme, stampPosition]);

  const fullSpecSummary = useMemo(() => {
    const sizeLine = '原稿サイズ: ' + OBIAGE_WIDTH_CM + ' × ' + OBIAGE_TOTAL_LENGTH_CM + ' cm（縦長 / 150dpi: ' + printDims.widthPx + ' × ' + printDims.heightPx + ' px）';
    const stampLine = stampEnabled
      ? '落款プレート刻印: あり（' + STAMP_THEME_LABELS[stampTheme] + ' / ' + stampPositionLabel + '・端から' + DEFAULT_STAMP_MARGIN_END_CM + 'cm内側 / 正式番号は締切後採番）'
      : '落款プレート刻印: なし';
    const lines = mode === 'tricolor'
      ? [
          'アイテム: 帯揚げ（トリコロール / 比率 ' + OBIAGE_TRICOLOR_CM.sideA + ' : ' + OBIAGE_TRICOLOR_CM.center + ' : ' + OBIAGE_TRICOLOR_CM.sideB + ' cm）',
          sizeLine,
          stampLine,
          '【端A（' + OBIAGE_TRICOLOR_CM.sideA + 'cm）】\n' + tricolorOutputs.sideA.specSummary,
          '【中央（' + OBIAGE_TRICOLOR_CM.center + 'cm）】\n' + tricolorOutputs.center.specSummary,
          '【端B（' + OBIAGE_TRICOLOR_CM.sideB + 'cm）】\n' + tricolorOutputs.sideB.specSummary,
          '裏面（01）: 中央柄の裏面表現（彩度 -' + Math.round(backDesatPct) + '%）',
        ]
      : ['アイテム: 帯揚げ（単体）', sizeLine, stampLine, singleOutput.specSummary];
    if (memo.trim()) lines.push('メモ: ' + memo.trim());
    return lines.join('\n');
  }, [mode, tricolorOutputs, singleOutput, backDesatPct, memo, printDims, stampEnabled, stampTheme, stampPositionLabel]);

  const publishShared = (pat: SharedPatternState) => {
    if (isPatternSyncEnabled()) saveSharedPattern(pat, 'obiage');
  };

  const handleUpdateEditorState = (updater: (p: SharedPatternState) => SharedPatternState) => {
    setSyncNotice(null);
    setSubmitResult(null);
    if (mode === 'single') {
      setSinglePattern((prev) => {
        const next = updater(prev);
        publishShared(next);
        return next;
      });
    } else {
      setTricolorBlocks((prev) => {
        const nextZone = updater(prev[activeZone]);
        publishShared(nextZone);
        return { ...prev, [activeZone]: nextZone };
      });
    }
  };

  const handleSelectColor = (hex: string) => {
    setRecentColors(pushRecentColor(hex));
    handleUpdateEditorState((p) => (effectivePaletteTarget === 'bg' ? { ...p, bgColor: hex } : { ...p, patternColor: hex }));
  };

  const handleRotateBlocks = () => {
    setSyncNotice(null);
    setTricolorBlocks((p) => ({ sideA: p.sideB, center: p.sideA, sideB: p.center }));
    setSubmitResult(null);
  };
  const handleShuffleColors = () => {
    const h = pickRandomDistinctHexes(6);
    setSyncNotice(null);
    setTricolorBlocks((p) => {
      const next = {
        sideA: { ...p.sideA, bgColor: h[0], patternColor: h[1] },
        center: { ...p.center, bgColor: h[2], patternColor: h[3] },
        sideB: { ...p.sideB, bgColor: h[4], patternColor: h[5] },
      };
      publishShared(next[activeZone]);
      return next;
    });
    setSubmitResult(null);
  };
  const handleShuffleAll = () => {
    const pool: SharedPatternType[] = ['plain', 'stripe', 'dot', 'grid', 'gingham', 'checker', 'houndstooth'];
    const houndPool = [1.0, 1.8, 3.0, 4.5, 6.0, 10];
    const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
    const h = pickRandomDistinctHexes(6);
    const mk = (bg: string, pat: string): SharedPatternState => {
      const pt = pool[randomInt(0, pool.length - 1)];
      const mm = pt === 'dot' ? randomInt(3, 6) : pt === 'houndstooth' ? houndPool[randomInt(0, houndPool.length - 1)] : pt === 'checker' ? randomInt(4, 12) : randomInt(3, 10);
      return mkPat(pt, bg, pat, mm, randomInt(4, 12), dirs[randomInt(0, 2)], randomInt(0, 1) === 0 ? 'staggered' : 'grid');
    };
    const next = { sideA: mk(h[0], h[1]), center: mk(h[2], h[3]), sideB: mk(h[4], h[5]) };
    setSyncNotice(null);
    setTricolorBlocks(next);
    publishShared(next[activeZone]);
    setSubmitResult(null);
  };

  const handleUpdateStageView = useCallback((patch: Partial<ObiageStageView>) => {
    setStageView((prev) => ({ ...prev, ...patch }));
  }, []);
  const handleUpdateCorner = useCallback((id: ObiageLayerGroupId, key: QuadCornerKey, pt: [number, number]) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, quad: withQuadCorner(g.quad, key, pt) } : g)));
  }, []);
  const handleUpdateGroupField = useCallback((id: ObiageLayerGroupId, field: GroupFieldKey, value: number) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, [field]: value } : g)));
  }, []);
  const handleApplyTestPattern = (kind: 'stripe' | 'checker' | 'houndstooth') => {
    setPerspEnabled(true);
    const base =
      kind === 'stripe'
        ? mkPat('stripe', '#f3f3f2', '#17161a', 3, 5, 'vertical')
        : kind === 'checker'
          ? mkPat('checker', '#f3f3f2', '#17161a', 6, 6)
          : mkPat('houndstooth', '#f3f3f2', '#17161a', 4.5, 6);
    if (mode === 'single') setSinglePattern(base);
    else setTricolorBlocks({ sideA: { ...base, patternColor: '#b94047' }, center: base, sideB: { ...base, patternColor: '#223a70' } });
  };
  const handleResetAllAdjust = () => {
    setStageView({ ...INITIAL_STAGE_VIEW });
    setGroups(cloneGroups(INITIAL_OBIAGE_GROUPS));
    setBackDesatPct(INITIAL_BACK_DESAT_PCT);
    if (typeof window !== 'undefined') {
      try { window.localStorage.removeItem(ADJUST_DRAFT_STORAGE_KEY); } catch {}
    }
  };
  const handleCopyGroupCode = async () => {
    try {
      await navigator.clipboard.writeText(formatAllAdjustAsCode(stageView, groups, backDesatPct));
      setCopyGroupFeedback('copied');
    } catch {
      setCopyGroupFeedback('error');
    }
    if (groupCopyTimerRef.current !== null) window.clearTimeout(groupCopyTimerRef.current);
    groupCopyTimerRef.current = window.setTimeout(() => setCopyGroupFeedback('idle'), 3000);
  };
  const handleToggleAdjustOpen = () => {
    setShowAdjustPanel((prev) => {
      const next = !prev;
      if (next) setMobileTab('preview');
      return next;
    });
  };

  const handleCopySpec = async () => {
    try { await navigator.clipboard.writeText('ID: ' + (serialNumber || 'IRO-OBG') + '\n品名: ' + trimmedTitle + '\n' + fullSpecSummary + '\nプリント出力URL（PC用）: ' + buildSpecUrl()); setCopyFeedback('copied'); }
    catch { setCopyFeedback('error'); }
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyFeedback('idle'), 2500);
  };
  const handleDownloadPreviewPng = async () => {
    setIsExporting(true); setSubmitError(null);
    try {
      const url = await renderObiageCompositePngDataUrl({ layers: renderLayers, groups, shadingOpacity, backDesatPct, perspEnabled, maxSize: 1200, zoomCrop: true, stageView });
      const a = document.createElement('a'); a.href = url; a.download = (serialNumber || 'IRO-OBG') + '_preview.png';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e: unknown) { setSubmitError(e instanceof Error ? e.message : '画像の保存に失敗しました。'); }
    finally { setIsExporting(false); }
  };
  const handleExportPrintPng = async () => {
    setIsPrinting(true); setPrintMessage(null);
    try {
      const d = await exportObiagePrintPng({
        input: printInput,
        serialNumber: serialNumber || 'IRO-OBG',
        stamp: printStampOptions,
      });
      const usedSerial = formalSerial.trim() || serialNumber || 'IRO-OBG';
      const stampText = stampEnabled ? ' / 刻印: No. ' + usedSerial : ' / 刻印なし';
      setPrintMessage({ kind: 'ok', text: '原寸PNGを書き出しました（' + d.widthPx + '×' + d.heightPx + 'px / ' + d.dpi + 'dpi' + stampText + '）' });
    } catch (e: unknown) { setPrintMessage({ kind: 'err', text: e instanceof Error ? e.message : '原寸PNGの出力に失敗しました。PCブラウザまたはSVGをお試しください。' }); }
    finally { setIsPrinting(false); }
  };
  const handleExportPrintSvg = () => {
    try {
      const d = exportObiagePrintSvg({
        input: printInput,
        serialNumber: serialNumber || 'IRO-OBG',
        stamp: printStampOptions,
      });
      const usedSerial = formalSerial.trim() || serialNumber || 'IRO-OBG';
      const stampText = stampEnabled ? ' / 刻印: No. ' + usedSerial : ' / 刻印なし';
      setPrintMessage({ kind: 'ok', text: '原寸SVGを書き出しました（' + d.widthCm + '×' + d.heightCm + 'cm' + stampText + '）' });
    } catch (e: unknown) { setPrintMessage({ kind: 'err', text: e instanceof Error ? e.message : '原寸SVGの出力に失敗しました。' }); }
  };
  const handleSubmitOrder = async () => {
    setIsSubmitting(true); setSubmitError(null); setSubmitResult(null);
    try {
      const id = serialNumber || createSerialId();
      if (!serialNumber) setSerialNumber(id);
      const imageUrl = await renderObiageCompositePngDataUrl({ layers: renderLayers, groups, shadingOpacity, backDesatPct, perspEnabled, maxSize: 800, zoomCrop: true, stageView });
      const summaryWithPrint = fullSpecSummary + '\nプリント出力URL（PC用）: ' + buildSpecUrl();
      const res = await processMakeshopOrder({ title: trimmedTitle, serialNumber: id, imageUrl, itemType: 'obiage', creationMode: 'geometric', specSummary: summaryWithPrint });
      if (!res.success) throw new Error(res.message || 'データ送信に失敗しました。');
      setSubmitResult({ message: res.message || '工房へのデータ送信が完了しました。仕様テキストはクリップボードにもコピーされています。', redirectUrl: res.redirectUrl });
    } catch (e: unknown) { setSubmitError(e instanceof Error ? e.message : 'データ送信処理に失敗しました。'); }
    finally { setIsSubmitting(false); }
  };

  const handleSelectZone = (z: ObiageZoneId) => {
    setActiveZone(z);
    if (openPaletteFor === 'pattern' && tricolorBlocks[z].patternType === 'plain') setOpenPaletteFor('bg');
  };
  const handleInputFocus = () => {
    if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
    setMobileCompactPreview(true);
  };
  const handleInputBlur = () => {
    blurTimerRef.current = window.setTimeout(() => setMobileCompactPreview(false), 180);
  };

  const activeEditorState = mode === 'single' ? singlePattern : tricolorBlocks[activeZone];
  const activeEditorOutput = mode === 'single' ? singleOutput : tricolorOutputs[activeZone];
  const activeZoneInfo = ZONE_META.find((z) => z.id === activeZone) ?? ZONE_META[1];
  const effectivePaletteTarget: 'bg' | 'pattern' = activeEditorState.patternType === 'plain' ? 'bg' : openPaletteFor;

  const isAdjustOpen = debugAllowed && showAdjustPanel;
  const isMeshOverlayActive = isAdjustOpen && adjustSubTab === 'mesh' && perspEnabled;
  const isHandleEditZoomOut = isMeshOverlayActive && handleZoomOut;
  const isFrameGuideActive = isAdjustOpen && adjustSubTab === 'stage';

  const mobilePreviewWrapClass =
    isAdjustOpen
      ? 'w-full aspect-square max-h-[46dvh]'
      : mobilePreviewMode === 'large'
        ? 'w-full aspect-square'
        : mobileTab === 'color'
          ? 'w-full h-[30dvh]'
          : mobileTab === 'pattern'
            ? 'w-full h-[35dvh]'
            : mobileTab === 'order'
              ? 'w-full h-[27dvh]'
              : 'w-full aspect-square max-h-[48dvh]';

  const renderAdjustPanel = () => (
    <ObiageFullAdjustPanel
      adjustSubTab={adjustSubTab}
      onChangeSubTab={setAdjustSubTab}
      stageView={stageView}
      onUpdateStageView={handleUpdateStageView}
      groups={groups}
      backDesatPct={backDesatPct}
      activeGroupId={activeGroupId}
      isolateActive={isolateActive}
      perspEnabled={perspEnabled}
      handleZoomOut={handleZoomOut}
      copyGroupFeedback={copyGroupFeedback}
      onSelectGroup={setActiveGroupId}
      onToggleIsolate={() => setIsolateActive((p) => !p)}
      onTogglePersp={setPerspEnabled}
      onToggleHandleZoomOut={() => setHandleZoomOut((p) => !p)}
      onApplyTestPattern={handleApplyTestPattern}
      onUpdateCorner={handleUpdateCorner}
      onUpdateField={handleUpdateGroupField}
      onUpdateBackDesat={setBackDesatPct}
      onCopyCode={handleCopyGroupCode}
      onResetAll={handleResetAllAdjust}
      onClose={() => setShowAdjustPanel(false)}
    />
  );

  const renderModeAndPresets = (compact: boolean) => (
    <div className="space-y-3">
      <div className="bg-white border border-neutral-200 p-0.5 flex">
        <button type="button" onClick={() => { setMode('tricolor'); setSyncNotice(null); }} className={'flex-1 py-2 text-[11px] ' + (mode === 'tricolor' ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-500 hover:text-neutral-950')}>トリコロール（3面）</button>
        <button type="button" onClick={() => { setMode('single'); setSyncNotice(null); publishShared(singlePattern); }} className={'flex-1 py-2 text-[11px] ' + (mode === 'single' ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-500 hover:text-neutral-950')}>単体（全面同柄）</button>
      </div>
      <div className={compact ? 'space-y-2' : 'bg-white border border-neutral-200 px-4 py-3 space-y-2'}>
        <div className="flex justify-between items-baseline">
          <span className="text-[10.5px] font-medium text-neutral-700">おすすめ{mode === 'tricolor' ? 'トリコロール' : '配色'}</span>
          <span className="font-mono text-[9px] text-neutral-400">PRESETS</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {mode === 'tricolor' ? TRICOLOR_PRESETS.map((pr) => (
            <button key={pr.id} type="button" onClick={() => { setMode('tricolor'); setTricolorBlocks({ sideA: { ...pr.blocks.sideA }, center: { ...pr.blocks.center }, sideB: { ...pr.blocks.sideB } }); setTitle(pr.suggestedTitle); setSyncNotice(null); setSubmitResult(null); publishShared(pr.blocks[activeZone]); }} className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 hover:border-neutral-950">
              <span className="flex shrink-0 border border-black/15">
                <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.blocks.sideA.bgColor }} />
                <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.blocks.center.bgColor }} />
                <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.blocks.sideB.bgColor }} />
              </span>
              <span>{pr.label}</span>
            </button>
          )) : SINGLE_PRESETS.map((pr) => (
            <button key={pr.id} type="button" onClick={() => { setMode('single'); setSinglePattern({ ...pr.pattern }); setTitle(pr.suggestedTitle); setSyncNotice(null); setSubmitResult(null); publishShared(pr.pattern); }} className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 hover:border-neutral-950">
              <span className="flex shrink-0 border border-black/15">
                <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.pattern.bgColor }} />
                {pr.pattern.patternType !== 'plain' && <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.pattern.patternColor }} />}
              </span>
              <span>{pr.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const renderZoneSelector = () => mode === 'tricolor' ? (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <span className="text-[11px] font-medium tracking-[0.06em] text-neutral-900">編集する面（40 : 100 : 40）</span>
        <div className="flex gap-1">
          <button type="button" onClick={handleRotateBlocks} className="font-mono text-[9.5px] border border-neutral-200 bg-white px-2 py-0.5 text-neutral-700 hover:border-neutral-950">⇄ ROTATE</button>
          <button type="button" onClick={handleShuffleColors} className="font-mono text-[9.5px] border border-neutral-200 bg-white px-2 py-0.5 text-neutral-700 hover:border-neutral-950">色のみ</button>
          <button type="button" onClick={handleShuffleAll} className="font-mono text-[9.5px] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white">SHUFFLE</button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {ZONE_META.map((z) => {
          const st = tricolorBlocks[z.id];
          const out = tricolorOutputs[z.id];
          return (
            <button key={z.id} type="button" onClick={() => handleSelectZone(z.id)} className={'flex flex-col border text-left overflow-hidden ' + (activeZone === z.id ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-400')}>
              <div className="h-6 w-full border-b border-neutral-200/80" style={buildHorizontalStripStyle(st, out, 0.55)} />
              <div className="px-2 py-1 bg-white">
                <div className="flex justify-between items-baseline"><span className="text-[10px] font-medium">{z.shortLabel}</span><span className="font-mono text-[8.5px] text-neutral-400">{z.cm}cm</span></div>
                <div className="text-[8.5px] text-neutral-500 truncate">{out.patternLabel}・{formatColorShort(st.bgColor)}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  const renderPatternChoices = () => (
    <div className="space-y-2.5">
      <div className="flex justify-between items-baseline">
        <span className="text-[11px] font-medium text-neutral-900">{mode === 'tricolor' ? '【' + activeZoneInfo.shortLabel + '】柄を選ぶ' : '柄を選ぶ'}</span>
        <span className="font-mono text-[9px] text-neutral-400">PATTERN</span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {PATTERN_OPTIONS.map((opt) => (
          <button
            key={opt.value} type="button" aria-pressed={activeEditorState.patternType === opt.value}
            onClick={() => {
              handleUpdateEditorState((p) => {
                let nextMm = p.primaryMm;
                if (opt.value === 'houndstooth' && p.patternType !== 'houndstooth') {
                  nextMm = OBIAGE_DEFAULT_HOUNDSTOOTH_MM;
                } else if (opt.value !== 'houndstooth' && p.primaryMm < 1) {
                  nextMm = 4;
                }
                return { ...p, patternType: opt.value, primaryMm: nextMm };
              });
              if (opt.value === 'plain') setOpenPaletteFor('bg');
            }}
            className={'flex flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] border transition-colors ' + (activeEditorState.patternType === opt.value ? 'bg-neutral-950 text-white border-neutral-950 font-medium' : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')}
          >
            <PatternGlyph type={opt.value} />
            <span className="leading-none whitespace-nowrap">{opt.label}</span>
          </button>
        ))}
      </div>
      {activeEditorState.patternType === 'stripe' && (
        <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
          {([{ value: 'vertical', label: '縦縞（長手）' }, { value: 'horizontal', label: '横縞（幅）' }, { value: 'diagonal', label: '斜め' }] as const).map((d) => (
            <button key={d.value} type="button" onClick={() => handleUpdateEditorState((p) => ({ ...p, stripeDir: d.value }))} className={'flex-1 py-1.5 text-[10.5px] ' + (activeEditorState.stripeDir === d.value ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500')}>{d.label}</button>
          ))}
        </div>
      )}
      {activeEditorState.patternType === 'dot' && (
        <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
          {([{ value: 'staggered', label: '千鳥' }, { value: 'grid', label: '正方格子' }] as const).map((l) => (
            <button key={l.value} type="button" onClick={() => handleUpdateEditorState((p) => ({ ...p, dotLayout: l.value }))} className={'flex-1 py-1.5 text-[10.5px] ' + (activeEditorState.dotLayout === l.value ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500')}>{l.label}</button>
          ))}
        </div>
      )}
    </div>
  );

  const renderSizeControls = () => {
    if (activeEditorState.patternType === 'plain') return null;
    const isHoundstooth = activeEditorState.patternType === 'houndstooth';
    const isChecker = activeEditorState.patternType === 'checker';
    return (
      <div className="space-y-3 border-t border-neutral-200 pt-3">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">寸法（mm目安）</span>
          <span className="font-mono text-[9.5px] text-neutral-500 tabular-nums">REPEAT {fmtMm(activeEditorOutput.tileSizeMm)}mm</span>
        </div>
        {isHoundstooth ? (
          <HoundstoothScaleSlider
            value={activeEditorState.primaryMm}
            onChange={(v) => handleUpdateEditorState((p) => ({ ...p, primaryMm: v }))}
          />
        ) : (
          <React.Fragment>
            <StepperSlider
              label={
                activeEditorState.patternType === 'dot'
                  ? '水玉の直径'
                  : isChecker
                    ? '1マスの大きさ'
                    : '線の太さ'
              }
              value={activeEditorState.primaryMm}
              unit={activeEditorState.patternType === 'dot' ? '×2' : ''}
              min={1}
              max={activeEditorState.patternType === 'dot' ? 30 : isChecker ? 60 : 40}
              step={isChecker ? 0.5 : 1}
              onChange={(v) => handleUpdateEditorState((p) => ({ ...p, primaryMm: v }))}
            />
            {!isChecker && (
              <StepperSlider
                label="間隔（余白）"
                value={activeEditorState.secondaryMm}
                unit=""
                min={0}
                max={60}
                onChange={(v) => handleUpdateEditorState((p) => ({ ...p, secondaryMm: v }))}
              />
            )}
          </React.Fragment>
        )}
      </div>
    );
  };

  const renderColorSection = (isMobile: boolean) => {
    const selectedHex = effectivePaletteTarget === 'bg' ? activeEditorState.bgColor : activeEditorState.patternColor;
    const isPaletteVisible = isMobile ? true : desktopPaletteOpen;
    const swatchBtn = (target: 'bg' | 'pattern', hex: string, sub: string) => {
      const active = isPaletteVisible && effectivePaletteTarget === target;
      return (
        <button
          type="button"
          onClick={() => {
            setOpenPaletteFor(target);
            if (!isMobile) setDesktopPaletteOpen((prev) => (effectivePaletteTarget === target ? !prev : true));
          }}
          className={'flex flex-col border text-left overflow-hidden ' + (active ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-400')}
        >
          <div className={'h-7 w-full border-b ' + (isLightColor(hex) ? 'border-neutral-200' : 'border-neutral-200/80')} style={{ backgroundColor: hex }} />
          <div className="px-2 py-1 bg-white flex items-baseline justify-between gap-1">
            <div className="min-w-0">
              <div className="font-mono text-[8px] text-neutral-400">{sub}</div>
              <div className="text-[10.5px] font-medium text-neutral-950 truncate">{formatColorShort(hex)}</div>
            </div>
            <span className="font-mono text-[8.5px] text-neutral-400 shrink-0 hidden sm:inline">{hex.toUpperCase()}</span>
          </div>
        </button>
      );
    };

    return (
      <div className="space-y-2.5">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">{mode === 'tricolor' ? '【' + activeZoneInfo.shortLabel + '】色を選ぶ' : '色を選ぶ'}（{TRADITIONAL_COLORS.length}色）</span>
          {activeEditorState.patternType !== 'plain' && (
            <button type="button" onClick={() => handleUpdateEditorState((p) => ({ ...p, bgColor: p.patternColor, patternColor: p.bgColor }))} className="font-mono text-[10px] text-neutral-600 hover:text-neutral-950">⇄ SWAP</button>
          )}
        </div>
        <div className={'grid gap-2 ' + (activeEditorState.patternType === 'plain' ? 'grid-cols-1' : 'grid-cols-2')}>
          {swatchBtn('bg', activeEditorState.bgColor, activeEditorState.patternType === 'plain' ? 'BASE / 無地' : 'GROUND / 地色')}
          {activeEditorState.patternType !== 'plain' && swatchBtn('pattern', activeEditorState.patternColor, 'MOTIF / 柄色')}
        </div>
        {isPaletteVisible && (
          <div className={isMobile ? 'space-y-2' : 'bg-neutral-50 border border-neutral-200 p-3 space-y-2'}>
            {!isMobile && (
              <div className="flex justify-between items-center">
                <span className="text-[10.5px] font-medium text-neutral-700">{effectivePaletteTarget === 'bg' ? '地色（連続で試せます）' : '柄色（連続で試せます）'}</span>
                <button type="button" onClick={() => setDesktopPaletteOpen(false)} className="font-mono text-[10px] text-neutral-500 hover:text-neutral-950">完了 ×</button>
              </div>
            )}
            <SpecimenColorGrid
              selectedHex={selectedHex}
              onSelect={handleSelectColor}
              query={colorQuery} onQueryChange={setColorQuery}
              family={colorFamily} onFamilyChange={setColorFamily}
              recentColors={recentColors}
              compact={isMobile}
            />
          </div>
        )}
      </div>
    );
  };

  const renderOrderSection = (idPrefix: string, isMobile: boolean) => (
    <div className="space-y-3.5">
      <div className="flex justify-between items-baseline">
        <span className="text-[11px] font-medium tracking-[0.06em] text-neutral-900">名づける・お仕立て</span>
        <div className="flex items-center gap-2">
          {isMobile && mobileCompactPreview && (
            <button type="button" onClick={() => setMobileCompactPreview(false)} className="text-[10px] underline text-neutral-500">画像を表示</button>
          )}
          <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums">{serialNumber}</span>
        </div>
      </div>

      <div>
        <label htmlFor={idPrefix + '-title'} className="block font-mono text-[9px] text-neutral-400 mb-1">NAME / この配色の名前（落款プレートに刻印されます）</label>
        <input id={idPrefix + '-title'} type="text" value={title} onFocus={handleInputFocus} onBlur={handleInputBlur} onChange={(e) => setTitle(e.target.value)} placeholder="例：漆黒小千鳥の帯揚げ" className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium focus:border-neutral-950 focus:outline-none" />
      </div>

      {/* 落款プレート刻印（あり／なし切替・配色・配置・作品名ライブプレビュー） */}
      <div className="border border-neutral-200 bg-white p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-medium text-neutral-900 truncate">落款プレート刻印</span>
            <span className="shrink-0 bg-neutral-100 border border-neutral-200 px-1.5 py-px font-mono text-[8.5px] text-neutral-600">無料</span>
          </div>
          <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200 shrink-0">
            <button
              type="button"
              aria-pressed={stampEnabled}
              onClick={() => { setStampEnabled(true); setSubmitResult(null); }}
              className={'px-2.5 py-1 text-[10px] transition-colors ' + (stampEnabled ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600 hover:text-neutral-950')}
            >
              刻印あり
            </button>
            <button
              type="button"
              aria-pressed={!stampEnabled}
              onClick={() => { setStampEnabled(false); setSubmitResult(null); }}
              className={'px-2.5 py-1 text-[10px] transition-colors ' + (!stampEnabled ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600 hover:text-neutral-950')}
            >
              なし
            </button>
          </div>
        </div>

        {stampEnabled ? (
          <React.Fragment>
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              着用時に帯の中へ隠れる端（短辺から約{DEFAULT_STAMP_MARGIN_END_CM}cm内側）に、作品名とシリアル番号を直接プリントします。
            </p>

            <div className="flex flex-wrap gap-1.5 items-center justify-between">
              <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                {(['light', 'dark', 'auto'] as const).map((themeKey) => (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => { setStampTheme(themeKey); setSubmitResult(null); }}
                    className={'px-2 py-1 text-[9.5px] ' + (stampTheme === themeKey ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500 hover:text-neutral-950')}
                  >
                    {STAMP_THEME_LABELS[themeKey]}
                  </button>
                ))}
              </div>
              <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                <button
                  type="button"
                  onClick={() => { setStampPosition('bottom'); setSubmitResult(null); }}
                  className={'px-2 py-1 text-[9.5px] ' + (stampPosition === 'bottom' ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500 hover:text-neutral-950')}
                >
                  {mode === 'tricolor' ? '端B側（下）' : '下端側'}
                </button>
                <button
                  type="button"
                  onClick={() => { setStampPosition('top'); setSubmitResult(null); }}
                  className={'px-2 py-1 text-[9.5px] ' + (stampPosition === 'top' ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500 hover:text-neutral-950')}
                >
                  {mode === 'tricolor' ? '端A側（上）' : '上端側'}
                </button>
              </div>
            </div>

            {stampPreviewUrl && (
              <div className="space-y-1">
                <div className="p-2.5 border border-neutral-200 flex items-center justify-center" style={{ backgroundColor: stampTargetBandBg }}>
                  <img
                    src={stampPreviewUrl}
                    alt="落款プレート刻印プレビュー"
                    className="w-full max-w-[320px] h-auto block"
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-1 text-[9.5px] text-neutral-500">
                  <span>
                    実寸 約{DEFAULT_STAMP_WIDTH_CM}×{DEFAULT_STAMP_HEIGHT_CM}cm／{stampPositionLabel}
                  </span>
                  {!formalSerial.trim() && (
                    <span>※番号・年月は見本（締切後に正式採番）</span>
                  )}
                </div>
              </div>
            )}
          </React.Fragment>
        ) : (
          <p className="text-[10px] text-neutral-500">
            落款プレートを印字せず、柄のみで仕上げます。
          </p>
        )}
      </div>

      <div>
        <label htmlFor={idPrefix + '-memo'} className="block font-mono text-[9px] text-neutral-400 mb-1">NOTE / ご希望メモ（任意）</label>
        <textarea id={idPrefix + '-memo'} rows={2} value={memo} onFocus={handleInputFocus} onBlur={handleInputBlur} onChange={(e) => setMemo(e.target.value)} placeholder="ご要望があればご記入ください" className="w-full border border-neutral-200 bg-white px-3 py-2 text-[12px] focus:border-neutral-950 focus:outline-none" />
      </div>
      {submitError && <div className="border border-red-200 bg-white px-3 py-2 text-[11px] text-red-700">{submitError}</div>}
      {submitResult && (
        <div className="border border-neutral-300 bg-white p-3 text-[11.5px] space-y-2">
          <p className="whitespace-pre-line">{submitResult.message}</p>
          {submitResult.redirectUrl && <a href={submitResult.redirectUrl} className="inline-block bg-neutral-950 px-3.5 py-1.5 text-[11px] text-white">注文画面へ進む →</a>}
        </div>
      )}
      <button type="button" onClick={handleSubmitOrder} disabled={isSubmitting || missingImages.length > 0} className="w-full bg-neutral-950 py-3 px-4 text-center text-white hover:bg-neutral-800 disabled:opacity-50">
        <span className="block text-[13px] font-medium tracking-[0.08em]">{isSubmitting ? 'デザインデータを送信中...' : 'この帯揚げで注文へ進む →'}</span>
        <span className="mt-0.5 block text-[10px] text-neutral-400">工房へデータ送信して注文画面へ</span>
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={handleCopySpec} className="border border-neutral-300 bg-white py-2 text-[11px] hover:border-neutral-950">{copyFeedback === 'copied' ? 'コピー完了' : copyFeedback === 'error' ? 'コピー失敗' : '仕様をコピー'}</button>
        <button type="button" onClick={handleDownloadPreviewPng} disabled={isExporting || missingImages.length > 0} className="border border-neutral-300 bg-white py-2 text-[11px] hover:border-neutral-950 disabled:opacity-40">{isExporting ? '作成中...' : 'プレビュー保存'}</button>
      </div>

      {/* 工場・PC向け 原寸プリント出力 */}
      <div className="border-t border-neutral-200 pt-3 space-y-2">
        <div className="flex flex-wrap justify-between items-baseline gap-1">
          <span className="font-mono text-[9.5px] text-neutral-500">PRINT DATA / {printDims.widthCm}×{printDims.heightCm}cm・{printDims.dpi}dpi 縦長</span>
          <span className="font-mono text-[9px] text-neutral-400 tabular-nums">{printDims.widthPx}×{printDims.heightPx}px</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={handleExportPrintPng} disabled={isPrinting} className="border border-neutral-950 bg-white py-2 text-[10.5px] font-medium text-neutral-950 hover:bg-neutral-50 disabled:opacity-40">{isPrinting ? '出力中...' : '原寸PNG（PC推奨）'}</button>
          <button type="button" onClick={handleExportPrintSvg} className="border border-neutral-300 bg-white py-2 text-[10.5px] text-neutral-800 hover:border-neutral-950">原寸SVG（軽量）</button>
        </div>
        <p className="text-[9.5px] text-neutral-400">
          {stampEnabled
            ? '落款刻印: あり（正式シリアル・製作年月の入力は工場PC用 ?print=1 バーから行えます）'
            : '落款刻印: なし'}
        </p>
        {printMessage && <p className={'text-[10.5px] ' + (printMessage.kind === 'ok' ? 'text-neutral-700' : 'text-red-700')}>{printMessage.text}</p>}
      </div>
      <p className="text-[10px] text-neutral-400">※モニター環境により実物と色味が異なって見える場合があります。</p>
    </div>
  );

  const mobileTabs: Array<{ id: MobileTabId; label: string }> = [
    { id: 'preview', label: '見本' },
    { id: 'pattern', label: mode === 'tricolor' ? '面・柄' : '柄・寸' },
    { id: 'color', label: '色' },
    { id: 'order', label: '注文' },
  ];

  return (
    <div className="h-[100dvh] overflow-hidden lg:h-auto lg:min-h-screen lg:overflow-visible bg-white lg:bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader subtitle="帯揚げ（40:100:40）× 伝統色114色 × 幾何学7柄" />

      {/* 工場PC用 ?print=1 出力バー（正式シリアル番号・製作年月・刻印切替・ライブ確認） */}
      {isPrintMode && (
        <div className="shrink-0 border-b border-neutral-800 bg-neutral-950 text-white px-4 py-3 space-y-2.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] tracking-[0.1em] bg-white/15 px-2 py-0.5">FACTORY PRINT</span>
              <span>
                {printDims.widthCm}×{printDims.heightCm}cm / {printDims.dpi}dpi 縦長（{printDims.widthPx}×{printDims.heightPx}px）
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStampEnabled((v) => !v)}
                className={'px-2.5 py-1 text-[10.5px] border ' + (stampEnabled ? 'border-white bg-white text-neutral-950 font-medium' : 'border-white/50 text-white/80')}
              >
                {stampEnabled ? '刻印: あり' : '刻印: なし'}
              </button>
              <button type="button" onClick={handleExportPrintPng} disabled={isPrinting} className="bg-white text-neutral-950 px-3 py-1 font-semibold disabled:opacity-50">
                {isPrinting ? '出力中...' : '原寸PNG出力'}
              </button>
              <button type="button" onClick={handleExportPrintSvg} className="border border-white/60 px-3 py-1 hover:bg-white/10">
                原寸SVG出力
              </button>
            </div>
          </div>

          {stampEnabled && (
            <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-white/15">
              <div className="space-y-1">
                <label htmlFor="factory-formal-serial-obiage" className="block font-mono text-[9.5px] text-neutral-300">
                  正式シリアル番号（例: 202701-001）
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="factory-formal-serial-obiage"
                    type="text"
                    value={formalSerial}
                    onChange={(e) => setFormalSerial(e.target.value)}
                    placeholder={serialNumber || SAMPLE_FORMAL_SERIAL}
                    className="w-[155px] border border-white/40 bg-neutral-900 px-2 py-1 font-mono text-[12px] text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setFormalSerial((prev) => incrementFormalSerial(prev))}
                    title="連番を+1"
                    className="px-2 py-1 border border-white/40 bg-neutral-800 font-mono text-[11px] hover:bg-neutral-700"
                  >
                    +1
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="factory-prod-ym-obiage" className="block font-mono text-[9.5px] text-neutral-300">
                  製作年月（空欄で非表示）
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="factory-prod-ym-obiage"
                    type="text"
                    value={prodYearMonth}
                    onChange={(e) => setProdYearMonth(e.target.value)}
                    placeholder="2027.02"
                    className="w-[96px] border border-white/40 bg-neutral-900 px-2 py-1 font-mono text-[12px] text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
                  />
                  {PROD_YEAR_MONTH_PRESETS.map((ym) => (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => setProdYearMonth(ym)}
                      className={'px-1.5 py-1 border font-mono text-[9.5px] ' + (prodYearMonth === ym ? 'border-white bg-white text-neutral-950 font-semibold' : 'border-white/35 text-neutral-300 hover:border-white')}
                    >
                      {ym}
                    </button>
                  ))}
                  {prodYearMonth && (
                    <button
                      type="button"
                      onClick={() => setProdYearMonth('')}
                      className="px-1.5 py-1 border border-white/35 text-[9.5px] text-neutral-300 hover:border-white"
                    >
                      消去
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="factory-title-obiage" className="block font-mono text-[9.5px] text-neutral-300">
                  刻印する作品名
                </label>
                <input
                  id="factory-title-obiage"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-[180px] sm:w-[210px] border border-white/40 bg-neutral-900 px-2 py-1 text-[12px] text-white focus:border-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <span className="block font-mono text-[9.5px] text-neutral-300">配色・端</span>
                <div className="flex items-center gap-1">
                  {(['light', 'dark', 'auto'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setStampTheme(t)}
                      className={'px-1.5 py-1 border text-[9.5px] ' + (stampTheme === t ? 'border-white bg-white text-neutral-950 font-semibold' : 'border-white/35 text-neutral-300')}
                    >
                      {t === 'light' ? '白地' : t === 'dark' ? '墨地' : '自動'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStampPosition((p) => (p === 'bottom' ? 'top' : 'bottom'))}
                    className="px-1.5 py-1 border border-white/35 text-[9.5px] text-neutral-200 hover:border-white"
                  >
                    {stampPositionLabel}
                  </button>
                </div>
              </div>

              {stampPreviewUrl && (
                <div className="ml-auto flex items-center gap-2">
                  <img
                    src={stampPreviewUrl}
                    alt="工場出力用 落款プレート確認"
                    className="h-[40px] w-auto block border border-white/30"
                  />
                </div>
              )}
            </div>
          )}

          {printMessage && (
            <p className={'text-[10.5px] ' + (printMessage.kind === 'ok' ? 'text-neutral-200' : 'text-red-300')}>
              {printMessage.text}
            </p>
          )}
          {!formalSerial.trim() && stampEnabled && (
            <p className="text-[10px] text-neutral-400">
              ※正式シリアル番号が未入力のまま出力すると、注文照合ID（{serialNumber || SAMPLE_FORMAL_SERIAL}）が刻印されます。
            </p>
          )}
        </div>
      )}

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:w-full lg:max-w-[1480px] lg:mx-auto lg:px-10 lg:py-7 lg:gap-8 xl:gap-10 lg:items-start">
        <div className={'w-full shrink-0 lg:w-[56%] lg:sticky lg:top-20 z-30 flex flex-col lg:gap-2.5 ' + (mobileCompactPreview ? 'hidden lg:flex' : 'flex')}>
          <div className={'bg-white lg:border lg:border-neutral-200 ' + (isHandleEditZoomOut ? 'overflow-visible' : 'overflow-hidden')}>
            <div className="hidden lg:flex px-4 py-2.5 border-b border-neutral-200 items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2.5">
                <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.06em] bg-neutral-950 text-white">{mode === 'tricolor' ? 'トリコロール帯揚げ' : '帯揚げ'}</span>
                <span className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-400">{mode === 'tricolor' ? '40 : 100 : 40 cm' : 'SINGLE / ' + singleOutput.patternLabel}</span>
              </div>
              <div className="flex items-center gap-3">
                {debugAllowed && (
                  <button type="button" onClick={handleToggleAdjustOpen} className={'px-2.5 py-1 text-[10.5px] border font-medium transition-colors ' + (showAdjustPanel ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white text-neutral-900 border-neutral-950 hover:bg-neutral-100')}>
                    {showAdjustPanel ? '調整を閉じる ×' : 'サイズ・位置調整'}
                  </button>
                )}
                <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                  {([{ id: 'none', label: '陰影なし' }, { id: 'weak', label: '弱' }, { id: 'strong', label: '強' }] as const).map((o) => (
                    <button key={o.id} type="button" onClick={() => setShadingMode(o.id)} className={'px-2 py-0.5 text-[10px] ' + (shadingMode === o.id ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600')}>{o.label}</button>
                  ))}
                </div>
                <button type="button" onClick={() => setIsZoomModalOpen(true)} className="font-mono text-[10px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950">ZOOM</button>
              </div>
            </div>

            <div className={'relative bg-white p-0 transition-all duration-150 lg:w-full lg:h-auto lg:max-h-none lg:aspect-square ' + (isHandleEditZoomOut ? 'overflow-visible ' : 'overflow-hidden ') + mobilePreviewWrapClass}>
              <ObiagePreviewStage
                layers={renderLayers} groups={groups} maskImages={maskImages} tileMipCache={tileMipCache}
                shadingOpacity={shadingOpacity} backDesatPct={backDesatPct} perspEnabled={perspEnabled}
                isolateGroupId={isAdjustOpen && adjustSubTab === 'mesh' && isolateActive ? activeGroupId : null}
                showMeshOverlay={isMeshOverlayActive}
                handleEditZoomOut={isHandleEditZoomOut}
                showFrameGuide={isFrameGuideActive}
                activeGroupId={activeGroupId} onSelectGroup={setActiveGroupId} onUpdateCorner={handleUpdateCorner}
                stageView={stageView} maxRenderSize={900} onImageError={markImageFailed}
              />
            </div>

            {missingImages.length > 0 && (
              <div className="border-t border-red-200 bg-white px-3 py-1.5 text-[10.5px] text-red-700">
                画像読み込み失敗：{missingImages.join(', ')}
              </div>
            )}

            <div className="h-9 border-y lg:border-b-0 border-neutral-200 bg-neutral-50/70 px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {mode === 'tricolor' ? (
                  <React.Fragment>
                    <button type="button" onClick={handleRotateBlocks} className="shrink-0 font-mono text-[9.5px] border border-neutral-300 bg-white px-2 py-0.5 text-neutral-800 active:bg-neutral-100">⇄ 回す</button>
                    <button type="button" onClick={handleShuffleAll} className="shrink-0 font-mono text-[9.5px] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white active:bg-neutral-800">SHUFFLE</button>
                  </React.Fragment>
                ) : (
                  <span className="font-mono text-[9.5px] text-neutral-500 truncate">{OBIAGE_WIDTH_CM}×{OBIAGE_TOTAL_LENGTH_CM}cm / {singleOutput.patternLabel}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {debugAllowed && (
                  <button type="button" onClick={handleToggleAdjustOpen} className={'font-mono text-[9.5px] border px-2 py-0.5 ' + (showAdjustPanel ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-950 bg-white text-neutral-950 font-medium')}>
                    {showAdjustPanel ? '調整中 ×' : 'サイズ・位置調整'}
                  </button>
                )}
                {!isAdjustOpen && (
                  <button type="button" onClick={() => setMobilePreviewMode((m) => (m === 'auto' ? 'large' : 'auto'))} className="lg:hidden font-mono text-[9.5px] border border-neutral-300 bg-white px-1.5 py-0.5 text-neutral-700">
                    {mobilePreviewMode === 'large' ? '標準' : '大画面'}
                  </button>
                )}
                <button type="button" onClick={() => setShadingMode((m) => (m === 'weak' ? 'strong' : m === 'strong' ? 'none' : 'weak'))} className="lg:hidden font-mono text-[9.5px] text-neutral-600">陰影:{shadingMode === 'none' ? 'なし' : shadingMode === 'weak' ? '弱' : '強'}</button>
                <button type="button" onClick={() => setIsZoomModalOpen(true)} className="font-mono text-[9.5px] text-neutral-700 underline underline-offset-2">拡大</button>
              </div>
            </div>
          </div>

          {mode === 'tricolor' && !isAdjustOpen && (
            <div className="hidden lg:block">
              <TricolorDiagramCard blocks={tricolorBlocks} outputs={tricolorOutputs} activeZone={activeZone} onSelectZone={handleSelectZone} onRotate={handleRotateBlocks} />
            </div>
          )}
        </div>

        <div className="lg:hidden flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-3">
          {isAdjustOpen ? (
            renderAdjustPanel()
          ) : (
            <React.Fragment>
              {syncNotice && mobileTab !== 'order' && (
                <div className="mb-3 border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-[10.5px] text-neutral-700 flex items-center justify-between gap-2">
                  <span>{syncNotice}</span>
                  <button type="button" onClick={() => setSyncNotice(null)} className="text-neutral-400">×</button>
                </div>
              )}
              {mobileTab === 'preview' && (
                <div className="space-y-4">
                  {renderModeAndPresets(true)}
                  {mode === 'tricolor' && <TricolorDiagramCard blocks={tricolorBlocks} outputs={tricolorOutputs} activeZone={activeZone} onSelectZone={(z) => { handleSelectZone(z); setMobileTab('pattern'); }} onRotate={handleRotateBlocks} compact />}
                </div>
              )}
              {mobileTab === 'pattern' && (
                <div className="space-y-3.5">
                  {renderZoneSelector()}
                  {renderPatternChoices()}
                  {renderSizeControls()}
                </div>
              )}
              {mobileTab === 'color' && (
                <div className="space-y-3">
                  {renderZoneSelector()}
                  {renderColorSection(true)}
                </div>
              )}
              {mobileTab === 'order' && renderOrderSection('m', true)}
            </React.Fragment>
          )}
        </div>

        <div className="hidden lg:flex lg:w-[44%] flex-col gap-3">
          {isAdjustOpen && renderAdjustPanel()}
          {syncNotice && (
            <div className="border border-neutral-300 bg-white px-3.5 py-2 text-[11px] text-neutral-700 flex items-center justify-between gap-2">
              <span>{syncNotice}</span>
              <button type="button" onClick={() => setSyncNotice(null)} className="text-neutral-400 hover:text-neutral-950">×</button>
            </div>
          )}
          {renderModeAndPresets(false)}
          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            {mode === 'tricolor' && <section className="p-5">{renderZoneSelector()}</section>}
            <section className="p-5 space-y-4">
              {renderPatternChoices()}
              {renderSizeControls()}
            </section>
            <section className="p-5">{renderColorSection(false)}</section>
            <section className="p-5 bg-neutral-50/40">{renderOrderSection('d', false)}</section>
          </div>
          <div className="flex justify-end gap-3 text-[10.5px] text-neutral-500 px-1">
            <Link href="/" className="hover:text-neutral-950 underline underline-offset-2">帯 →</Link>
            <Link href="/kimono" className="hover:text-neutral-950 underline underline-offset-2">着物 →</Link>
            <Link href="/zori" className="hover:text-neutral-950 underline underline-offset-2">草履 →</Link>
            <Link href="/haneri" className="hover:text-neutral-950 underline underline-offset-2">半襟 →</Link>
          </div>
        </div>
      </main>

      <nav aria-label="帯揚げカスタム切替" className="lg:hidden shrink-0 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-[52px]">
          {mobileTabs.map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => { setMobileTab(tab.id); setMobileCompactPreview(false); }} className={'relative flex flex-col items-center justify-center py-2 text-[11.5px] transition-colors ' + (active ? 'text-neutral-950 font-semibold' : 'text-neutral-500')}>
                {active && <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[2px] bg-neutral-950" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <footer className="hidden lg:block border-t border-neutral-200 bg-white mt-auto">
        <div className="w-full max-w-[1480px] mx-auto px-10 py-3.5 flex justify-between font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
          <span>IRO-LAB / 色と柄の実験室</span><span>OBIAGE 27×180cm / 150dpi</span>
        </div>
      </footer>

      {isZoomModalOpen && (
        <div style={{ zIndex: 99999 }} className="fixed inset-0 bg-white/95 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setIsZoomModalOpen(false)}>
          <div className="relative w-full max-w-[680px] bg-white border border-neutral-200 p-4 sm:p-6 flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-full flex justify-between items-center mb-3 pb-2.5 border-b border-neutral-200">
              <span className="text-xs font-medium text-neutral-950">ZOOM / {trimmedTitle}</span>
              <button type="button" onClick={() => setIsZoomModalOpen(false)} className="font-mono text-[11px] text-neutral-500 hover:text-neutral-950">CLOSE ×</button>
            </div>
            <div className="w-full max-w-[560px] aspect-square bg-white relative overflow-hidden">
              <ObiagePreviewStage
                layers={renderLayers} groups={groups} maskImages={maskImages} tileMipCache={tileMipCache}
                shadingOpacity={shadingOpacity} backDesatPct={backDesatPct} perspEnabled={perspEnabled}
                isolateGroupId={null} showMeshOverlay={false} handleEditZoomOut={false} showFrameGuide={false}
                activeGroupId={activeGroupId} onSelectGroup={setActiveGroupId} onUpdateCorner={handleUpdateCorner}
                stageView={stageView} maxRenderSize={1100} onImageError={markImageFailed}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

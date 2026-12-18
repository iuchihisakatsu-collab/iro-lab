'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import LabHeader from '../components/LabHeader';
import {
  ZORI_BASE_IMAGES,
  ZORI_BASE_PRICE_YEN,
  ZORI_DAI_OPTIONS,
  ZORI_SIZE_OPTIONS,
  ZORI_TSUBO_PRESET_IDS,
  ZORI_URA_PRESET_IDS,
  getZoriDaiById,
  getZoriSizeById,
  resolveColorPresets,
} from '../lib/zoriData';
import type { ZoriDaiOption, ZoriSizeOption } from '../lib/zoriData';
import { TRADITIONAL_COLORS } from '../lib/constants';
import { getColorByHex, isLightColor } from '../lib/colors';
import { processMakeshopOrder } from '../lib/orders/makeshop';
import {
  isPatternSyncEnabled,
  loadRecentColors,
  loadSharedPattern,
  pushRecentColor,
  saveSharedPattern,
} from '../lib/sharedPattern';
import type { SharedPatternState, SharedPatternType } from '../lib/sharedPattern';
import {
  buildPatternTile,
  exportSinglePrintPng,
  exportSinglePrintSvg,
  getPrintDimensions,
} from '../lib/printExport';
import type { PatternTileInfo } from '../lib/printExport';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';

type ColorTarget = 'hanaoBg' | 'hanaoPat' | 'ura' | 'tsubo';
type ShadingMode = 'none' | 'weak' | 'strong';
type MobileTabId = 'preview' | 'dai' | 'pattern' | 'color' | 'order';
type ColorFamily = 'all' | 'red' | 'yellow' | 'green' | 'blue' | 'purple' | 'mono';
type HanaoCurveId = 'back_far' | 'back_near' | 'front_far' | 'front_near';
type HanaoPointKey = 'p0' | 'p1' | 'p2' | 'p3';
type AdjustSubTab = 'mesh' | 'stage';

interface AllowedPartColor {
  id: string;
  name: string;
  hex: string;
}

interface ZoriStageView {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

interface HanaoCurveSpec {
  id: HanaoCurveId;
  label: string;
  p0: [number, number];
  p1: [number, number];
  p2: [number, number];
  p3: [number, number];
  widthPct: number;
  scale: number;
  segments: number;
  shiftU?: number;
  shiftV?: number;
}

interface Point2D {
  x: number;
  y: number;
}

interface CurveSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  s: number;
}

interface HanaoPatternOutput extends PatternTileInfo {
  bgColor: string;
  patternLabel: string;
  specSummary: string;
}

interface ZoriColorPreset {
  id: string;
  label: string;
  suggestedTitle: string;
  hanaoPattern: SharedPatternState;
}

interface SpecTokenPayload {
  p: SharedPatternState;
  u: string;
  ts: string;
  d: string;
  sz: ZoriSizeOption['id'];
  t?: string;
  id?: string;
}

// ============================================================================
// メーカー仕様：鼻緒の裏地・ツボで選択可能なカラー設定
// ・白浮きを抑えた落ち着いたオフホワイトを初期値に設定しています。
// ・将来カラーが増えたら buildAllowedUraColors / buildAllowedTsuboColors に追加、
//   114色すべて解放する場合は null を返してください。
// ============================================================================
const INITIAL_OFF_WHITE_HEX = '#e2ded3';

function buildAllowedUraColors(offWhiteHex: string): AllowedPartColor[] | null {
  return [{ id: 'off_white', name: 'オフホワイト', hex: offWhiteHex }];
}

function buildAllowedTsuboColors(offWhiteHex: string): AllowedPartColor[] | null {
  return [{ id: 'off_white', name: 'オフホワイト', hex: offWhiteHex }];
}

// 再調整中は true にして画面上に「メッシュ・位置調整」ボタンを表示（確定後に false にすると ?debug=1 専用になります）
const ENABLE_ADJUST_UI_BUTTON = true;
const ADJUST_DRAFT_STORAGE_KEY = 'iro-lab:zori-adjust-draft:v2';
const LEGACY_DRAFT_STORAGE_KEY = 'iro-lab:zori-adjust-draft:v1';

// 画像全体の表示サイズ・位置（枠フィット初期値）
const INITIAL_STAGE_VIEW: ZoriStageView = {
  zoom: 1.22,
  offsetX: 0,
  offsetY: 0,
};

// 縦長10×50cm原稿の「縦縞」を鼻緒の長手方向と一致させる初期設定
const INITIAL_HANAO_ROTATE_90 = true;

// 鼻緒4本のベジェカーブ初期値
const INITIAL_HANAO_CURVES: HanaoCurveSpec[] = [
  {
    id: 'back_far',
    label: '奥の草履・奥側',
    p0: [14.5, 43.2],
    p1: [21.0, 35.0],
    p2: [29.0, 31.0],
    p3: [37.5, 32.0],
    widthPct: 4.5,
    scale: 0.68,
    segments: 24,
    shiftU: 0,
    shiftV: 0,
  },
  {
    id: 'back_near',
    label: '奥の草履・手前側',
    p0: [16.5, 46.8],
    p1: [26.0, 42.5],
    p2: [40.0, 38.8],
    p3: [52.5, 40.2],
    widthPct: 7.0,
    scale: 0.78,
    segments: 28,
    shiftU: 0,
    shiftV: 0,
  },
  {
    id: 'front_far',
    label: '手前の草履・奥側',
    p0: [35.2, 54.4],
    p1: [44.0, 47.2],
    p2: [56.0, 44.5],
    p3: [70.0, 46.8],
    widthPct: 4.8,
    scale: 0.9,
    segments: 28,
    shiftU: 0,
    shiftV: 0,
  },
  {
    id: 'front_near',
    label: '手前の草履・手前側',
    p0: [37.0, 58.2],
    p1: [48.5, 53.6],
    p2: [69.5, 54.2],
    p3: [85.8, 59.6],
    widthPct: 9.0,
    scale: 1.0,
    segments: 32,
    shiftU: 0,
    shiftV: 0,
  },
];

// 先端での重なり防止のため、太い手前側を先に描いて細い奥側を上に載せる
const CURVE_DRAW_ORDER: HanaoCurveId[] = [
  'back_near',
  'front_near',
  'back_far',
  'front_far',
];

const CURVE_SHORT_LABELS: Record<HanaoCurveId, string> = {
  back_far: '01 奥・奥',
  back_near: '02 奥・手前',
  front_far: '03 手前・奥',
  front_near: '04 手前・手前',
};

const CURVE_BADGE_NUMBERS: Record<HanaoCurveId, string> = {
  back_far: '1',
  back_near: '2',
  front_far: '3',
  front_near: '4',
};

const POINT_KEYS: Array<{ key: HanaoPointKey; label: string }> = [
  { key: 'p0', label: 'P0 始点（ツボ側）' },
  { key: 'p1', label: 'P1 制御点1' },
  { key: 'p2', label: 'P2 制御点2' },
  { key: 'p3', label: 'P3 終点（台側）' },
];

const HANDLE_EDIT_VIEW_SCALE = 0.88;

// オフホワイトの明るさプリセット（実物サンプル合わせ用）
const OFF_WHITE_TONE_CANDIDATES: Array<{ label: string; hex: string }> = [
  { label: '明るめ', hex: '#ece9df' },
  { label: '標準（推奨）', hex: '#e2ded3' },
  { label: '落ち着き', hex: '#d8d3c6' },
  { label: 'やや深め', hex: '#cecabd' },
];

// 左半分で極小（0.5mm＝1リピート1mm・遠目無地風）〜小千鳥（5mm）を細かく狙える非線形ステップ
const HOUNDSTOOTH_MM_STEPS: readonly number[] = [
  0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0,
  3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 7.0, 8.0, 9.0, 10, 12, 14, 16, 18, 20, 24, 28,
  32, 36, 42, 50, 60,
];
const HANAO_DEFAULT_HOUNDSTOOTH_MM = 2.5;

const QUICK_CLASSIC_HEXES: Array<{ name: string; hex: string }> = [
  { name: '生成', hex: '#f6f5ec' },
  { name: '白練', hex: '#f3f3f2' },
  { name: '漆黒', hex: '#17161a' },
  { name: '藍色', hex: '#163b5c' },
  { name: '紺', hex: '#223a70' },
  { name: '臙脂', hex: '#b94047' },
  { name: '青磁', hex: '#7ebea5' },
  { name: '山吹', hex: '#e6b422' },
  { name: '鴇', hex: '#f4b3c2' },
];

const SHADING_OPACITY: Record<ShadingMode, number> = {
  none: 0,
  weak: 0.36,
  strong: 0.68,
};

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
  plain: '無地',
  stripe: '縞',
  dot: '水玉',
  grid: '格子',
  gingham: 'ギンガム',
  checker: '市松',
  houndstooth: '千鳥格子',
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

const HANAO_LOGICAL_WIDTH_MM = 320;
const TILE_CANVAS_SIZE = 384;

const DEFAULT_HANAO_PATTERN: SharedPatternState = {
  patternType: 'plain',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#b94047', // 臙脂
  patternColor: '#f2eada', // 生成り
  primaryMm: 3,
  secondaryMm: 6,
};

const ZORI_COLOR_PRESETS: ZoriColorPreset[] = [
  {
    id: 'pattern-houndstooth-small',
    label: '小千鳥（生成り×漆黒）',
    suggestedTitle: '漆黒小千鳥鼻緒の草履',
    hanaoPattern: {
      patternType: 'houndstooth',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f2eada',
      patternColor: '#17161a',
      primaryMm: 2.5,
      secondaryMm: 6,
    },
  },
  {
    id: 'pattern-houndstooth-micro',
    label: '微塵千鳥（白練×藍）',
    suggestedTitle: '藍微塵千鳥鼻緒の草履',
    hanaoPattern: {
      patternType: 'houndstooth',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#163b5c',
      primaryMm: 1.0,
      secondaryMm: 6,
    },
  },
  {
    id: 'classic-enji',
    label: '臙脂 無地',
    suggestedTitle: '臙脂無地鼻緒の草履',
    hanaoPattern: {
      patternType: 'plain',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#b94047',
      patternColor: '#f2eada',
      primaryMm: 3,
      secondaryMm: 6,
    },
  },
  {
    id: 'modern-kon',
    label: '紺 無地',
    suggestedTitle: '紺無地鼻緒の草履',
    hanaoPattern: {
      patternType: 'plain',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#223a70',
      patternColor: '#f3f3f2',
      primaryMm: 3,
      secondaryMm: 6,
    },
  },
  {
    id: 'chic-sumi',
    label: '漆黒 無地',
    suggestedTitle: '漆黒無地鼻緒の草履',
    hanaoPattern: {
      patternType: 'plain',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#17161a',
      patternColor: '#e6b422',
      primaryMm: 3,
      secondaryMm: 6,
    },
  },
  {
    id: 'pattern-ichimatsu',
    label: '市松（生成り×紺）',
    suggestedTitle: '紺市松鼻緒の草履',
    hanaoPattern: {
      patternType: 'checker',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f2eada',
      patternColor: '#223a70',
      primaryMm: 4,
      secondaryMm: 6,
    },
  },
  {
    id: 'pattern-dot',
    label: '水玉（青磁×白練）',
    suggestedTitle: '青磁水玉鼻緒の草履',
    hanaoPattern: {
      patternType: 'dot',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#7ebea5',
      patternColor: '#f3f3f2',
      primaryMm: 3,
      secondaryMm: 7,
    },
  },
];

function isAllowedPartColor(hex: string, allowed: AllowedPartColor[] | null): boolean {
  if (!allowed || allowed.length === 0) return true;
  return allowed.some((c) => c.hex.toLowerCase() === hex.toLowerCase());
}

function enforceAllowedPartColor(
  hex: unknown,
  allowed: AllowedPartColor[] | null,
  fallbackHex: string
): string {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return allowed && allowed.length > 0 ? allowed[0].hex : fallbackHex;
  }
  if (!allowed || allowed.length === 0) return hex;
  const matched = allowed.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  return matched ? matched.hex : allowed[0].hex;
}

function findAllowedPartColor(
  hex: string,
  allowed: AllowedPartColor[] | null
): AllowedPartColor | undefined {
  if (!allowed) return undefined;
  return allowed.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
}

// 暖色オフホワイトの色味バランスを保ったまま明度（185〜246）から HEX を計算
function offWhiteLevelToHex(level: number): string {
  const lv = Math.max(185, Math.min(246, Math.round(level)));
  const r = lv;
  const g = Math.max(0, lv - 4);
  const b = Math.max(0, lv - 15);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return '#' + toHex(r) + toHex(g) + toHex(b);
}

function hexToRedChannel(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 226;
  const r = parseInt(clean.slice(0, 2), 16);
  return Number.isFinite(r) ? Math.max(185, Math.min(246, r)) : 226;
}

function fmtMm(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function fmtSignedPct(pct: number): string {
  const r = Math.round(pct * 10) / 10;
  return (r > 0 ? '+' : '') + r.toFixed(1) + '%';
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

function cloneCurves(curves: HanaoCurveSpec[]): HanaoCurveSpec[] {
  return curves.map((c) => ({
    id: c.id,
    label: c.label,
    p0: [c.p0[0], c.p0[1]],
    p1: [c.p1[0], c.p1[1]],
    p2: [c.p2[0], c.p2[1]],
    p3: [c.p3[0], c.p3[1]],
    widthPct: c.widthPct,
    scale: c.scale,
    segments: c.segments,
    shiftU: typeof c.shiftU === 'number' && Number.isFinite(c.shiftU) ? c.shiftU : 0,
    shiftV: typeof c.shiftV === 'number' && Number.isFinite(c.shiftV) ? c.shiftV : 0,
  }));
}

function getCurvePoint(curve: HanaoCurveSpec, key: HanaoPointKey): [number, number] {
  if (key === 'p0') return curve.p0;
  if (key === 'p1') return curve.p1;
  if (key === 'p2') return curve.p2;
  return curve.p3;
}

function clampCurveCoord(val: number): number {
  return Math.round(Math.max(-20, Math.min(120, val)) * 10) / 10;
}

function withCurvePoint(
  curve: HanaoCurveSpec,
  key: HanaoPointKey,
  nextPt: [number, number]
): HanaoCurveSpec {
  const updated: [number, number] = [clampCurveCoord(nextPt[0]), clampCurveCoord(nextPt[1])];
  if (key === 'p0') return { ...curve, p0: updated };
  if (key === 'p1') return { ...curve, p1: updated };
  if (key === 'p2') return { ...curve, p2: updated };
  return { ...curve, p3: updated };
}

function shiftCurveSpec(curve: HanaoCurveSpec, dx: number, dy: number): HanaoCurveSpec {
  return {
    ...curve,
    p0: [clampCurveCoord(curve.p0[0] + dx), clampCurveCoord(curve.p0[1] + dy)],
    p1: [clampCurveCoord(curve.p1[0] + dx), clampCurveCoord(curve.p1[1] + dy)],
    p2: [clampCurveCoord(curve.p2[0] + dx), clampCurveCoord(curve.p2[1] + dy)],
    p3: [clampCurveCoord(curve.p3[0] + dx), clampCurveCoord(curve.p3[1] + dy)],
  };
}

function formatCurveTuple(pt: [number, number]): string {
  return '[' + pt[0].toFixed(1) + ', ' + pt[1].toFixed(1) + ']';
}

function formatAllZoriAdjustAsCode(
  offWhiteHex: string,
  stageView: ZoriStageView,
  curves: HanaoCurveSpec[],
  rotate90: boolean
): string {
  const lines: string[] = [
    "const INITIAL_OFF_WHITE_HEX = '" + offWhiteHex.toLowerCase() + "';",
    '',
    'const INITIAL_STAGE_VIEW: ZoriStageView = {',
    '  zoom: ' + Number(stageView.zoom.toFixed(2)) + ',',
    '  offsetX: ' + Number(stageView.offsetX.toFixed(1)) + ',',
    '  offsetY: ' + Number(stageView.offsetY.toFixed(1)) + ',',
    '};',
    '',
    'const INITIAL_HANAO_ROTATE_90 = ' + String(rotate90) + ';',
    '',
    'const INITIAL_HANAO_CURVES: HanaoCurveSpec[] = [',
  ];
  for (let i = 0; i < curves.length; i += 1) {
    const c = curves[i];
    lines.push('  {');
    lines.push("    id: '" + c.id + "',");
    lines.push("    label: '" + c.label + "',");
    lines.push('    p0: ' + formatCurveTuple(c.p0) + ',');
    lines.push('    p1: ' + formatCurveTuple(c.p1) + ',');
    lines.push('    p2: ' + formatCurveTuple(c.p2) + ',');
    lines.push('    p3: ' + formatCurveTuple(c.p3) + ',');
    lines.push('    widthPct: ' + c.widthPct.toFixed(1) + ',');
    lines.push('    scale: ' + c.scale.toFixed(2) + ',');
    lines.push('    segments: ' + String(Math.round(c.segments)) + ',');
    lines.push('    shiftU: ' + String(Math.round((c.shiftU ?? 0) * 10) / 10) + ',');
    lines.push('    shiftV: ' + String(Math.round((c.shiftV ?? 0) * 10) / 10) + ',');
    lines.push('  },');
  }
  lines.push('];');
  return lines.join('\n');
}

function evalCubicBezier(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, t: number): Point2D {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function evalCubicBezierTangent(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, t: number): Point2D {
  const mt = 1 - t;
  const tx = 3 * mt * mt * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const ty = 3 * mt * mt * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  const len = Math.hypot(tx, ty);
  if (len > 1e-5) return { x: tx / len, y: ty / len };
  const fx = p3.x - p0.x;
  const fy = p3.y - p0.y;
  const flen = Math.hypot(fx, fy);
  if (flen > 1e-5) return { x: fx / flen, y: fy / flen };
  return { x: 1, y: 0 };
}

function sampleHanaoCurve(curve: HanaoCurveSpec, width: number, height: number): CurveSample[] {
  const p0: Point2D = { x: (curve.p0[0] / 100) * width, y: (curve.p0[1] / 100) * height };
  const p1: Point2D = { x: (curve.p1[0] / 100) * width, y: (curve.p1[1] / 100) * height };
  const p2: Point2D = { x: (curve.p2[0] / 100) * width, y: (curve.p2[1] / 100) * height };
  const p3: Point2D = { x: (curve.p3[0] / 100) * width, y: (curve.p3[1] / 100) * height };

  const segs = Math.max(4, Math.min(64, Math.round(curve.segments)));
  const samples: CurveSample[] = [];
  let arcLen = 0;

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const pt = evalCubicBezier(p0, p1, p2, p3, t);
    const tan = evalCubicBezierTangent(p0, p1, p2, p3, t);
    if (i > 0) {
      const prev = samples[i - 1];
      arcLen += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    }
    samples.push({ x: pt.x, y: pt.y, nx: -tan.y, ny: tan.x, s: arcLen });
  }
  return samples;
}

function expandTriangleVertex(pt: Point2D, cx: number, cy: number, expandPx: number): Point2D {
  const vx = pt.x - cx;
  const vy = pt.y - cy;
  const len = Math.hypot(vx, vy);
  if (len < 1e-4) return pt;
  return { x: pt.x + (vx / len) * expandPx, y: pt.y + (vy / len) * expandPx };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  pattern: CanvasPattern,
  d0: Point2D,
  d1: Point2D,
  d2: Point2D,
  s0: Point2D,
  s1: Point2D,
  s2: Point2D,
  expandPx: number,
  srcPad: number
) {
  const ds1x = s1.x - s0.x;
  const ds1y = s1.y - s0.y;
  const ds2x = s2.x - s0.x;
  const ds2y = s2.y - s0.y;
  const det = ds1x * ds2y - ds2x * ds1y;
  if (Math.abs(det) < 1e-5) return;

  const dd1x = d1.x - d0.x;
  const dd1y = d1.y - d0.y;
  const dd2x = d2.x - d0.x;
  const dd2y = d2.y - d0.y;
  if (Math.abs(dd1x * dd2y - dd2x * dd1y) < 0.05) return;

  const a = (dd1x * ds2y - dd2x * ds1y) / det;
  const b = (dd1y * ds2y - dd2y * ds1y) / det;
  const c = (dd2x * ds1x - dd1x * ds2x) / det;
  const d = (dd2y * ds1x - dd1y * ds2x) / det;
  const e = d0.x - a * s0.x - c * s0.y;
  const f = d0.y - b * s0.x - d * s0.y;

  const cx = (d0.x + d1.x + d2.x) / 3;
  const cy = (d0.y + d1.y + d2.y) / 3;
  const e0 = expandTriangleVertex(d0, cx, cy, expandPx);
  const e1 = expandTriangleVertex(d1, cx, cy, expandPx);
  const e2 = expandTriangleVertex(d2, cx, cy, expandPx);

  const minU = Math.min(s0.x, s1.x, s2.x);
  const maxU = Math.max(s0.x, s1.x, s2.x);
  const minV = Math.min(s0.y, s1.y, s2.y);
  const maxV = Math.max(s0.y, s1.y, s2.y);
  const pad = Math.max(srcPad, Math.abs(maxU - minU) * 0.25, Math.abs(maxV - minV) * 0.25);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(e0.x, e0.y);
  ctx.lineTo(e1.x, e1.y);
  ctx.lineTo(e2.x, e2.y);
  ctx.closePath();
  ctx.clip();

  ctx.transform(a, b, c, d, e, f);
  ctx.fillStyle = pattern;
  ctx.fillRect(minU - pad, minV - pad, maxU - minU + pad * 2, maxV - minV + pad * 2);
  ctx.restore();
}

function mapCurveSourcePoint(
  u: number,
  v: number,
  srcScale: number,
  rotate90: boolean,
  offsetAlongPx: number,
  offsetAcrossPx: number
): Point2D {
  if (rotate90) {
    return {
      x: v * srcScale - offsetAcrossPx,
      y: -u * srcScale + offsetAlongPx,
    };
  }
  return {
    x: u * srcScale - offsetAlongPx,
    y: v * srcScale - offsetAcrossPx,
  };
}

function pickMipCanvas(mips: HTMLCanvasElement[], targetTilePx: number): HTMLCanvasElement {
  const desired = Math.max(4, targetTilePx * 1.5);
  for (let i = mips.length - 1; i >= 0; i -= 1) {
    if (mips[i].width >= desired) return mips[i];
  }
  return mips[0];
}

function drawWarpedHanaoLayer(params: {
  targetCtx: CanvasRenderingContext2D;
  scratch: HTMLCanvasElement;
  width: number;
  height: number;
  hanaoMaskImg: HTMLImageElement;
  tileMips: HTMLCanvasElement[];
  bgColor: string;
  tileSizeMm: number;
  curves: HanaoCurveSpec[];
  rotate90: boolean;
  fillMissingBg: boolean;
  isolateCurveId: HanaoCurveId | null;
}) {
  const {
    targetCtx,
    scratch,
    width,
    height,
    hanaoMaskImg,
    tileMips,
    bgColor,
    tileSizeMm,
    curves,
    rotate90,
    fillMissingBg,
    isolateCurveId,
  } = params;

  if (tileMips.length === 0) return;
  if (scratch.width !== width) scratch.width = width;
  if (scratch.height !== height) scratch.height = height;
  const lCtx = scratch.getContext('2d');
  if (!lCtx) return;

  lCtx.setTransform(1, 0, 0, 1, 0, 0);
  lCtx.globalCompositeOperation = 'source-over';
  lCtx.globalAlpha = 1;
  lCtx.imageSmoothingEnabled = true;
  lCtx.clearRect(0, 0, width, height);

  if (fillMissingBg) {
    lCtx.fillStyle = bgColor;
    lCtx.fillRect(0, 0, width, height);
  }

  const minDim = Math.min(width, height);
  const baseTilePx = Math.max(1.4, width * (tileSizeMm / HANAO_LOGICAL_WIDTH_MM));
  const expandPx = Math.max(0.65, minDim * 0.00075);
  const vSegments = 2;

  for (let o = 0; o < CURVE_DRAW_ORDER.length; o += 1) {
    const targetId = CURVE_DRAW_ORDER[o];
    const curve = curves.find((item) => item.id === targetId);
    if (!curve) continue;

    lCtx.globalAlpha = isolateCurveId && isolateCurveId !== curve.id ? 0.18 : 1;

    const curveScale = Math.max(0.2, curve.scale);
    const curveTilePx = Math.max(1.1, baseTilePx * curveScale);
    const mipCanvas = pickMipCanvas(tileMips, curveTilePx);

    let pattern: CanvasPattern | null = null;
    try {
      pattern = lCtx.createPattern(mipCanvas, 'repeat');
    } catch {
      pattern = null;
    }
    if (!pattern) continue;

    const samples = sampleHanaoCurve(curve, width, height);
    const halfW = (curve.widthPct / 100) * minDim * 0.5;
    const srcScale = mipCanvas.width / curveTilePx;
    const srcPad = Math.max(4, srcScale * expandPx * 4);
    const offsetAlongPx = ((curve.shiftU ?? 0) / 100) * mipCanvas.width;
    const offsetAcrossPx = ((curve.shiftV ?? 0) / 100) * mipCanvas.width;

    for (let i = 0; i < samples.length - 1; i += 1) {
      const a = samples[i];
      const b = samples[i + 1];

      for (let j = 0; j < vSegments; j += 1) {
        const v0 = -halfW + (halfW * 2 * j) / vSegments;
        const v1 = -halfW + (halfW * 2 * (j + 1)) / vSegments;

        const d00: Point2D = { x: a.x + a.nx * v0, y: a.y + a.ny * v0 };
        const d01: Point2D = { x: a.x + a.nx * v1, y: a.y + a.ny * v1 };
        const d10: Point2D = { x: b.x + b.nx * v0, y: b.y + b.ny * v0 };
        const d11: Point2D = { x: b.x + b.nx * v1, y: b.y + b.ny * v1 };

        const s00 = mapCurveSourcePoint(a.s, v0, srcScale, rotate90, offsetAlongPx, offsetAcrossPx);
        const s01 = mapCurveSourcePoint(a.s, v1, srcScale, rotate90, offsetAlongPx, offsetAcrossPx);
        const s10 = mapCurveSourcePoint(b.s, v0, srcScale, rotate90, offsetAlongPx, offsetAcrossPx);
        const s11 = mapCurveSourcePoint(b.s, v1, srcScale, rotate90, offsetAlongPx, offsetAcrossPx);

        drawTexturedTriangle(lCtx, pattern, d00, d10, d11, s00, s10, s11, expandPx, srcPad);
        drawTexturedTriangle(lCtx, pattern, d00, d11, d01, s00, s11, s01, expandPx, srcPad);
      }
    }
  }

  lCtx.globalAlpha = 1;
  lCtx.globalCompositeOperation = 'destination-in';
  lCtx.drawImage(hanaoMaskImg, 0, 0, width, height);
  targetCtx.drawImage(scratch, 0, 0);
}

function buildCurveRibbonPath(curve: HanaoCurveSpec): string {
  const samples = sampleHanaoCurve(curve, 100, 100);
  if (samples.length === 0) return '';
  const halfW = curve.widthPct * 0.5;
  const parts: string[] = [];

  for (let i = 0; i < samples.length; i += 1) {
    const p = samples[i];
    parts.push((i === 0 ? 'M ' : 'L ') + (p.x + p.nx * halfW).toFixed(2) + ' ' + (p.y + p.ny * halfW).toFixed(2));
  }
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const p = samples[i];
    parts.push('L ' + (p.x - p.nx * halfW).toFixed(2) + ' ' + (p.y - p.ny * halfW).toFixed(2));
  }
  parts.push('Z');
  return parts.join(' ');
}

function buildCurveCenterPath(curve: HanaoCurveSpec): string {
  return (
    'M ' + curve.p0[0].toFixed(2) + ' ' + curve.p0[1].toFixed(2) +
    ' C ' + curve.p1[0].toFixed(2) + ' ' + curve.p1[1].toFixed(2) +
    ' ' + curve.p2[0].toFixed(2) + ' ' + curve.p2[1].toFixed(2) +
    ' ' + curve.p3[0].toFixed(2) + ' ' + curve.p3[1].toFixed(2)
  );
}

const createSerialId = (): string => 'IRO-ZRI-' + String(Math.floor(1000 + Math.random() * 9000));
const randomInt = (min: number, max: number): number => Math.floor(min + Math.random() * (max - min + 1));

function getColorFamily(hex: string): Exclude<ColorFamily, 'all'> {
  const h = hex.replace('#', '');
  if (h.length !== 6) return 'mono';
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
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

function getMasterColorName(hex: string): string | undefined {
  const found = TRADITIONAL_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  return found ? found.name.split(' ')[0] : undefined;
}

function formatColorSpec(hex: string): string {
  const meta = getColorByHex(hex);
  if (meta) return meta.name + ' (#' + String(meta.code) + ') ' + hex.toUpperCase();
  const masterName = getMasterColorName(hex);
  if (masterName) return masterName + ' ' + hex.toUpperCase();
  return hex.toUpperCase();
}

function formatColorShort(hex: string): string {
  return getColorByHex(hex)?.name ?? getMasterColorName(hex) ?? hex.toUpperCase();
}

function formatPartColorShort(hex: string, allowed: AllowedPartColor[] | null): string {
  const matched = findAllowedPartColor(hex, allowed);
  if (matched) return matched.name;
  return formatColorShort(hex);
}

function formatPartColorSpec(hex: string, allowed: AllowedPartColor[] | null): string {
  const matched = findAllowedPartColor(hex, allowed);
  if (matched) return matched.name + ' (' + matched.hex.toUpperCase() + ')';
  return formatColorSpec(hex);
}

function formatYen(amount: number): string {
  return '¥' + amount.toLocaleString('ja-JP');
}

function pickRandomDistinctHexes(count: number): string[] {
  const copy = TRADITIONAL_COLORS.map((c) => c.hex);
  if (copy.length === 0) return ['#b94047', '#f2eada', '#17161a'];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return Array.from({ length: count }, (_, k) => copy[k % copy.length]);
}

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

function sanitizeSharedState(raw: unknown, fallback: SharedPatternState): SharedPatternState {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const o = raw as Record<string, unknown>;
  const types: SharedPatternType[] = ['plain', 'stripe', 'dot', 'grid', 'gingham', 'checker', 'houndstooth'];
  const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
  const layouts: DotLayout[] = ['staggered', 'grid'];
  const num = (v: unknown, lo: number, hi: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb;

  return {
    patternType:
      typeof o.patternType === 'string' && types.includes(o.patternType as SharedPatternType)
        ? (o.patternType as SharedPatternType)
        : fallback.patternType,
    stripeDir:
      typeof o.stripeDir === 'string' && dirs.includes(o.stripeDir as StripeDirection)
        ? (o.stripeDir as StripeDirection)
        : fallback.stripeDir,
    dotLayout:
      typeof o.dotLayout === 'string' && layouts.includes(o.dotLayout as DotLayout)
        ? (o.dotLayout as DotLayout)
        : fallback.dotLayout,
    bgColor: isHexColor(o.bgColor) ? o.bgColor : fallback.bgColor,
    patternColor: isHexColor(o.patternColor) ? o.patternColor : fallback.patternColor,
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

function decodeSpecToken(
  token: string,
  allowedUra: AllowedPartColor[] | null,
  allowedTsubo: AllowedPartColor[] | null,
  fallbackOffWhite: string
): SpecTokenPayload | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const o = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (!o || typeof o !== 'object') return null;
    const daiId = typeof o.d === 'string' && getZoriDaiById(o.d) ? o.d : ZORI_DAI_OPTIONS[0].id;
    const sizeId = typeof o.sz === 'string' && getZoriSizeById(o.sz) ? (o.sz as ZoriSizeOption['id']) : 'M';
    return {
      p: sanitizeSharedState(o.p, DEFAULT_HANAO_PATTERN),
      u: enforceAllowedPartColor(o.u, allowedUra, fallbackOffWhite),
      ts: enforceAllowedPartColor(o.ts, allowedTsubo, fallbackOffWhite),
      d: daiId,
      sz: sizeId,
      t: typeof o.t === 'string' ? o.t : undefined,
      id: typeof o.id === 'string' ? o.id : undefined,
    };
  } catch {
    return null;
  }
}

function buildHanaoPatternOutput(state: SharedPatternState): HanaoPatternOutput {
  const tile = buildPatternTile(state);
  const patternLabel = PATTERN_LABELS[state.patternType];
  let sizeDetail = '';

  if (state.patternType === 'stripe') {
    const dirLabel =
      state.stripeDir === 'vertical' ? '縦縞' : state.stripeDir === 'horizontal' ? '横縞' : '斜め縞';
    sizeDetail = dirLabel + ' / 線幅 ' + fmtMm(state.primaryMm) + 'mm・間隔 ' + fmtMm(state.secondaryMm) + 'mm';
  } else if (state.patternType === 'dot') {
    sizeDetail =
      (state.dotLayout === 'staggered' ? '千鳥' : '正方格子') +
      ' / 直径 ' + fmtMm(state.primaryMm * 2) + 'mm・間隔 ' + fmtMm(state.secondaryMm) + 'mm';
  } else if (state.patternType === 'checker' || state.patternType === 'houndstooth') {
    sizeDetail = '1柄サイズ ' + fmtMm(state.primaryMm) + 'mm角';
  } else if (state.patternType !== 'plain') {
    sizeDetail = '線幅 ' + fmtMm(state.primaryMm) + 'mm・間隔 ' + fmtMm(state.secondaryMm) + 'mm';
  }

  const specSummary =
    state.patternType === 'plain'
      ? '柄種: 無地（単色） / 色: ' + formatColorSpec(state.bgColor)
      : '柄種: ' + patternLabel + '（' + sizeDetail + ' / 1リピート ' + fmtMm(tile.tileSizeMm) + 'mm角）\n地色: ' +
        formatColorSpec(state.bgColor) + '\n柄色: ' + formatColorSpec(state.patternColor);

  return { ...tile, bgColor: state.bgColor, patternLabel, specSummary };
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

async function createPatternTileMips(
  patternOutput: HanaoPatternOutput,
  baseSize: number
): Promise<HTMLCanvasElement[]> {
  const tileImg = await loadImage(patternOutput.svgDataUrl);
  const base = document.createElement('canvas');
  base.width = baseSize;
  base.height = baseSize;
  const bCtx = base.getContext('2d');
  if (bCtx) {
    bCtx.fillStyle = patternOutput.bgColor;
    bCtx.fillRect(0, 0, baseSize, baseSize);
    bCtx.drawImage(tileImg, 0, 0, baseSize, baseSize);
  }

  const mips: HTMLCanvasElement[] = [base];
  let prev = base;
  while (prev.width >= 12) {
    const nextSize = Math.floor(prev.width / 2);
    const next = document.createElement('canvas');
    next.width = nextSize;
    next.height = nextSize;
    const nCtx = next.getContext('2d');
    if (nCtx) {
      nCtx.imageSmoothingEnabled = true;
      nCtx.imageSmoothingQuality = 'high';
      nCtx.drawImage(prev, 0, 0, nextSize, nextSize);
    }
    mips.push(next);
    prev = next;
  }
  return mips;
}

async function renderZoriCompositePngDataUrl(params: {
  daiSrc: string;
  hanaoPattern: SharedPatternState;
  hanaoPatternOutput: HanaoPatternOutput;
  hanaoCurves: HanaoCurveSpec[];
  warpEnabled: boolean;
  hanaoRotate90: boolean;
  uraColor: string;
  tsuboColor: string;
  shadingOpacity: number;
  maxSize: number;
  zoomCrop: boolean;
  stageView: ZoriStageView;
}): Promise<string> {
  const {
    daiSrc,
    hanaoPattern,
    hanaoPatternOutput,
    hanaoCurves,
    warpEnabled,
    hanaoRotate90,
    uraColor,
    tsuboColor,
    shadingOpacity,
    maxSize,
    zoomCrop,
    stageView,
  } = params;

  const [daiImg, uraImg, hanaoImg, tsuboImg] = await Promise.all([
    loadImage(daiSrc),
    loadImage(ZORI_BASE_IMAGES.ura),
    loadImage(ZORI_BASE_IMAGES.hanao),
    loadImage(ZORI_BASE_IMAGES.tsubo),
  ]);

  const natW = daiImg.naturalWidth || 1000;
  const natH = daiImg.naturalHeight || 1000;
  const maxDim = Math.max(natW, natH);
  const k = maxDim > maxSize ? maxSize / maxDim : 1;
  const imgW = Math.max(1, Math.round(natW * k));
  const imgH = Math.max(1, Math.round(natH * k));

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = imgW;
  rawCanvas.height = imgH;
  const scratch = document.createElement('canvas');
  scratch.width = imgW;
  scratch.height = imgH;
  let tileMips: HTMLCanvasElement[] = [];

  try {
    const ctx = rawCanvas.getContext('2d');
    const lCtx = scratch.getContext('2d');
    if (!ctx || !lCtx) throw new Error('合成用キャンバスの初期化に失敗しました。');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, imgW, imgH);
    ctx.drawImage(daiImg, 0, 0, imgW, imgH);

    const drawMaskedSolid = (maskImg: HTMLImageElement, color: string) => {
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.globalCompositeOperation = 'source-over';
      lCtx.globalAlpha = 1;
      lCtx.clearRect(0, 0, imgW, imgH);
      lCtx.fillStyle = color;
      lCtx.fillRect(0, 0, imgW, imgH);
      if (shadingOpacity > 0) {
        lCtx.save();
        lCtx.globalCompositeOperation = 'multiply';
        lCtx.globalAlpha = shadingOpacity;
        lCtx.drawImage(maskImg, 0, 0, imgW, imgH);
        lCtx.restore();
      }
      lCtx.globalCompositeOperation = 'destination-in';
      lCtx.drawImage(maskImg, 0, 0, imgW, imgH);
      ctx.drawImage(scratch, 0, 0);
    };

    drawMaskedSolid(uraImg, uraColor);

    if (hanaoPattern.patternType === 'plain') {
      drawMaskedSolid(hanaoImg, hanaoPattern.bgColor);
    } else {
      tileMips = await createPatternTileMips(hanaoPatternOutput, TILE_CANVAS_SIZE);
      const hanaoCanvas = document.createElement('canvas');
      hanaoCanvas.width = imgW;
      hanaoCanvas.height = imgH;
      const hCtx = hanaoCanvas.getContext('2d');
      try {
        if (hCtx) {
          if (warpEnabled) {
            drawWarpedHanaoLayer({
              targetCtx: hCtx,
              scratch,
              width: imgW,
              height: imgH,
              hanaoMaskImg: hanaoImg,
              tileMips,
              bgColor: hanaoPatternOutput.bgColor,
              tileSizeMm: hanaoPatternOutput.tileSizeMm,
              curves: hanaoCurves,
              rotate90: hanaoRotate90,
              fillMissingBg: true,
              isolateCurveId: null,
            });
          } else {
            const flatTilePx = Math.max(
              2,
              Math.round(imgW * (hanaoPatternOutput.tileSizeMm / HANAO_LOGICAL_WIDTH_MM))
            );
            const srcMip = pickMipCanvas(tileMips, flatTilePx);
            const flat = document.createElement('canvas');
            flat.width = flatTilePx;
            flat.height = flatTilePx;
            const fCtx = flat.getContext('2d');
            if (fCtx) {
              fCtx.imageSmoothingEnabled = true;
              fCtx.drawImage(srcMip, 0, 0, flatTilePx, flatTilePx);
              const pat = hCtx.createPattern(flat, 'repeat');
              hCtx.fillStyle = pat || hanaoPatternOutput.bgColor;
            } else {
              hCtx.fillStyle = hanaoPatternOutput.bgColor;
            }
            flat.width = 0;
            flat.height = 0;
            hCtx.fillRect(0, 0, imgW, imgH);
          }

          if (shadingOpacity > 0) {
            hCtx.save();
            hCtx.globalCompositeOperation = 'multiply';
            hCtx.globalAlpha = shadingOpacity;
            hCtx.drawImage(hanaoImg, 0, 0, imgW, imgH);
            hCtx.restore();
          }

          hCtx.globalCompositeOperation = 'destination-in';
          hCtx.drawImage(hanaoImg, 0, 0, imgW, imgH);
          ctx.drawImage(hanaoCanvas, 0, 0);
        }
      } finally {
        hanaoCanvas.width = 0;
        hanaoCanvas.height = 0;
      }
    }

    drawMaskedSolid(tsuboImg, tsuboColor);

    const side = Math.max(imgW, imgH);
    const out = document.createElement('canvas');
    out.width = side;
    out.height = side;
    const oCtx = out.getContext('2d');
    if (!oCtx) return rawCanvas.toDataURL('image/png');
    oCtx.fillStyle = '#ffffff';
    oCtx.fillRect(0, 0, side, side);
    const containScale = Math.min(side / imgW, side / imgH);
    const baseW = imgW * containScale;
    const baseH = imgH * containScale;
    const z = zoomCrop ? stageView.zoom : 1;
    const oxPct = zoomCrop ? stageView.offsetX : 0;
    const oyPct = zoomCrop ? stageView.offsetY : 0;
    const zw = baseW * z;
    const zh = baseH * z;
    const ox = (side - zw) / 2 + (side * oxPct) / 100;
    const oy = (side - zh) / 2 + (side * oyPct) / 100;
    oCtx.drawImage(rawCanvas, ox, oy, zw, zh);
    const url = out.toDataURL('image/png');
    out.width = 0;
    out.height = 0;
    return url;
  } finally {
    tileMips.forEach((c) => {
      c.width = 0;
      c.height = 0;
    });
    scratch.width = 0;
    scratch.height = 0;
    rawCanvas.width = 0;
    rawCanvas.height = 0;
  }
}

function PatternGlyph({ type }: { type: SharedPatternType }) {
  if (type === 'plain') {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" />
      </svg>
    );
  }
  if (type === 'stripe') {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
        <rect x="2" y="2" width="2" height="12" />
        <rect x="7" y="2" width="2" height="12" />
        <rect x="12" y="2" width="2" height="12" />
      </svg>
    );
  }
  if (type === 'dot') {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
        <circle cx="4" cy="4" r="1.5" />
        <circle cx="12" cy="4" r="1.5" />
        <circle cx="8" cy="8" r="1.5" />
        <circle cx="4" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
      </svg>
    );
  }
  if (type === 'grid') {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" />
        <line x1="6" y1="2" x2="6" y2="14" />
        <line x1="10" y1="2" x2="10" y2="14" />
        <line x1="2" y1="6" x2="14" y2="6" />
        <line x1="2" y1="10" x2="14" y2="10" />
      </svg>
    );
  }
  if (type === 'gingham') {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="0.8" />
        <rect x="2" y="2" width="4" height="12" fillOpacity="0.35" />
        <rect x="10" y="2" width="4" height="12" fillOpacity="0.35" />
        <rect x="2" y="2" width="12" height="4" fillOpacity="0.35" />
        <rect x="2" y="10" width="12" height="4" fillOpacity="0.35" />
      </svg>
    );
  }
  if (type === 'houndstooth') {
    return (
      <svg viewBox="0 0 100 100" width="12" height="12" fill="currentColor" aria-hidden="true">
        <path d="M0 0H75L50 25V50L0 100V75L25 50H0ZM100 0V25L75 50H50ZM50 75V100H25Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
      <rect x="2" y="2" width="4" height="4" />
      <rect x="10" y="2" width="4" height="4" />
      <rect x="6" y="6" width="4" height="4" />
      <rect x="2" y="10" width="4" height="4" />
      <rect x="10" y="10" width="4" height="4" />
    </svg>
  );
}

function MaskedZoriLayer({
  src,
  fillStyle,
  shadingOpacity,
  onError,
}: {
  src: string;
  fillStyle: CSSProperties;
  shadingOpacity: number;
  onError: (src: string) => void;
}) {
  const maskUrl = 'url("' + src + '")';
  const maskStyle: CSSProperties = {
    WebkitMaskImage: maskUrl,
    maskImage: maskUrl,
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
  };

  return (
    <div className="pointer-events-none absolute inset-0 h-full w-full">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" style={{ ...fillStyle, ...maskStyle }} />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        onError={() => onError(src)}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
        style={{ mixBlendMode: 'multiply', opacity: shadingOpacity }}
      />
    </div>
  );
}

function HanaoWarpedCanvas({
  hanaoMaskImg,
  tileMips,
  bgColor,
  tileSizeMm,
  curves,
  rotate90,
  fillMissingBg,
  isolateCurveId,
  maxRenderSize,
}: {
  hanaoMaskImg: HTMLImageElement;
  tileMips: HTMLCanvasElement[];
  bgColor: string;
  tileSizeMm: number;
  curves: HanaoCurveSpec[];
  rotate90: boolean;
  fillMissingBg: boolean;
  isolateCurveId: HanaoCurveId | null;
  maxRenderSize: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scratchRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || tileMips.length === 0) return;
    if (!scratchRef.current) scratchRef.current = document.createElement('canvas');

    const natW = hanaoMaskImg.naturalWidth || 1000;
    const natH = hanaoMaskImg.naturalHeight || 1000;
    const targetW = Math.min(natW, maxRenderSize);
    const targetH = Math.max(1, Math.round(targetW * (natH / natW)));

    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frameId = window.requestAnimationFrame(() => {
      ctx.clearRect(0, 0, targetW, targetH);
      drawWarpedHanaoLayer({
        targetCtx: ctx,
        scratch: scratchRef.current as HTMLCanvasElement,
        width: targetW,
        height: targetH,
        hanaoMaskImg,
        tileMips,
        bgColor,
        tileSizeMm,
        curves,
        rotate90,
        fillMissingBg,
        isolateCurveId,
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [hanaoMaskImg, tileMips, bgColor, tileSizeMm, curves, rotate90, fillMissingBg, isolateCurveId, maxRenderSize]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />;
}

// 鼻緒メッシュ操作オーバーレイ（P0〜P3の個別ドラッグ ＋ リボン本体のドラッグ平行移動に対応）
function HanaoMeshOverlay({
  curves,
  activeCurveId,
  imageAspect,
  dragAllCurves,
  onSelectCurve,
  onUpdatePoint,
  onReplaceCurves,
}: {
  curves: HanaoCurveSpec[];
  activeCurveId: HanaoCurveId;
  imageAspect: number;
  dragAllCurves: boolean;
  onSelectCurve: (id: HanaoCurveId) => void;
  onUpdatePoint: (curveId: HanaoCurveId, key: HanaoPointKey, nextPt: [number, number]) => void;
  onReplaceCurves: (next: HanaoCurveSpec[]) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<
    | { kind: 'point'; curveId: HanaoCurveId; key: HanaoPointKey }
    | {
        kind: 'ribbon';
        curveId: HanaoCurveId;
        moveAll: boolean;
        startRaw: [number, number];
        baseCurves: HanaoCurveSpec[];
      }
    | null
  >(null);
  const [draggingKey, setDraggingKey] = useState<HanaoPointKey | 'ribbon' | null>(null);

  const clientToPercentRaw = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return [((clientX - rect.left) / rect.width) * 100, ((clientY - rect.top) / rect.height) * 100];
  };

  const handlePointPointerDown = (
    e: ReactPointerEvent<SVGCircleElement>,
    curveId: HanaoCurveId,
    key: HanaoPointKey
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectCurve(curveId);
    dragRef.current = { kind: 'point', curveId, key };
    setDraggingKey(key);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleRibbonPointerDown = (
    e: ReactPointerEvent<SVGElement>,
    curveId: HanaoCurveId
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectCurve(curveId);
    const raw = clientToPercentRaw(e.clientX, e.clientY);
    if (!raw) return;
    dragRef.current = {
      kind: 'ribbon',
      curveId,
      moveAll: dragAllCurves,
      startRaw: raw,
      baseCurves: cloneCurves(curves),
    };
    setDraggingKey('ribbon');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const raw = clientToPercentRaw(e.clientX, e.clientY);
    if (!raw) return;

    if (drag.kind === 'point') {
      onUpdatePoint(drag.curveId, drag.key, [clampCurveCoord(raw[0]), clampCurveCoord(raw[1])]);
      return;
    }

    const dx = raw[0] - drag.startRaw[0];
    const dy = raw[1] - drag.startRaw[1];
    const next = drag.baseCurves.map((c) =>
      drag.moveAll || c.id === drag.curveId ? shiftCurveSpec(c, dx, dy) : c
    );
    onReplaceCurves(next);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDraggingKey(null);
  };

  const activeCurve = curves.find((c) => c.id === activeCurveId) ?? curves[0];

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
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="h-full w-full touch-none select-none overflow-visible"
      >
        <rect x="0" y="0" width="100" height="100" fill="none" stroke="#a3a3a3" strokeWidth="0.28" strokeDasharray="1.2 1.0" />
        {curves.map((c) => {
          if (c.id === activeCurve.id) return null;
          const ribbon = buildCurveRibbonPath(c);
          const mid = evalCubicBezier(
            { x: c.p0[0], y: c.p0[1] },
            { x: c.p1[0], y: c.p1[1] },
            { x: c.p2[0], y: c.p2[1] },
            { x: c.p3[0], y: c.p3[1] },
            0.5
          );
          return (
            <g
              key={c.id}
              onPointerDown={(e) => handleRibbonPointerDown(e, c.id)}
              className="cursor-move"
            >
              <path d={ribbon} fill="rgba(115,115,115,0.10)" stroke="#737373" strokeWidth="0.3" strokeDasharray="0.9 0.7" />
              <circle cx={mid.x} cy={mid.y} r="2.2" fill="#ffffff" stroke="#525252" strokeWidth="0.34" />
              <text x={mid.x} y={mid.y + 0.7} textAnchor="middle" fontSize="1.95" fontFamily="monospace" fill="#262626">
                {CURVE_BADGE_NUMBERS[c.id]}
              </text>
            </g>
          );
        })}

        {/* アクティブカーブのリボン本体（ドラッグで平行移動） */}
        <path
          d={buildCurveRibbonPath(activeCurve)}
          fill={draggingKey === 'ribbon' ? 'rgba(10,10,10,0.18)' : 'rgba(10,10,10,0.09)'}
          stroke="#0a0a0a"
          strokeWidth="0.42"
          onPointerDown={(e) => handleRibbonPointerDown(e, activeCurve.id)}
          className="cursor-move"
        />
        <path
          d={buildCurveCenterPath(activeCurve)}
          fill="none"
          stroke="#0a0a0a"
          strokeWidth="0.32"
          strokeDasharray="1.0 0.7"
          className="pointer-events-none"
        />
        <line x1={activeCurve.p0[0]} y1={activeCurve.p0[1]} x2={activeCurve.p1[0]} y2={activeCurve.p1[1]} stroke="#525252" strokeWidth="0.24" className="pointer-events-none" />
        <line x1={activeCurve.p3[0]} y1={activeCurve.p3[1]} x2={activeCurve.p2[0]} y2={activeCurve.p2[1]} stroke="#525252" strokeWidth="0.24" className="pointer-events-none" />

        {/* P0〜P3 制御点ハンドル */}
        {POINT_KEYS.map((item) => {
          const pt = getCurvePoint(activeCurve, item.key);
          const isEnd = item.key === 'p0' || item.key === 'p3';
          const isDragging = draggingKey === item.key;
          return (
            <g key={item.key}>
              {isEnd ? (
                <rect
                  x={pt[0] - (isDragging ? 1.65 : 1.25)}
                  y={pt[1] - (isDragging ? 1.65 : 1.25)}
                  width={isDragging ? 3.3 : 2.5}
                  height={isDragging ? 3.3 : 2.5}
                  fill={isDragging ? '#0a0a0a' : '#ffffff'}
                  stroke="#0a0a0a"
                  strokeWidth="0.42"
                />
              ) : (
                <circle
                  cx={pt[0]}
                  cy={pt[1]}
                  r={isDragging ? 1.55 : 1.2}
                  fill={isDragging ? '#0a0a0a' : '#ffffff'}
                  stroke="#0a0a0a"
                  strokeWidth="0.4"
                />
              )}
              <text
                x={pt[0]}
                y={pt[1] - 2.3}
                textAnchor="middle"
                fontSize="2.15"
                fontFamily="monospace"
                fill="#0a0a0a"
                stroke="#ffffff"
                strokeWidth="0.55"
                paintOrder="stroke fill"
                className="pointer-events-none"
              >
                {item.key.toUpperCase()}
              </text>
              <circle
                cx={pt[0]}
                cy={pt[1]}
                r="4.8"
                fill="transparent"
                onPointerDown={(e) => handlePointPointerDown(e, activeCurve.id, item.key)}
                className="cursor-grab active:cursor-grabbing"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ZoriPreviewStage({
  daiSrc,
  hanaoPattern,
  hanaoPatternOutput,
  hanaoMaskImg,
  tileMips,
  hanaoCurves,
  warpEnabled,
  hanaoRotate90,
  uraColor,
  tsuboColor,
  shadingOpacity,
  isolateCurveId,
  showMeshOverlay,
  handleEditZoomOut,
  showFrameGuide,
  dragAllCurves,
  activeCurveId,
  onSelectCurve,
  onUpdatePoint,
  onReplaceCurves,
  stageView,
  onPanStageView,
  maxRenderSize,
  onImageError,
}: {
  daiSrc: string;
  hanaoPattern: SharedPatternState;
  hanaoPatternOutput: HanaoPatternOutput;
  hanaoMaskImg: HTMLImageElement | null;
  tileMips: HTMLCanvasElement[] | null;
  hanaoCurves: HanaoCurveSpec[];
  warpEnabled: boolean;
  hanaoRotate90: boolean;
  uraColor: string;
  tsuboColor: string;
  shadingOpacity: number;
  isolateCurveId: HanaoCurveId | null;
  showMeshOverlay: boolean;
  handleEditZoomOut: boolean;
  showFrameGuide: boolean;
  dragAllCurves: boolean;
  activeCurveId: HanaoCurveId;
  onSelectCurve: (id: HanaoCurveId) => void;
  onUpdatePoint: (curveId: HanaoCurveId, key: HanaoPointKey, nextPt: [number, number]) => void;
  onReplaceCurves: (next: HanaoCurveSpec[]) => void;
  stageView: ZoriStageView;
  onPanStageView?: (patch: Partial<ZoriStageView>) => void;
  maxRenderSize: number;
  onImageError: (src: string) => void;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const imageAspect = useMemo(() => {
    if (!hanaoMaskImg || !hanaoMaskImg.naturalWidth || !hanaoMaskImg.naturalHeight) return 1;
    return hanaoMaskImg.naturalWidth / hanaoMaskImg.naturalHeight;
  }, [hanaoMaskImg]);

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

  const hanaoFlatStyle: CSSProperties =
    hanaoPattern.patternType === 'plain'
      ? { backgroundColor: hanaoPattern.bgColor }
      : {
          backgroundColor: hanaoPatternOutput.bgColor,
          backgroundImage: 'url("' + hanaoPatternOutput.svgDataUrl + '")',
          backgroundRepeat: 'repeat',
          backgroundPosition: 'center center',
          backgroundSize: ((hanaoPatternOutput.tileSizeMm / HANAO_LOGICAL_WIDTH_MM) * 100).toFixed(4) + '% auto',
        };

  const canDrawWarped =
    hanaoPattern.patternType !== 'plain' &&
    warpEnabled &&
    Boolean(hanaoMaskImg) &&
    Boolean(tileMips && tileMips.length > 0);

  const hanaoMaskUrl = 'url("' + ZORI_BASE_IMAGES.hanao + '")';
  const hanaoMaskStyle: CSSProperties = {
    WebkitMaskImage: hanaoMaskUrl,
    maskImage: hanaoMaskUrl,
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
  };

  const handlePanDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!showFrameGuide || !onPanStageView) return;
    e.preventDefault();
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: stageView.offsetX,
      origY: stageView.offsetY,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePanMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    const el = outerRef.current;
    if (!pan || !el || !onPanStageView) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - pan.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - pan.startY) / rect.height) * 100;
    const nx = Math.round(Math.max(-35, Math.min(35, pan.origX + dxPct)) * 10) / 10;
    const ny = Math.round(Math.max(-35, Math.min(35, pan.origY + dyPct)) * 10) / 10;
    onPanStageView({ offsetX: nx, offsetY: ny });
  };

  const handlePanEnd = () => {
    panRef.current = null;
  };

  return (
    <div
      ref={outerRef}
      className={
        'relative aspect-square h-full max-h-full max-w-full mx-auto bg-white ' +
        (handleEditZoomOut ? 'overflow-visible bg-neutral-50/60' : 'overflow-hidden')
      }
    >
      <div className="absolute inset-0 bg-white" style={stageTransform}>
        {/* 1. 草履台 */}
        <img
          src={daiSrc}
          alt="草履の台プレビュー"
          onError={() => onImageError(daiSrc)}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
        />

        {/* 2. 鼻緒裏 */}
        <MaskedZoriLayer
          src={ZORI_BASE_IMAGES.ura}
          fillStyle={{ backgroundColor: uraColor }}
          shadingOpacity={shadingOpacity}
          onError={onImageError}
        />

        {/* 3. 鼻緒表（無地 または 曲面ワープ柄） */}
        {canDrawWarped && hanaoMaskImg && tileMips ? (
          <div className="pointer-events-none absolute inset-0 h-full w-full">
            {showMeshOverlay && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                style={{ ...hanaoMaskStyle, backgroundColor: '#737373' }}
              />
            )}
            <HanaoWarpedCanvas
              hanaoMaskImg={hanaoMaskImg}
              tileMips={tileMips}
              bgColor={hanaoPatternOutput.bgColor}
              tileSizeMm={hanaoPatternOutput.tileSizeMm}
              curves={hanaoCurves}
              rotate90={hanaoRotate90}
              fillMissingBg={!showMeshOverlay}
              isolateCurveId={isolateCurveId}
              maxRenderSize={maxRenderSize}
            />
            <img
              src={ZORI_BASE_IMAGES.hanao}
              alt=""
              aria-hidden="true"
              onError={() => onImageError(ZORI_BASE_IMAGES.hanao)}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              style={{ mixBlendMode: 'multiply', opacity: shadingOpacity }}
            />
          </div>
        ) : (
          <MaskedZoriLayer
            src={ZORI_BASE_IMAGES.hanao}
            fillStyle={hanaoFlatStyle}
            shadingOpacity={shadingOpacity}
            onError={onImageError}
          />
        )}

        {/* 4. ツボ（前坪） */}
        <MaskedZoriLayer
          src={ZORI_BASE_IMAGES.tsubo}
          fillStyle={{ backgroundColor: tsuboColor }}
          shadingOpacity={shadingOpacity}
          onError={onImageError}
        />

        {/* 鼻緒メッシュオーバーレイ（無地の下絵状態でも常に表示して位置合わせ可能） */}
        {showMeshOverlay && (
          <HanaoMeshOverlay
            curves={hanaoCurves}
            activeCurveId={activeCurveId}
            imageAspect={imageAspect}
            dragAllCurves={dragAllCurves}
            onSelectCurve={onSelectCurve}
            onUpdatePoint={onUpdatePoint}
            onReplaceCurves={onReplaceCurves}
          />
        )}
      </div>

      {/* 全体位置調整時のガイド枠＆直接ドラッグ移動レイヤー */}
      {showFrameGuide && (
        <div
          onPointerDown={handlePanDown}
          onPointerMove={handlePanMove}
          onPointerUp={handlePanEnd}
          onPointerCancel={handlePanEnd}
          className="absolute inset-0 z-40 cursor-move touch-none select-none"
          title="ドラッグして草履全体の位置を移動"
        >
          <div className="pointer-events-none absolute inset-0 border-2 border-neutral-950/50" />
          <div className="pointer-events-none absolute inset-[3%] border border-dashed border-neutral-500/45" />
          <div className="pointer-events-none absolute left-1/2 top-0 bottom-0 w-px bg-neutral-400/40" />
          <div className="pointer-events-none absolute top-1/2 left-0 right-0 h-px bg-neutral-400/40" />
          <span className="pointer-events-none absolute bottom-1.5 right-2 bg-white/85 px-1.5 py-0.5 font-mono text-[9px] text-neutral-600 border border-neutral-200">
            画像ドラッグで移動可
          </span>
        </div>
      )}
    </div>
  );
}

function ZoriFullAdjustPanel({
  adjustSubTab,
  onChangeSubTab,
  offWhiteHex,
  onChangeOffWhiteHex,
  stageView,
  onUpdateStageView,
  curves,
  activeCurveId,
  warpEnabled,
  rotate90,
  isolateActive,
  handleZoomOut,
  dragAllCurves,
  copyCurveFeedback,
  onSelectCurve,
  onToggleWarp,
  onToggleRotate90,
  onToggleIsolate,
  onToggleHandleZoomOut,
  onToggleDragAllCurves,
  onApplyTestPattern,
  onUpdatePoint,
  onNudgeCurves,
  onUpdateField,
  onCopyCode,
  onResetAll,
  onClose,
}: {
  adjustSubTab: AdjustSubTab;
  onChangeSubTab: (t: AdjustSubTab) => void;
  offWhiteHex: string;
  onChangeOffWhiteHex: (hex: string) => void;
  stageView: ZoriStageView;
  onUpdateStageView: (patch: Partial<ZoriStageView>) => void;
  curves: HanaoCurveSpec[];
  activeCurveId: HanaoCurveId;
  warpEnabled: boolean;
  rotate90: boolean;
  isolateActive: boolean;
  handleZoomOut: boolean;
  dragAllCurves: boolean;
  copyCurveFeedback: 'idle' | 'copied' | 'error';
  onSelectCurve: (id: HanaoCurveId) => void;
  onToggleWarp: (v: boolean) => void;
  onToggleRotate90: (v: boolean) => void;
  onToggleIsolate: () => void;
  onToggleHandleZoomOut: () => void;
  onToggleDragAllCurves: () => void;
  onApplyTestPattern: (kind: 'plain' | 'stripe' | 'checker' | 'houndstooth') => void;
  onUpdatePoint: (curveId: HanaoCurveId, key: HanaoPointKey, nextPt: [number, number]) => void;
  onNudgeCurves: (scope: 'active' | 'all', dx: number, dy: number) => void;
  onUpdateField: (
    curveId: HanaoCurveId,
    field: 'widthPct' | 'scale' | 'segments' | 'shiftU' | 'shiftV',
    value: number
  ) => void;
  onCopyCode: () => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  const c = curves.find((item) => item.id === activeCurveId) ?? curves[0];
  const offWhiteLevel = hexToRedChannel(offWhiteHex);

  return (
    <div className="bg-white border-2 border-neutral-950 p-3.5 text-left space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200">
        <div>
          <h4 className="text-[11.5px] font-semibold text-neutral-950">草履 メッシュ・位置調整モード</h4>
          <p className="text-[10px] text-neutral-500">
            鼻緒のリボン本体をドラッグすると丸ごと移動、P0〜P3で角を調整できます（自動保存）。
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 px-2 py-1 border border-neutral-300 text-[10px] hover:border-neutral-950"
        >
          閉じる ×
        </button>
      </div>

      {/* サブタブ：① 鼻緒メッシュ調整 ／ ② 全体位置・オフホワイト色味 */}
      <div className="grid grid-cols-2 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
        <button
          type="button"
          onClick={() => onChangeSubTab('mesh')}
          className={
            'py-2 text-[11px] ' +
            (adjustSubTab === 'mesh' ? 'bg-neutral-950 text-white font-semibold' : 'text-neutral-600 hover:text-neutral-950')
          }
        >
          ① 鼻緒メッシュ調整
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab('stage')}
          className={
            'py-2 text-[11px] ' +
            (adjustSubTab === 'stage' ? 'bg-neutral-950 text-white font-semibold' : 'text-neutral-600 hover:text-neutral-950')
          }
        >
          ② 全体位置・裏ツボ色
        </button>
      </div>

      {adjustSubTab === 'mesh' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={onToggleDragAllCurves}
                className={
                  'px-2 py-1 text-[10px] border ' +
                  (dragAllCurves ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300 text-neutral-800')
                }
              >
                {dragAllCurves ? '4本一括ドラッグON' : '1本ずつドラッグ'}
              </button>
              <button
                type="button"
                onClick={onToggleHandleZoomOut}
                className={
                  'px-2 py-1 text-[10px] border ' +
                  (handleZoomOut ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300 text-neutral-800')
                }
              >
                {handleZoomOut ? '引き表示中' : '本番ズーム'}
              </button>
              <button
                type="button"
                onClick={onToggleIsolate}
                className={
                  'px-2 py-1 text-[10px] border ' +
                  (isolateActive ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300')
                }
              >
                強調
              </button>
              <button
                type="button"
                onClick={() => onToggleWarp(!warpEnabled)}
                className={
                  'px-2 py-1 text-[10px] border ' +
                  (warpEnabled ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300')
                }
              >
                {warpEnabled ? 'ワープON' : '平面'}
              </button>
              <button
                type="button"
                onClick={() => onToggleRotate90(!rotate90)}
                className={
                  'px-2 py-1 text-[10px] border ' +
                  (rotate90 ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white border-neutral-300')
                }
              >
                {rotate90 ? '90°ON' : '90°OFF'}
              </button>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onApplyTestPattern('plain')}
                className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950"
              >
                下絵(無地)
              </button>
              <button
                type="button"
                onClick={() => onApplyTestPattern('stripe')}
                className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950"
              >
                細縞
              </button>
              <button
                type="button"
                onClick={() => onApplyTestPattern('checker')}
                className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950"
              >
                市松
              </button>
              <button
                type="button"
                onClick={() => onApplyTestPattern('houndstooth')}
                className="px-2 py-1 text-[10px] border border-neutral-300 bg-white hover:border-neutral-950"
              >
                千鳥
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
            {curves.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectCurve(item.id)}
                className={
                  'py-1.5 px-1 text-[10px] truncate ' +
                  (item.id === c.id ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600')
                }
              >
                {CURVE_SHORT_LABELS[item.id]}
              </button>
            ))}
          </div>

          {/* 平行移動ボタン（0.4%刻み微調整） */}
          <div className="grid grid-cols-2 gap-2 bg-neutral-50 border border-neutral-200 p-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] text-neutral-700 font-medium truncate">この1本移動</span>
              <div className="flex gap-0.5">
                <button type="button" onClick={() => onNudgeCurves('active', -0.4, 0)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">←</button>
                <button type="button" onClick={() => onNudgeCurves('active', 0.4, 0)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">→</button>
                <button type="button" onClick={() => onNudgeCurves('active', 0, -0.4)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">↑</button>
                <button type="button" onClick={() => onNudgeCurves('active', 0, 0.4)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">↓</button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] text-neutral-700 font-medium truncate">4本一括移動</span>
              <div className="flex gap-0.5">
                <button type="button" onClick={() => onNudgeCurves('all', -0.4, 0)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">←</button>
                <button type="button" onClick={() => onNudgeCurves('all', 0.4, 0)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">→</button>
                <button type="button" onClick={() => onNudgeCurves('all', 0, -0.4)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">↑</button>
                <button type="button" onClick={() => onNudgeCurves('all', 0, 0.4)} className="h-6 w-6 border border-neutral-300 bg-white text-[10px]">↓</button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {POINT_KEYS.map((pk) => {
              const pt = getCurvePoint(c, pk.key);
              return (
                <div key={pk.key} className="bg-neutral-50 border border-neutral-200 p-2 space-y-1.5">
                  <div className="flex justify-between text-[9.5px] font-mono">
                    <span>{pk.key.toUpperCase()}</span>
                    <span>{pt[0].toFixed(1)}, {pt[1].toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min="-15"
                    max="115"
                    step="0.2"
                    value={pt[0]}
                    onChange={(e) => onUpdatePoint(c.id, pk.key, [Number(e.target.value), pt[1]])}
                    className="lab-slider"
                  />
                  <input
                    type="range"
                    min="-15"
                    max="115"
                    step="0.2"
                    value={pt[1]}
                    onChange={(e) => onUpdatePoint(c.id, pk.key, [pt[0], Number(e.target.value)])}
                    className="lab-slider"
                  />
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1">
                <span>太さ WIDTH%</span>
                <span className="font-mono text-neutral-900">{c.widthPct.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="2"
                max="18"
                step="0.2"
                value={c.widthPct}
                onChange={(e) => onUpdateField(c.id, 'widthPct', Number(e.target.value))}
                className="lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1">
                <span>柄倍率 SCALE</span>
                <span className="font-mono text-neutral-900">{c.scale.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.4"
                max="1.6"
                step="0.02"
                value={c.scale}
                onChange={(e) => onUpdateField(c.id, 'scale', Number(e.target.value))}
                className="lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1">
                <span>分割数 SEG</span>
                <span className="font-mono text-neutral-900">{Math.round(c.segments)}</span>
              </div>
              <input
                type="range"
                min="8"
                max="48"
                step="2"
                value={c.segments}
                onChange={(e) => onUpdateField(c.id, 'segments', Number(e.target.value))}
                className="lab-slider"
              />
            </div>
          </div>

          {/* カーブを動かさずに柄の位相だけスライド */}
          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-neutral-200">
            <div>
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1">
                <span>柄の長手送り SHIFT U</span>
                <span className="font-mono text-neutral-900">{fmtSignedPct(c.shiftU ?? 0)}</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                step="1"
                value={c.shiftU ?? 0}
                onChange={(e) => onUpdateField(c.id, 'shiftU', Number(e.target.value))}
                className="lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1">
                <span>柄の幅送り SHIFT V</span>
                <span className="font-mono text-neutral-900">{fmtSignedPct(c.shiftV ?? 0)}</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                step="1"
                value={c.shiftV ?? 0}
                onChange={(e) => onUpdateField(c.id, 'shiftV', Number(e.target.value))}
                className="lab-slider"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* 裏地・ツボのオフホワイト明るさ微調整 */}
          <div className="space-y-2 bg-neutral-50 border border-neutral-200 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-900">裏地・ツボ「オフホワイト」明るさ調整</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-neutral-800">
                <span className="h-3.5 w-3.5 border border-black/25" style={{ backgroundColor: offWhiteHex }} />
                {offWhiteHex.toUpperCase()}
              </span>
            </div>
            <input
              type="range"
              min="195"
              max="244"
              step="1"
              value={offWhiteLevel}
              onChange={(e) => onChangeOffWhiteHex(offWhiteLevelToHex(Number(e.target.value)))}
              className="lab-slider"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {OFF_WHITE_TONE_CANDIDATES.map((item) => {
                const active = item.hex.toLowerCase() === offWhiteHex.toLowerCase();
                return (
                  <button
                    key={item.hex}
                    type="button"
                    onClick={() => onChangeOffWhiteHex(item.hex)}
                    className={
                      'flex items-center gap-1.5 px-2 py-1 text-[10px] border ' +
                      (active
                        ? 'border-neutral-950 bg-neutral-950 text-white'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950')
                    }
                  >
                    <span className="h-2.5 w-2.5 border border-black/20" style={{ backgroundColor: item.hex }} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 画像全体のサイズ・位置 */}
          <div className="space-y-2.5 bg-neutral-50 border border-neutral-200 p-3">
            <p className="text-[10.5px] text-neutral-600 leading-relaxed">
              プレビュー画像を直接ドラッグするか下のスライダーで、草履が切れない最大の大きさ・中心位置へ合わせてください。
            </p>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-neutral-800">ZOOM / 全体の拡大率</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateStageView({ zoom: Math.max(0.8, Math.round((stageView.zoom - 0.02) * 100) / 100) })}
                    className="h-6 w-6 border border-neutral-300 bg-white text-xs"
                  >
                    −
                  </button>
                  <span className="min-w-[52px] text-center font-mono text-[11.5px] font-semibold">
                    {Math.round(stageView.zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateStageView({ zoom: Math.min(1.8, Math.round((stageView.zoom + 0.02) * 100) / 100) })}
                    className="h-6 w-6 border border-neutral-300 bg-white text-xs"
                  >
                    ＋
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="0.80"
                max="1.80"
                step="0.01"
                value={stageView.zoom}
                onChange={(e) => onUpdateStageView({ zoom: Number(e.target.value) })}
                className="lab-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-neutral-800">OFFSET X / 左右位置</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateStageView({ offsetX: Math.max(-35, Math.round((stageView.offsetX - 0.5) * 10) / 10) })}
                    className="h-6 w-6 border border-neutral-300 bg-white text-xs"
                  >
                    ←
                  </button>
                  <span className="min-w-[52px] text-center font-mono text-[11.5px] font-semibold">
                    {fmtSignedPct(stageView.offsetX)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateStageView({ offsetX: Math.min(35, Math.round((stageView.offsetX + 0.5) * 10) / 10) })}
                    className="h-6 w-6 border border-neutral-300 bg-white text-xs"
                  >
                    →
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="-35"
                max="35"
                step="0.5"
                value={stageView.offsetX}
                onChange={(e) => onUpdateStageView({ offsetX: Number(e.target.value) })}
                className="lab-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-neutral-800">OFFSET Y / 上下位置</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateStageView({ offsetY: Math.max(-35, Math.round((stageView.offsetY - 0.5) * 10) / 10) })}
                    className="h-6 w-6 border border-neutral-300 bg-white text-xs"
                  >
                    ↑
                  </button>
                  <span className="min-w-[52px] text-center font-mono text-[11.5px] font-semibold">
                    {fmtSignedPct(stageView.offsetY)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateStageView({ offsetY: Math.min(35, Math.round((stageView.offsetY + 0.5) * 10) / 10) })}
                    className="h-6 w-6 border border-neutral-300 bg-white text-xs"
                  >
                    ↓
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="-35"
                max="35"
                step="0.5"
                value={stageView.offsetY}
                onChange={(e) => onUpdateStageView({ offsetY: Number(e.target.value) })}
                className="lab-slider"
              />
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-1 border-t border-neutral-200">
        <button
          type="button"
          onClick={onCopyCode}
          className="flex-1 py-2.5 bg-neutral-950 text-white text-[11px] font-medium hover:bg-neutral-800"
        >
          {copyCurveFeedback === 'copied'
            ? '調整コードをコピーしました！（チャットに貼ってください）'
            : copyCurveFeedback === 'error'
              ? 'コピー失敗'
              : '調整コードをコピー（メッシュ＋画像位置＋オフホワイト一括）'}
        </button>
        <button
          type="button"
          onClick={onResetAll}
          className="px-3 py-2 border border-neutral-300 bg-white text-[10.5px] hover:border-neutral-950"
        >
          初期値に戻す
        </button>
      </div>
    </div>
  );
}

function HoundstoothScaleSlider({
  value,
  onChange,
}: {
  value: number;
  onChange: (mm: number) => void;
}) {
  const idx = findClosestHoundstoothIndex(value);
  const maxIdx = HOUNDSTOOTH_MM_STEPS.length - 1;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-neutral-700">千鳥1柄の大きさ</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(HOUNDSTOOTH_MM_STEPS[Math.max(0, idx - 1)])}
            className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100"
            aria-label="千鳥を細かくする"
          >
            −
          </button>
          <span className="min-w-[50px] text-center font-mono text-[12px] font-medium tabular-nums">
            {fmtMm(value)}mm
          </span>
          <button
            type="button"
            onClick={() => onChange(HOUNDSTOOTH_MM_STEPS[Math.min(maxIdx, idx + 1)])}
            className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100"
            aria-label="千鳥を大きくする"
          >
            ＋
          </button>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={maxIdx}
        step={1}
        value={idx}
        onChange={(e) => onChange(HOUNDSTOOTH_MM_STEPS[Number(e.target.value)])}
        className="lab-slider"
      />
      <div className="flex justify-between text-[9.5px] text-neutral-400">
        <span>← 極小（遠目無地風）</span>
        <span>小千鳥</span>
        <span>大千鳥 →</span>
      </div>
    </div>
  );
}

function StepperSlider({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const shown = unit === '×2' ? value * 2 : value;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-neutral-700">{label}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(Math.round(Math.max(min, value - step) * 10) / 10)}
            className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100"
            aria-label={label + 'を減らす'}
          >
            −
          </button>
          <span className="min-w-[50px] text-center font-mono text-[12px] font-medium tabular-nums">
            {fmtMm(shown)}mm
          </span>
          <button
            type="button"
            onClick={() => onChange(Math.round(Math.min(max, value + step) * 10) / 10)}
            className="h-7 w-7 border border-neutral-300 bg-white text-sm leading-none hover:border-neutral-950 active:bg-neutral-100"
            aria-label={label + 'を増やす'}
          >
            ＋
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="lab-slider"
      />
    </div>
  );
}

function RestrictedPartColorPicker({
  partLabel,
  selectedHex,
  allowedColors,
  upcomingPresets,
  onSelect,
}: {
  partLabel: string;
  selectedHex: string;
  allowedColors: AllowedPartColor[];
  upcomingPresets: Array<{ name: string; hex: string }>;
  onSelect: (hex: string) => void;
}) {
  const allowedHexSet = useMemo(
    () => new Set(allowedColors.map((c) => c.hex.toLowerCase())),
    [allowedColors]
  );

  const disabledPresets = useMemo(
    () => upcomingPresets.filter((p) => !allowedHexSet.has(p.hex.toLowerCase())),
    [upcomingPresets, allowedHexSet]
  );

  const disabledSampleGrid = useMemo(
    () => TRADITIONAL_COLORS.filter((c) => !allowedHexSet.has(c.hex.toLowerCase())).slice(0, 15),
    [allowedHexSet]
  );

  const isSingleLock = allowedColors.length === 1;

  return (
    <div className="space-y-3">
      <div className="border border-neutral-200 bg-white px-3 py-2 text-[10.5px] text-neutral-700 leading-relaxed">
        {isSingleLock ? (
          <span>
            現在、{partLabel}はメーカー仕様により
            <strong className="font-semibold text-neutral-950">「{allowedColors[0].name}」のみ</strong>
            のお仕立てとなります（他カラーは順次追加予定）。
          </span>
        ) : (
          <span>現在、{partLabel}は下記の対応カラーからお選びいただけます（他カラーは順次追加予定）。</span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="font-mono text-[9px] text-neutral-500">選択可能カラー</div>
        <div className="flex flex-wrap gap-1.5">
          {allowedColors.map((col) => {
            const sel = col.hex.toLowerCase() === selectedHex.toLowerCase();
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onSelect(col.hex)}
                className={
                  'flex items-center gap-2 border px-3 py-2 text-[11px] transition-colors ' +
                  (sel
                    ? 'border-neutral-950 bg-neutral-950 text-white font-medium'
                    : 'border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950')
                }
              >
                <span className="h-3.5 w-3.5 shrink-0 border border-black/25" style={{ backgroundColor: col.hex }} />
                <span>{col.name}</span>
                {sel && <span className="font-mono text-[9.5px] text-neutral-300">✓ 選択中</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 border-t border-neutral-200 pt-2.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] text-neutral-400">その他のカラー（準備中・現在選択不可）</span>
          <span className="font-mono text-[8.5px] text-neutral-400">LOCKED</span>
        </div>

        {disabledPresets.length > 0 && (
          <div className="flex flex-wrap gap-1 opacity-40 grayscale-[35%] select-none">
            {disabledPresets.map((item) => (
              <button
                key={'dis-p-' + item.name + '-' + item.hex}
                type="button"
                disabled
                aria-disabled="true"
                title={item.name + '（現在選択できません）'}
                className="flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-2 py-1 text-[9.5px] text-neutral-500 cursor-not-allowed"
              >
                <span className="h-2.5 w-2.5 border border-black/15" style={{ backgroundColor: item.hex }} />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-5 gap-1.5 opacity-35 grayscale-[40%] select-none">
          {disabledSampleGrid.map((col) => (
            <button
              key={'dis-g-' + col.name}
              type="button"
              disabled
              aria-disabled="true"
              title={col.name.split(' ')[0] + '（現在選択できません）'}
              className="flex flex-col bg-neutral-100 border border-neutral-200 text-left overflow-hidden cursor-not-allowed"
            >
              <div className="h-5 w-full border-b border-neutral-200/70" style={{ backgroundColor: col.hex }} />
              <div className="px-1 py-0.5">
                <span className="text-[8px] leading-none text-neutral-500 truncate block">
                  {col.name.split(' ')[0]}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SpecimenColorGrid({
  selectedHex,
  onSelect,
  query,
  onQueryChange,
  family,
  onFamilyChange,
  recentColors,
  presetColors,
  presetLabel,
  compact = false,
}: {
  selectedHex: string;
  onSelect: (hex: string) => void;
  query: string;
  onQueryChange: (v: string) => void;
  family: ColorFamily;
  onFamilyChange: (f: ColorFamily) => void;
  recentColors: string[];
  presetColors?: Array<{ name: string; hex: string }>;
  presetLabel?: string;
  compact?: boolean;
}) {
  const t = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      TRADITIONAL_COLORS.filter((c) => {
        if (family !== 'all' && getColorFamily(c.hex) !== family) return false;
        if (!t) return true;
        return (
          c.name.toLowerCase().includes(t) ||
          c.text.toLowerCase().includes(t) ||
          c.hex.toLowerCase().includes(t)
        );
      }),
    [t, family]
  );

  const quickList = presetColors && presetColors.length > 0 ? presetColors : QUICK_CLASSIC_HEXES;
  const quickTag = presetColors && presetColors.length > 0 ? presetLabel || '定番' : '定番';

  return (
    <div className="space-y-2">
      <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-thin items-center">
        {recentColors.length > 0 && (
          <React.Fragment>
            <span className="shrink-0 font-mono text-[8.5px] text-neutral-400 pr-0.5">最近</span>
            {recentColors.slice(0, 5).map((hex) => {
              const sel = hex.toLowerCase() === selectedHex.toLowerCase();
              return (
                <button
                  key={'r-' + hex}
                  type="button"
                  onClick={() => onSelect(hex)}
                  title={formatColorShort(hex)}
                  className={'shrink-0 h-6 w-6 border ' + (sel ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-300')}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <span className="shrink-0 w-px h-4 bg-neutral-200 mx-0.5" aria-hidden="true" />
          </React.Fragment>
        )}
        <span className="shrink-0 font-mono text-[8.5px] text-neutral-400 pr-0.5">{quickTag}</span>
        {quickList.map((item) => {
          const sel = item.hex.toLowerCase() === selectedHex.toLowerCase();
          return (
            <button
              key={'q-' + item.name + '-' + item.hex}
              type="button"
              onClick={() => onSelect(item.hex)}
              className={
                'shrink-0 flex items-center gap-1 border px-1.5 py-0.5 text-[9.5px] ' +
                (sel ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-200 bg-white text-neutral-700')
              }
            >
              <span className="h-2.5 w-2.5 border border-black/15" style={{ backgroundColor: item.hex }} />
              <span>{item.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-thin">
        {COLOR_FAMILIES.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onFamilyChange(f.id)}
            className={
              'shrink-0 px-2 py-1 text-[10px] border transition-colors ' +
              (family === f.id
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-500')
            }
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="色名・よみ・HEX で検索"
          className="w-full border border-neutral-200 bg-white px-2.5 py-1.5 pr-7 text-[11px] focus:border-neutral-950 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="検索クリア"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-neutral-900"
          >
            ×
          </button>
        )}
      </div>

      <div className={compact ? 'pr-0.5' : 'max-h-[250px] overflow-y-auto pr-1 scrollbar-thin'}>
        {filtered.length > 0 ? (
          <div className="grid grid-cols-5 gap-1.5">
            {filtered.map((col) => {
              const sel = col.hex.toLowerCase() === selectedHex.toLowerCase();
              return (
                <button
                  key={col.name}
                  type="button"
                  title={col.name + ' ' + col.hex.toUpperCase()}
                  onClick={() => onSelect(col.hex)}
                  className={
                    'flex flex-col bg-white border text-left overflow-hidden ' +
                    (sel ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-500')
                  }
                >
                  <div className="h-7 w-full border-b border-neutral-200/70" style={{ backgroundColor: col.hex }} />
                  <div className="px-1 py-1 flex items-center justify-between gap-0.5">
                    <span className="text-[8.5px] leading-none text-neutral-700 truncate">{col.name.split(' ')[0]}</span>
                    {sel && <span className="h-1.5 w-1.5 rounded-full bg-neutral-950 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-5 text-center text-[11px] text-neutral-400">一致する色が見つかりませんでした。</p>
        )}
      </div>
    </div>
  );
}

export default function ZoriPage() {
  const [offWhiteHex, setOffWhiteHex] = useState<string>(INITIAL_OFF_WHITE_HEX);
  const allowedUraColors = useMemo(() => buildAllowedUraColors(offWhiteHex), [offWhiteHex]);
  const allowedTsuboColors = useMemo(() => buildAllowedTsuboColors(offWhiteHex), [offWhiteHex]);

  const [selectedDaiId, setSelectedDaiId] = useState<string>(ZORI_DAI_OPTIONS[0].id);
  const [selectedSizeId, setSelectedSizeId] = useState<ZoriSizeOption['id']>('M');
  const [hanaoPattern, setHanaoPattern] = useState<SharedPatternState>({ ...DEFAULT_HANAO_PATTERN });
  const [uraColor, setUraColor] = useState<string>(INITIAL_OFF_WHITE_HEX);
  const [tsuboColor, setTsuboColor] = useState<string>(INITIAL_OFF_WHITE_HEX);

  const [stageView, setStageView] = useState<ZoriStageView>({ ...INITIAL_STAGE_VIEW });
  const [curves, setCurves] = useState<HanaoCurveSpec[]>(() => cloneCurves(INITIAL_HANAO_CURVES));
  const [warpEnabled, setWarpEnabled] = useState<boolean>(true);
  const [hanaoRotate90, setHanaoRotate90] = useState<boolean>(INITIAL_HANAO_ROTATE_90);
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');

  const [mobileTab, setMobileTab] = useState<MobileTabId>('dai');
  const [mobilePreviewMode, setMobilePreviewMode] = useState<'auto' | 'large'>('auto');
  const [mobileCompactPreview, setMobileCompactPreview] = useState<boolean>(false);
  const [colorTarget, setColorTarget] = useState<ColorTarget>('hanaoBg');
  const [desktopPaletteOpen, setDesktopPaletteOpen] = useState<boolean>(false);
  const [colorQuery, setColorQuery] = useState<string>('');
  const [colorFamily, setColorFamily] = useState<ColorFamily>('all');
  const [recentColors, setRecentColors] = useState<string[]>([]);

  const [debugAllowed, setDebugAllowed] = useState<boolean>(ENABLE_ADJUST_UI_BUTTON);
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [adjustSubTab, setAdjustSubTab] = useState<AdjustSubTab>('mesh');
  const [handleZoomOut, setHandleZoomOut] = useState<boolean>(false);
  const [dragAllCurves, setDragAllCurves] = useState<boolean>(false);
  const [isolateActive, setIsolateActive] = useState<boolean>(false);
  const [activeCurveId, setActiveCurveId] = useState<HanaoCurveId>('front_near');
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);
  const [isPrintMode, setIsPrintMode] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [hanaoMaskImg, setHanaoMaskImg] = useState<HTMLImageElement | null>(null);
  const [tileMipCache, setTileMipCache] = useState<Record<string, HTMLCanvasElement[]>>({});
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);

  const [title, setTitle] = useState<string>('カスタム草履');
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyCurveFeedback, setCopyCurveFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [printMessage, setPrintMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{ message: string; redirectUrl?: string } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const curveCopyTimerRef = useRef<number | null>(null);
  const blurTimerRef = useRef<number | null>(null);

  const printDims = useMemo(() => getPrintDimensions('hanao'), []);
  const uraPresets = useMemo(() => resolveColorPresets(ZORI_URA_PRESET_IDS), []);
  const tsuboPresets = useMemo(() => resolveColorPresets(ZORI_TSUBO_PRESET_IDS), []);

  const selectedDai: ZoriDaiOption = getZoriDaiById(selectedDaiId) ?? ZORI_DAI_OPTIONS[0];
  const selectedSize: ZoriSizeOption = getZoriSizeById(selectedSizeId) ?? ZORI_SIZE_OPTIONS[1];
  const totalPriceYen = ZORI_BASE_PRICE_YEN !== null ? ZORI_BASE_PRICE_YEN + selectedSize.priceDiffYen : null;

  const markImageFailed = useCallback((src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);

  // オフホワイトの基準トーンを変えた時に、固定中の裏地・ツボ色も連動して更新
  const handleChangeOffWhiteHex = useCallback((nextHex: string) => {
    if (!isHexColor(nextHex)) return;
    setOffWhiteHex(nextHex);
    setUraColor(nextHex);
    setTsuboColor(nextHex);
  }, []);

  // 鼻緒マスク画像のプリロード
  useEffect(() => {
    let cancelled = false;
    loadImage(ZORI_BASE_IMAGES.hanao)
      .then((img) => {
        if (!cancelled) setHanaoMaskImg(img);
      })
      .catch(() => {
        if (!cancelled) markImageFailed(ZORI_BASE_IMAGES.hanao);
      });
    return () => {
      cancelled = true;
    };
  }, [markImageFailed]);

  // 初回マウント：調整ドラフト・URLパラメータ・共有柄・最近使った色の復元
  useEffect(() => {
    setSerialNumber(createSerialId());
    setRecentColors(loadRecentColors());
    if (typeof window !== 'undefined') {
      let currentOffWhite = INITIAL_OFF_WHITE_HEX;
      try {
        const rawV2 = window.localStorage.getItem(ADJUST_DRAFT_STORAGE_KEY);
        const rawV1 = rawV2 ? null : window.localStorage.getItem(LEGACY_DRAFT_STORAGE_KEY);
        const rawDraft = rawV2 || rawV1;
        if (rawDraft) {
          const parsed = JSON.parse(rawDraft) as {
            offWhiteHex?: string;
            stageView?: ZoriStageView;
            curves?: HanaoCurveSpec[];
            hanaoRotate90?: boolean;
          };
          if (rawV2 && isHexColor(parsed.offWhiteHex)) {
            currentOffWhite = parsed.offWhiteHex;
            setOffWhiteHex(currentOffWhite);
            setUraColor(currentOffWhite);
            setTsuboColor(currentOffWhite);
          }
          if (parsed.stageView && typeof parsed.stageView.zoom === 'number') {
            setStageView({
              zoom: Math.max(0.8, Math.min(1.8, parsed.stageView.zoom)),
              offsetX: Math.max(-35, Math.min(35, parsed.stageView.offsetX ?? 0)),
              offsetY: Math.max(-35, Math.min(35, parsed.stageView.offsetY ?? 0)),
            });
          }
          if (Array.isArray(parsed.curves) && parsed.curves.length === INITIAL_HANAO_CURVES.length) {
            setCurves(cloneCurves(parsed.curves));
          }
          if (typeof parsed.hanaoRotate90 === 'boolean') {
            setHanaoRotate90(parsed.hanaoRotate90);
          }
        }
      } catch {}
      setDraftHydrated(true);

      const params = new URLSearchParams(window.location.search);
      const dbg = params.get('debug') === '1' || params.get('adjust') === '1';
      if (dbg) {
        setDebugAllowed(true);
        setShowAdjustPanel(true);
        setAdjustSubTab('mesh');
      }

      const printFlag = params.get('print') === '1';
      const specParam = params.get('spec');
      if (specParam) {
        const decoded = decodeSpecToken(
          specParam,
          buildAllowedUraColors(currentOffWhite),
          buildAllowedTsuboColors(currentOffWhite),
          currentOffWhite
        );
        if (decoded) {
          setHanaoPattern(decoded.p);
          setUraColor(decoded.u);
          setTsuboColor(decoded.ts);
          setSelectedDaiId(decoded.d);
          setSelectedSizeId(decoded.sz);
          if (decoded.t) setTitle(decoded.t);
          if (decoded.id) setSerialNumber(decoded.id);
          setIsPrintMode(printFlag);
          return () => {
            if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
            if (curveCopyTimerRef.current !== null) window.clearTimeout(curveCopyTimerRef.current);
            if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
          };
        }
      }
      if (printFlag) setIsPrintMode(true);

      if (isPatternSyncEnabled()) {
        const shared = loadSharedPattern();
        if (shared && shared.sourceItem !== 'zori') {
          setHanaoPattern(sanitizeSharedState(shared, DEFAULT_HANAO_PATTERN));
          setSyncNotice('他アイテムの柄を鼻緒に引き継ぎました');
        }
      }
    }
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (curveCopyTimerRef.current !== null) window.clearTimeout(curveCopyTimerRef.current);
      if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
    };
  }, []);

  // 調整値の一時ドラフト保存（リロードしても消えないように保護）
  useEffect(() => {
    if (!draftHydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        ADJUST_DRAFT_STORAGE_KEY,
        JSON.stringify({ offWhiteHex, stageView, curves, hanaoRotate90 })
      );
    } catch {}
  }, [draftHydrated, offWhiteHex, stageView, curves, hanaoRotate90]);

  const hanaoPatternOutput = useMemo(() => buildHanaoPatternOutput(hanaoPattern), [hanaoPattern]);

  const tileKey = hanaoPatternOutput.svgDataUrl + '|' + hanaoPatternOutput.bgColor;
  useEffect(() => {
    if (hanaoPattern.patternType === 'plain') return;
    if (tileMipCache[tileKey]) return;
    let cancelled = false;
    createPatternTileMips(hanaoPatternOutput, TILE_CANVAS_SIZE)
      .then((mips) => {
        if (!cancelled) {
          setTileMipCache((prev) => {
            if (prev[tileKey]) return prev;
            const next = Object.keys(prev).length > 16 ? {} : { ...prev };
            next[tileKey] = mips;
            return next;
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hanaoPattern.patternType, hanaoPatternOutput, tileKey, tileMipCache]);

  const activeTileMips = hanaoPattern.patternType === 'plain' ? null : tileMipCache[tileKey] ?? null;

  const missingImages = useMemo(() => {
    const req = [selectedDai.image, ZORI_BASE_IMAGES.ura, ZORI_BASE_IMAGES.hanao, ZORI_BASE_IMAGES.tsubo];
    return req.filter((src) => Boolean(failedSrcs[src]));
  }, [selectedDai.image, failedSrcs]);

  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle = title.trim() || 'カスタム草履';
  const effectiveColorTarget: ColorTarget =
    colorTarget === 'hanaoPat' && hanaoPattern.patternType === 'plain' ? 'hanaoBg' : colorTarget;

  const isUraSingleLocked = Boolean(allowedUraColors && allowedUraColors.length === 1);
  const isTsuboSingleLocked = Boolean(allowedTsuboColors && allowedTsuboColors.length === 1);

  const isAdjustOpen = debugAllowed && showAdjustPanel;
  const isMeshOverlayActive = isAdjustOpen && adjustSubTab === 'mesh';
  const isHandleEditZoomOut = isMeshOverlayActive && handleZoomOut;
  const isFrameGuideActive = isAdjustOpen && adjustSubTab === 'stage';

  const mobilePreviewWrapClass = isAdjustOpen
    ? 'w-full aspect-square max-h-[46dvh]'
    : mobilePreviewMode === 'large'
      ? 'w-full aspect-square'
      : mobileTab === 'color'
        ? 'w-full h-[30dvh]'
        : mobileTab === 'pattern' || mobileTab === 'dai'
          ? 'w-full h-[35dvh]'
          : mobileTab === 'order'
            ? 'w-full h-[27dvh]'
            : 'w-full aspect-square max-h-[48dvh]';

  const buildSpecUrl = useCallback((): string => {
    const token = encodeSpecToken({
      p: hanaoPattern,
      u: uraColor,
      ts: tsuboColor,
      d: selectedDai.id,
      sz: selectedSize.id,
      t: trimmedTitle,
      id: serialNumber || 'IRO-ZRI',
    });
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return origin + '/zori?print=1&spec=' + token;
  }, [hanaoPattern, uraColor, tsuboColor, selectedDai.id, selectedSize.id, trimmedTitle, serialNumber]);

  const fullSpecSummary = useMemo(() => {
    const lines = [
      'アイテム: 草履（オーダー鼻緒）',
      '台: ' + selectedDai.name + '（コード ' + selectedDai.code + '）',
      'サイズ: ' + selectedSize.label + '（' + selectedSize.footRangeCm + ' / 台長 ' + selectedSize.daiLengthCm + '）',
    ];
    if (totalPriceYen !== null) lines.push('参考価格: ' + formatYen(totalPriceYen) + '（税込）');
    lines.push(
      '鼻緒原稿サイズ: ' +
        String(printDims.widthCm) + ' × ' + String(printDims.heightCm) +
        ' cm（縦長 / ' + String(printDims.dpi) + 'dpi: ' +
        String(printDims.widthPx) + ' × ' + String(printDims.heightPx) + ' px / 1枚で1足分）'
    );
    lines.push('【鼻緒表】\n' + hanaoPatternOutput.specSummary);
    lines.push('【鼻緒裏】' + formatPartColorSpec(uraColor, allowedUraColors));
    lines.push('【ツボ（前坪）】' + formatPartColorSpec(tsuboColor, allowedTsuboColors));
    if (memo.trim()) lines.push('メモ: ' + memo.trim());
    return lines.join('\n');
  }, [selectedDai, selectedSize, totalPriceYen, printDims, hanaoPatternOutput, uraColor, tsuboColor, allowedUraColors, allowedTsuboColors, memo]);

  const publishShared = (next: SharedPatternState) => {
    if (isPatternSyncEnabled()) saveSharedPattern(next, 'zori');
  };

  const handleUpdateHanao = (updater: (prev: SharedPatternState) => SharedPatternState) => {
    setSyncNotice(null);
    setSubmitResult(null);
    setHanaoPattern((prev) => {
      const next = updater(prev);
      publishShared(next);
      return next;
    });
  };

  const handleApplyPreset = (preset: ZoriColorPreset) => {
    const next = { ...preset.hanaoPattern };
    setHanaoPattern(next);
    setUraColor(enforceAllowedPartColor(offWhiteHex, allowedUraColors, offWhiteHex));
    setTsuboColor(enforceAllowedPartColor(offWhiteHex, allowedTsuboColors, offWhiteHex));
    setTitle(preset.suggestedTitle);
    if (next.patternType === 'plain' && colorTarget === 'hanaoPat') setColorTarget('hanaoBg');
    setSyncNotice(null);
    setSubmitResult(null);
    setSubmitError(null);
    publishShared(next);
  };

  const handleShuffleAll = () => {
    const pool: SharedPatternType[] = ['plain', 'checker', 'houndstooth', 'stripe', 'dot', 'grid', 'gingham'];
    const houndPool = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0];
    const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
    const hexes = pickRandomDistinctHexes(4);
    const pt = pool[randomInt(0, pool.length - 1)];
    const mm =
      pt === 'dot'
        ? randomInt(2, 5)
        : pt === 'houndstooth'
          ? houndPool[randomInt(0, houndPool.length - 1)]
          : pt === 'checker'
            ? randomInt(2, 6)
            : randomInt(2, 8);
    const next: SharedPatternState = {
      patternType: pt,
      stripeDir: dirs[randomInt(0, dirs.length - 1)],
      dotLayout: randomInt(0, 1) === 0 ? 'staggered' : 'grid',
      bgColor: hexes[0],
      patternColor: hexes[1],
      primaryMm: mm,
      secondaryMm: randomInt(3, 10),
    };
    const nextUra = allowedUraColors
      ? allowedUraColors[randomInt(0, allowedUraColors.length - 1)].hex
      : hexes[2];
    const nextTsubo = allowedTsuboColors
      ? allowedTsuboColors[randomInt(0, allowedTsuboColors.length - 1)].hex
      : hexes[3];

    setHanaoPattern(next);
    setUraColor(nextUra);
    setTsuboColor(nextTsubo);
    if (pt === 'plain' && colorTarget === 'hanaoPat') setColorTarget('hanaoBg');
    setSyncNotice(null);
    setSubmitResult(null);
    publishShared(next);
  };

  const handleUpdateStageView = useCallback((patch: Partial<ZoriStageView>) => {
    setStageView((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdatePoint = useCallback((curveId: HanaoCurveId, key: HanaoPointKey, nextPt: [number, number]) => {
    setCurves((prev) => prev.map((c) => (c.id === curveId ? withCurvePoint(c, key, nextPt) : c)));
  }, []);

  const handleReplaceCurves = useCallback((next: HanaoCurveSpec[]) => {
    setCurves(next);
  }, []);

  const handleNudgeCurves = useCallback(
    (scope: 'active' | 'all', dx: number, dy: number) => {
      setCurves((prev) =>
        prev.map((c) => (scope === 'all' || c.id === activeCurveId ? shiftCurveSpec(c, dx, dy) : c))
      );
    },
    [activeCurveId]
  );

  const handleUpdateCurveField = useCallback(
    (
      curveId: HanaoCurveId,
      field: 'widthPct' | 'scale' | 'segments' | 'shiftU' | 'shiftV',
      value: number
    ) => {
      setCurves((prev) => prev.map((c) => (c.id === curveId ? { ...c, [field]: value } : c)));
    },
    []
  );

  const handleApplyTestPattern = useCallback((kind: 'plain' | 'stripe' | 'checker' | 'houndstooth') => {
    setWarpEnabled(true);
    if (kind === 'plain') {
      setHanaoPattern((prev) => ({ ...prev, patternType: 'plain' }));
    } else if (kind === 'stripe') {
      setHanaoPattern({
        patternType: 'stripe',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f3f3f2',
        patternColor: '#17161a',
        primaryMm: 2.5,
        secondaryMm: 4,
      });
    } else if (kind === 'checker') {
      setHanaoPattern({
        patternType: 'checker',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f3f3f2',
        patternColor: '#17161a',
        primaryMm: 3.5,
        secondaryMm: 4,
      });
    } else {
      setHanaoPattern({
        patternType: 'houndstooth',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f3f3f2',
        patternColor: '#17161a',
        primaryMm: 2.5,
        secondaryMm: 4,
      });
    }
  }, []);

  const handleResetAllAdjust = () => {
    setOffWhiteHex(INITIAL_OFF_WHITE_HEX);
    setUraColor(INITIAL_OFF_WHITE_HEX);
    setTsuboColor(INITIAL_OFF_WHITE_HEX);
    setStageView({ ...INITIAL_STAGE_VIEW });
    setCurves(cloneCurves(INITIAL_HANAO_CURVES));
    setHanaoRotate90(INITIAL_HANAO_ROTATE_90);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(ADJUST_DRAFT_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_DRAFT_STORAGE_KEY);
      } catch {}
    }
  };

  const handleCopyCurveCode = async () => {
    try {
      await navigator.clipboard.writeText(
        formatAllZoriAdjustAsCode(offWhiteHex, stageView, curves, hanaoRotate90)
      );
      setCopyCurveFeedback('copied');
    } catch {
      setCopyCurveFeedback('error');
    }
    if (curveCopyTimerRef.current !== null) window.clearTimeout(curveCopyTimerRef.current);
    curveCopyTimerRef.current = window.setTimeout(() => setCopyCurveFeedback('idle'), 3000);
  };

  // メッシュ調整ボタンを押したら即座に鼻緒メッシュ編集画面＋確認柄を開く
  const handleToggleAdjustOpen = () => {
    setShowAdjustPanel((prev) => {
      const next = !prev;
      if (next) {
        setMobileTab('preview');
        setAdjustSubTab('mesh');
        if (hanaoPattern.patternType === 'plain') {
          handleApplyTestPattern('stripe');
        }
      }
      return next;
    });
  };

  const handleChangeAdjustSubTab = (tab: AdjustSubTab) => {
    setAdjustSubTab(tab);
    if (tab === 'mesh' && hanaoPattern.patternType === 'plain') {
      handleApplyTestPattern('stripe');
    }
  };

  const handleCopySpec = async () => {
    const text = [
      'ID: ' + (serialNumber || 'IRO-ZRI'),
      '品名: ' + trimmedTitle,
      fullSpecSummary,
      '鼻緒プリント出力URL（PC用）: ' + buildSpecUrl(),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback('copied');
    } catch {
      setCopyFeedback('error');
    }
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyFeedback('idle'), 2500);
  };

  const handleDownloadPreviewPng = async () => {
    setIsExporting(true);
    setSubmitError(null);
    try {
      const url = await renderZoriCompositePngDataUrl({
        daiSrc: selectedDai.image,
        hanaoPattern,
        hanaoPatternOutput,
        hanaoCurves: curves,
        warpEnabled,
        hanaoRotate90,
        uraColor,
        tsuboColor,
        shadingOpacity,
        maxSize: 1200,
        zoomCrop: true,
        stageView,
      });
      const link = document.createElement('a');
      link.href = url;
      link.download = (serialNumber || 'IRO-ZRI') + '_preview.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e: unknown) {
      setSubmitError(e instanceof Error ? e.message : '画像の保存に失敗しました。');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPrintPng = async () => {
    setIsPrinting(true);
    setPrintMessage(null);
    try {
      const d = await exportSinglePrintPng({
        itemId: 'hanao',
        pattern: hanaoPattern,
        serialNumber: serialNumber || 'IRO-ZRI',
      });
      setPrintMessage({
        kind: 'ok',
        text: '鼻緒の原寸PNGを書き出しました（' + String(d.widthPx) + '×' + String(d.heightPx) + 'px / ' + String(d.dpi) + 'dpi）',
      });
    } catch (e: unknown) {
      setPrintMessage({
        kind: 'err',
        text: e instanceof Error ? e.message : '原寸PNGの出力に失敗しました。PCブラウザまたはSVGをお試しください。',
      });
    } finally {
      setIsPrinting(false);
    }
  };

  const handleExportPrintSvg = () => {
    try {
      const d = exportSinglePrintSvg({
        itemId: 'hanao',
        pattern: hanaoPattern,
        serialNumber: serialNumber || 'IRO-ZRI',
      });
      setPrintMessage({
        kind: 'ok',
        text: '鼻緒の原寸SVGを書き出しました（' + String(d.widthCm) + '×' + String(d.heightCm) + 'cm / 1足分）',
      });
    } catch (e: unknown) {
      setPrintMessage({
        kind: 'err',
        text: e instanceof Error ? e.message : '原寸SVGの出力に失敗しました。',
      });
    }
  };

  const handleSubmitOrder = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitResult(null);
    try {
      const currentId = serialNumber || createSerialId();
      if (!serialNumber) setSerialNumber(currentId);

      const safeUra = enforceAllowedPartColor(uraColor, allowedUraColors, offWhiteHex);
      const safeTsubo = enforceAllowedPartColor(tsuboColor, allowedTsuboColors, offWhiteHex);

      const imageUrl = await renderZoriCompositePngDataUrl({
        daiSrc: selectedDai.image,
        hanaoPattern,
        hanaoPatternOutput,
        hanaoCurves: curves,
        warpEnabled,
        hanaoRotate90,
        uraColor: safeUra,
        tsuboColor: safeTsubo,
        shadingOpacity,
        maxSize: 800,
        zoomCrop: true,
        stageView,
      });

      const summaryWithPrint = fullSpecSummary + '\n鼻緒プリント出力URL（PC用）: ' + buildSpecUrl();

      const res = await processMakeshopOrder({
        title: trimmedTitle,
        serialNumber: currentId,
        imageUrl,
        itemType: 'zori',
        creationMode: 'geometric',
        specSummary: summaryWithPrint,
      });
      if (!res.success) throw new Error(res.message || 'データ送信に失敗しました。');
      setSubmitResult({
        message: res.message || '工房へのデータ送信が完了しました。仕様テキストはクリップボードにもコピーされています。',
        redirectUrl: res.redirectUrl,
      });
    } catch (e: unknown) {
      setSubmitError(
        e instanceof Error ? e.message : 'データ送信処理に失敗しました。時間をおいてもう一度お試しください。'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectColorHex = (hex: string) => {
    setSubmitResult(null);
    if (effectiveColorTarget === 'hanaoBg') {
      setRecentColors(pushRecentColor(hex));
      handleUpdateHanao((p) => ({ ...p, bgColor: hex }));
    } else if (effectiveColorTarget === 'hanaoPat') {
      setRecentColors(pushRecentColor(hex));
      handleUpdateHanao((p) => ({ ...p, patternColor: hex }));
    } else if (effectiveColorTarget === 'ura') {
      if (!isAllowedPartColor(hex, allowedUraColors)) return;
      if (!allowedUraColors) setRecentColors(pushRecentColor(hex));
      setUraColor(hex);
    } else {
      if (!isAllowedPartColor(hex, allowedTsuboColors)) return;
      if (!allowedTsuboColors) setRecentColors(pushRecentColor(hex));
      setTsuboColor(hex);
    }
  };

  const handleInputFocus = () => {
    if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
    setMobileCompactPreview(true);
  };
  const handleInputBlur = () => {
    blurTimerRef.current = window.setTimeout(() => setMobileCompactPreview(false), 180);
  };

  const renderAdjustPanel = () => (
    <ZoriFullAdjustPanel
      adjustSubTab={adjustSubTab}
      onChangeSubTab={handleChangeAdjustSubTab}
      offWhiteHex={offWhiteHex}
      onChangeOffWhiteHex={handleChangeOffWhiteHex}
      stageView={stageView}
      onUpdateStageView={handleUpdateStageView}
      curves={curves}
      activeCurveId={activeCurveId}
      warpEnabled={warpEnabled}
      rotate90={hanaoRotate90}
      isolateActive={isolateActive}
      handleZoomOut={handleZoomOut}
      dragAllCurves={dragAllCurves}
      copyCurveFeedback={copyCurveFeedback}
      onSelectCurve={setActiveCurveId}
      onToggleWarp={setWarpEnabled}
      onToggleRotate90={setHanaoRotate90}
      onToggleIsolate={() => setIsolateActive((p) => !p)}
      onToggleHandleZoomOut={() => setHandleZoomOut((p) => !p)}
      onToggleDragAllCurves={() => setDragAllCurves((p) => !p)}
      onApplyTestPattern={handleApplyTestPattern}
      onUpdatePoint={handleUpdatePoint}
      onNudgeCurves={handleNudgeCurves}
      onUpdateField={handleUpdateCurveField}
      onCopyCode={handleCopyCurveCode}
      onResetAll={handleResetAllAdjust}
      onClose={() => setShowAdjustPanel(false)}
    />
  );

  const renderPresetsBlock = (compact: boolean) => (
    <div className={compact ? 'space-y-2' : 'bg-white border border-neutral-200 px-4 py-3 space-y-2'}>
      <div className="flex justify-between items-baseline">
        <span className="text-[10.5px] font-medium text-neutral-700">おすすめ鼻緒配色</span>
        <span className="font-mono text-[9px] text-neutral-400">PRESETS</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ZORI_COLOR_PRESETS.map((pr) => (
          <button
            key={pr.id}
            type="button"
            onClick={() => handleApplyPreset(pr)}
            className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 hover:border-neutral-950 transition-colors"
          >
            <span className="flex shrink-0 border border-black/15">
              <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.hanaoPattern.bgColor }} />
              {pr.hanaoPattern.patternType !== 'plain' && (
                <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.hanaoPattern.patternColor }} />
              )}
              <span className="h-2.5 w-2.5" style={{ backgroundColor: offWhiteHex }} />
            </span>
            <span>{pr.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const renderDaiAndSizeBlock = () => (
    <div className="space-y-3.5">
      <div className="space-y-2">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">台を選ぶ（{ZORI_DAI_OPTIONS.length}種）</span>
          <span className="font-mono text-[9.5px] text-neutral-500">{selectedDai.name}</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {ZORI_DAI_OPTIONS.map((dai) => {
            const active = dai.id === selectedDai.id;
            return (
              <button
                key={dai.id}
                type="button"
                onClick={() => {
                  setSelectedDaiId(dai.id);
                  setSubmitResult(null);
                }}
                className={
                  'flex flex-col items-center border bg-white p-1 overflow-hidden transition-colors ' +
                  (active ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-500')
                }
              >
                <div className="relative h-8 w-full overflow-hidden">
                  <img src={dai.image} alt={dai.name} className="h-full w-full object-contain scale-125" />
                </div>
                <span className="mt-0.5 font-mono text-[9px] text-neutral-700 leading-none">{dai.code}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 border-t border-neutral-200 pt-3">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">サイズを選ぶ</span>
          <span className="font-mono text-[9.5px] text-neutral-500">{selectedSize.daiLengthCm}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {ZORI_SIZE_OPTIONS.map((sz) => {
            const active = sz.id === selectedSize.id;
            return (
              <button
                key={sz.id}
                type="button"
                onClick={() => {
                  setSelectedSizeId(sz.id);
                  setSubmitResult(null);
                }}
                className={
                  'border px-2.5 py-2 text-center transition-colors ' +
                  (active
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-500')
                }
              >
                <div className="text-[12px] font-semibold leading-tight">{sz.label}</div>
                <div className={'mt-0.5 text-[9.5px] leading-tight ' + (active ? 'text-neutral-300' : 'text-neutral-500')}>
                  {sz.footRangeCm}
                </div>
                {sz.priceDiffYen !== 0 && (
                  <div className={'mt-0.5 font-mono text-[9px] ' + (active ? 'text-neutral-200' : 'text-neutral-500')}>
                    {sz.priceDiffYen > 0 ? '+' : ''}
                    {formatYen(sz.priceDiffYen)}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderHanaoPatternBlock = () => {
    const isHoundstooth = hanaoPattern.patternType === 'houndstooth';
    const isChecker = hanaoPattern.patternType === 'checker';

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="text-[11px] font-medium text-neutral-900">鼻緒の柄を選ぶ（無地＋幾何学6種）</span>
          <button
            type="button"
            onClick={handleShuffleAll}
            className="font-mono text-[9.5px] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white hover:bg-neutral-800"
          >
            SHUFFLE
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {PATTERN_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={hanaoPattern.patternType === opt.value}
              onClick={() => {
                handleUpdateHanao((p) => {
                  let nextMm = p.primaryMm;
                  if (opt.value === 'houndstooth' && p.patternType !== 'houndstooth') {
                    nextMm = HANAO_DEFAULT_HOUNDSTOOTH_MM;
                  } else if (opt.value === 'checker' && p.patternType !== 'checker' && p.primaryMm > 8) {
                    nextMm = 4;
                  } else if (opt.value !== 'houndstooth' && p.primaryMm < 1) {
                    nextMm = 3;
                  }
                  return { ...p, patternType: opt.value, primaryMm: nextMm };
                });
                if (opt.value === 'plain' && colorTarget === 'hanaoPat') setColorTarget('hanaoBg');
              }}
              className={
                'flex flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] border transition-colors ' +
                (hanaoPattern.patternType === opt.value
                  ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                  : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
              }
            >
              <PatternGlyph type={opt.value} />
              <span className="leading-none whitespace-nowrap">{opt.label}</span>
            </button>
          ))}
        </div>

        {hanaoPattern.patternType === 'stripe' && (
          <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
            {(
              [
                { value: 'vertical', label: '縦縞（長手）' },
                { value: 'horizontal', label: '横縞（幅）' },
                { value: 'diagonal', label: '斜め' },
              ] as const
            ).map((d) => (
              <button
                key={d.value}
                type="button"
                onClick={() => handleUpdateHanao((p) => ({ ...p, stripeDir: d.value }))}
                className={
                  'flex-1 py-1.5 text-[10.5px] ' +
                  (hanaoPattern.stripeDir === d.value
                    ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                    : 'text-neutral-500')
                }
              >
                {d.label}
              </button>
            ))}
          </div>
        )}

        {hanaoPattern.patternType === 'dot' && (
          <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
            {(
              [
                { value: 'staggered', label: '千鳥' },
                { value: 'grid', label: '正方格子' },
              ] as const
            ).map((l) => (
              <button
                key={l.value}
                type="button"
                onClick={() => handleUpdateHanao((p) => ({ ...p, dotLayout: l.value }))}
                className={
                  'flex-1 py-1.5 text-[10.5px] ' +
                  (hanaoPattern.dotLayout === l.value
                    ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                    : 'text-neutral-500')
                }
              >
                {l.label}
              </button>
            ))}
          </div>
        )}

        {hanaoPattern.patternType !== 'plain' && (
          <div className="border-t border-neutral-200 pt-3 space-y-3">
            <div className="flex justify-between items-baseline">
              <span className="text-[11px] font-medium text-neutral-900">寸法（mm目安）</span>
              <span className="font-mono text-[9.5px] text-neutral-500 tabular-nums">
                REPEAT {fmtMm(hanaoPatternOutput.tileSizeMm)}mm
              </span>
            </div>

            {isHoundstooth ? (
              <HoundstoothScaleSlider
                value={hanaoPattern.primaryMm}
                onChange={(v) => handleUpdateHanao((p) => ({ ...p, primaryMm: v }))}
              />
            ) : (
              <React.Fragment>
                <StepperSlider
                  label={hanaoPattern.patternType === 'dot' ? '水玉の直径' : isChecker ? '1マスの大きさ' : '線の太さ'}
                  value={hanaoPattern.primaryMm}
                  unit={hanaoPattern.patternType === 'dot' ? '×2' : ''}
                  min={1}
                  max={hanaoPattern.patternType === 'dot' ? 30 : isChecker ? 60 : 40}
                  step={isChecker ? 0.5 : 1}
                  onChange={(v) => handleUpdateHanao((p) => ({ ...p, primaryMm: v }))}
                />
                {!isChecker && (
                  <StepperSlider
                    label="間隔（余白）"
                    value={hanaoPattern.secondaryMm}
                    unit=""
                    min={0}
                    max={60}
                    onChange={(v) => handleUpdateHanao((p) => ({ ...p, secondaryMm: v }))}
                  />
                )}
              </React.Fragment>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderColorSection = (isMobile: boolean) => {
    const isPaletteVisible = isMobile ? true : desktopPaletteOpen;
    const targetHex =
      effectiveColorTarget === 'hanaoBg'
        ? hanaoPattern.bgColor
        : effectiveColorTarget === 'hanaoPat'
          ? hanaoPattern.patternColor
          : effectiveColorTarget === 'ura'
            ? uraColor
            : tsuboColor;

    const targetMeta: Array<{
      id: ColorTarget;
      label: string;
      hex: string;
      colorName: string;
      singleLocked: boolean;
    }> = [
      {
        id: 'hanaoBg',
        label: hanaoPattern.patternType === 'plain' ? '鼻緒' : '鼻緒地',
        hex: hanaoPattern.bgColor,
        colorName: formatColorShort(hanaoPattern.bgColor),
        singleLocked: false,
      },
      ...(hanaoPattern.patternType !== 'plain'
        ? [
            {
              id: 'hanaoPat' as ColorTarget,
              label: '鼻緒柄',
              hex: hanaoPattern.patternColor,
              colorName: formatColorShort(hanaoPattern.patternColor),
              singleLocked: false,
            },
          ]
        : []),
      {
        id: 'ura',
        label: '裏地',
        hex: uraColor,
        colorName: formatPartColorShort(uraColor, allowedUraColors),
        singleLocked: isUraSingleLocked,
      },
      {
        id: 'tsubo',
        label: 'ツボ',
        hex: tsuboColor,
        colorName: formatPartColorShort(tsuboColor, allowedTsuboColors),
        singleLocked: isTsuboSingleLocked,
      },
    ];

    const activeAllowedList =
      effectiveColorTarget === 'ura'
        ? allowedUraColors
        : effectiveColorTarget === 'tsubo'
          ? allowedTsuboColors
          : null;

    const activePresets =
      effectiveColorTarget === 'ura' ? uraPresets : effectiveColorTarget === 'tsubo' ? tsuboPresets : undefined;

    return (
      <div className="space-y-2.5">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">
            色を選ぶ（鼻緒表：伝統色 {TRADITIONAL_COLORS.length}色）
          </span>
          {hanaoPattern.patternType !== 'plain' && (
            <button
              type="button"
              onClick={() =>
                handleUpdateHanao((p) => ({
                  ...p,
                  bgColor: p.patternColor,
                  patternColor: p.bgColor,
                }))
              }
              className="font-mono text-[10px] text-neutral-600 hover:text-neutral-950"
            >
              ⇄ 鼻緒入替
            </button>
          )}
        </div>

        <div className={'grid gap-1.5 ' + (targetMeta.length === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
          {targetMeta.map((item) => {
            const active = isPaletteVisible && effectiveColorTarget === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setColorTarget(item.id);
                  if (!isMobile) {
                    setDesktopPaletteOpen((prev) => (effectiveColorTarget === item.id ? !prev : true));
                  }
                }}
                className={
                  'flex flex-col border text-left overflow-hidden transition-colors ' +
                  (active
                    ? 'border-neutral-950 ring-1 ring-neutral-950'
                    : item.singleLocked
                      ? 'border-neutral-200 bg-neutral-50/70 opacity-85 hover:opacity-100'
                      : 'border-neutral-200 hover:border-neutral-400')
                }
              >
                <div
                  className={'h-6 w-full border-b ' + (isLightColor(item.hex) ? 'border-neutral-200' : 'border-neutral-200/80')}
                  style={{ backgroundColor: item.hex }}
                />
                <div className={'px-1.5 py-1 ' + (item.singleLocked ? 'bg-neutral-50' : 'bg-white')}>
                  <div className="flex items-center justify-between gap-0.5">
                    <span className="text-[9.5px] font-medium text-neutral-900 leading-tight truncate">
                      {item.label}
                    </span>
                    {item.singleLocked && (
                      <span className="shrink-0 bg-neutral-200/80 px-1 py-px font-mono text-[7.5px] leading-none text-neutral-600">
                        固定
                      </span>
                    )}
                  </div>
                  <div className="text-[8.5px] text-neutral-500 leading-tight truncate mt-0.5">{item.colorName}</div>
                </div>
              </button>
            );
          })}
        </div>

        {(isUraSingleLocked || isTsuboSingleLocked) && (
          <p className="text-[10px] text-neutral-500">
            ※現在、裏地・ツボは「オフホワイト」のみとなります（順次カラー追加予定）。
          </p>
        )}

        {isPaletteVisible && (
          <div className={isMobile ? 'space-y-2' : 'bg-neutral-50 border border-neutral-200 p-3 space-y-2'}>
            {!isMobile && (
              <div className="flex justify-between items-center">
                <span className="text-[10.5px] font-medium text-neutral-700">
                  {effectiveColorTarget === 'hanaoBg'
                    ? '鼻緒の地色（連続で試せます）'
                    : effectiveColorTarget === 'hanaoPat'
                      ? '鼻緒の柄色（連続で試せます）'
                      : effectiveColorTarget === 'ura'
                        ? '鼻緒の裏地カラー'
                        : 'ツボ（前坪）カラー'}
                </span>
                <button
                  type="button"
                  onClick={() => setDesktopPaletteOpen(false)}
                  className="font-mono text-[10px] text-neutral-500 hover:text-neutral-950"
                >
                  完了 ×
                </button>
              </div>
            )}

            {activeAllowedList ? (
              <RestrictedPartColorPicker
                partLabel={effectiveColorTarget === 'ura' ? '鼻緒の裏地' : 'ツボ（前坪）'}
                selectedHex={targetHex}
                allowedColors={activeAllowedList}
                upcomingPresets={activePresets ?? QUICK_CLASSIC_HEXES}
                onSelect={handleSelectColorHex}
              />
            ) : (
              <SpecimenColorGrid
                selectedHex={targetHex}
                onSelect={handleSelectColorHex}
                query={colorQuery}
                onQueryChange={setColorQuery}
                family={colorFamily}
                onFamilyChange={setColorFamily}
                recentColors={recentColors}
                presetColors={activePresets}
                presetLabel={effectiveColorTarget === 'ura' ? '裏定番' : 'ツボ定番'}
                compact={isMobile}
              />
            )}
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
            <button
              type="button"
              onClick={() => setMobileCompactPreview(false)}
              className="text-[10px] underline text-neutral-500"
            >
              画像を表示
            </button>
          )}
          <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums">{serialNumber}</span>
        </div>
      </div>

      <div className="border border-neutral-200 bg-neutral-50/70 px-3 py-2 text-[10.5px] text-neutral-700 space-y-0.5">
        <div className="flex flex-wrap justify-between gap-1">
          <span>
            {selectedDai.name} / {selectedSize.label}（{selectedSize.daiLengthCm}）
          </span>
          {totalPriceYen !== null && (
            <span className="font-semibold text-neutral-950 tabular-nums">{formatYen(totalPriceYen)}（税込）</span>
          )}
        </div>
        <div className="text-[10px] text-neutral-500">
          裏地：{formatPartColorShort(uraColor, allowedUraColors)} ／ ツボ：
          {formatPartColorShort(tsuboColor, allowedTsuboColors)}
        </div>
      </div>

      <div>
        <label htmlFor={idPrefix + '-zori-title'} className="block font-mono text-[9px] text-neutral-400 mb-1">
          NAME / この配色の名前
        </label>
        <input
          id={idPrefix + '-zori-title'}
          type="text"
          value={title}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例：漆黒小千鳥鼻緒の草履"
          className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium focus:border-neutral-950 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor={idPrefix + '-zori-memo'} className="block font-mono text-[9px] text-neutral-400 mb-1">
          NOTE / ご希望メモ（任意）
        </label>
        <textarea
          id={idPrefix + '-zori-memo'}
          rows={2}
          value={memo}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="鼻緒のすげ加減などご要望があればご記入ください"
          className="w-full border border-neutral-200 bg-white px-3 py-2 text-[12px] focus:border-neutral-950 focus:outline-none"
        />
      </div>

      {submitError && (
        <div className="border border-red-200 bg-white px-3 py-2 text-[11px] text-red-700">{submitError}</div>
      )}

      {submitResult && (
        <div className="border border-neutral-300 bg-white p-3 text-[11.5px] space-y-2">
          <p className="whitespace-pre-line">{submitResult.message}</p>
          {submitResult.redirectUrl && (
            <a href={submitResult.redirectUrl} className="inline-block bg-neutral-950 px-3.5 py-1.5 text-[11px] text-white">
              注文画面へ進む →
            </a>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={handleSubmitOrder}
        disabled={isSubmitting || missingImages.length > 0}
        className="w-full bg-neutral-950 py-3 px-4 text-center text-white hover:bg-neutral-800 disabled:opacity-50"
      >
        <span className="block text-[13px] font-medium tracking-[0.08em]">
          {isSubmitting ? 'デザインデータを送信中...' : 'この草履で注文へ進む →'}
        </span>
        <span className="mt-0.5 block text-[10px] text-neutral-400">工房へデータ送信して注文画面へ</span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopySpec}
          className="border border-neutral-300 bg-white py-2 text-[11px] hover:border-neutral-950"
        >
          {copyFeedback === 'copied' ? 'コピー完了' : copyFeedback === 'error' ? 'コピー失敗' : '仕様をコピー'}
        </button>
        <button
          type="button"
          onClick={handleDownloadPreviewPng}
          disabled={isExporting || missingImages.length > 0}
          className="border border-neutral-300 bg-white py-2 text-[11px] hover:border-neutral-950 disabled:opacity-40"
        >
          {isExporting ? '作成中...' : 'プレビュー保存'}
        </button>
      </div>

      <div className="border-t border-neutral-200 pt-3 space-y-2">
        <div className="flex justify-between items-baseline">
          <span className="font-mono text-[9.5px] text-neutral-500">
            HANAO PRINT / {printDims.widthCm}×{printDims.heightCm}cm・{printDims.dpi}dpi 縦長
          </span>
          <span className="font-mono text-[9px] text-neutral-400 tabular-nums">
            {printDims.widthPx}×{printDims.heightPx}px（1足分）
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportPrintPng}
            disabled={isPrinting}
            className="border border-neutral-950 bg-white py-2 text-[10.5px] font-medium text-neutral-950 hover:bg-neutral-50 disabled:opacity-40"
          >
            {isPrinting ? '出力中...' : '鼻緒原寸PNG'}
          </button>
          <button
            type="button"
            onClick={handleExportPrintSvg}
            className="border border-neutral-300 bg-white py-2 text-[10.5px] text-neutral-800 hover:border-neutral-950"
          >
            鼻緒原寸SVG
          </button>
        </div>
        {printMessage && (
          <p className={'text-[10.5px] ' + (printMessage.kind === 'ok' ? 'text-neutral-700' : 'text-red-700')}>
            {printMessage.text}
          </p>
        )}
      </div>

      <p className="text-[10px] text-neutral-400">
        ※モニター環境により実物と色味が異なって見える場合があります。
      </p>
    </div>
  );

  const mobileTabs: Array<{ id: MobileTabId; label: string }> = [
    { id: 'preview', label: '見本' },
    { id: 'dai', label: '台・寸' },
    { id: 'pattern', label: '鼻緒柄' },
    { id: 'color', label: '色' },
    { id: 'order', label: '注文' },
  ];

  return (
    <div className="h-[100dvh] overflow-hidden lg:h-auto lg:min-h-screen lg:overflow-visible bg-white lg:bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader subtitle="草履（鼻緒10×50cm）× 伝統色114色 × 幾何学7柄" />

      {isPrintMode && (
        <div className="shrink-0 border-b border-neutral-950 bg-neutral-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span>
            鼻緒プリント出力モード：{printDims.widthCm}×{printDims.heightCm}cm / {printDims.dpi}dpi 縦長（
            {printDims.widthPx}×{printDims.heightPx}px・1足分）
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExportPrintPng}
              disabled={isPrinting}
              className="bg-white text-neutral-950 px-3 py-1 font-medium disabled:opacity-50"
            >
              {isPrinting ? '出力中...' : '鼻緒PNG出力'}
            </button>
            <button type="button" onClick={handleExportPrintSvg} className="border border-white/60 px-3 py-1">
              鼻緒SVG出力
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:w-full lg:max-w-[1480px] lg:mx-auto lg:px-10 lg:py-7 lg:gap-8 xl:gap-10 lg:items-start">
        {/* 左／上：プレビューステージ */}
        <div
          className={
            'w-full shrink-0 lg:w-[56%] lg:sticky lg:top-20 z-30 flex flex-col lg:gap-2.5 ' +
            (mobileCompactPreview ? 'hidden lg:flex' : 'flex')
          }
        >
          <div className={'bg-white lg:border lg:border-neutral-200 ' + (isHandleEditZoomOut ? 'overflow-visible' : 'overflow-hidden')}>
            {/* PC専用トップバー */}
            <div className="hidden lg:flex px-4 py-2.5 border-b border-neutral-200 items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2.5">
                <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.06em] bg-neutral-950 text-white">
                  草履・鼻緒
                </span>
                <span className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-400">
                  {selectedDai.name} / {selectedSize.label} / {hanaoPatternOutput.patternLabel}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {debugAllowed && (
                  <button
                    type="button"
                    onClick={handleToggleAdjustOpen}
                    className={
                      'px-2.5 py-1 text-[10.5px] border font-medium transition-colors ' +
                      (showAdjustPanel
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white text-neutral-900 border-neutral-950 hover:bg-neutral-100')
                    }
                  >
                    {showAdjustPanel ? '調整を閉じる ×' : 'メッシュ・位置調整'}
                  </button>
                )}
                <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                  {(
                    [
                      { id: 'none', label: '陰影なし' },
                      { id: 'weak', label: '弱' },
                      { id: 'strong', label: '強' },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setShadingMode(o.id)}
                      className={
                        'px-2 py-0.5 text-[10px] ' +
                        (shadingMode === o.id ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600')
                      }
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setIsZoomModalOpen(true)}
                  className="font-mono text-[10px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950"
                >
                  ZOOM
                </button>
              </div>
            </div>

            {/* プレビュー枠 */}
            <div
              className={
                'relative bg-white p-0 transition-all duration-150 lg:w-full lg:h-auto lg:max-h-none lg:aspect-square ' +
                (isHandleEditZoomOut ? 'overflow-visible ' : 'overflow-hidden ') +
                mobilePreviewWrapClass
              }
            >
              <ZoriPreviewStage
                daiSrc={selectedDai.image}
                hanaoPattern={hanaoPattern}
                hanaoPatternOutput={hanaoPatternOutput}
                hanaoMaskImg={hanaoMaskImg}
                tileMips={activeTileMips}
                hanaoCurves={curves}
                warpEnabled={warpEnabled}
                hanaoRotate90={hanaoRotate90}
                uraColor={uraColor}
                tsuboColor={tsuboColor}
                shadingOpacity={shadingOpacity}
                isolateCurveId={isAdjustOpen && adjustSubTab === 'mesh' && isolateActive ? activeCurveId : null}
                showMeshOverlay={isMeshOverlayActive}
                handleEditZoomOut={isHandleEditZoomOut}
                showFrameGuide={isFrameGuideActive}
                dragAllCurves={dragAllCurves}
                activeCurveId={activeCurveId}
                onSelectCurve={setActiveCurveId}
                onUpdatePoint={handleUpdatePoint}
                onReplaceCurves={handleReplaceCurves}
                stageView={stageView}
                onPanStageView={handleUpdateStageView}
                maxRenderSize={900}
                onImageError={markImageFailed}
              />
            </div>

            {missingImages.length > 0 && (
              <div className="border-t border-red-200 bg-white px-3 py-1.5 text-[10.5px] text-red-700">
                画像読み込み失敗：{missingImages.join(', ')}
              </div>
            )}

            {/* 極薄ユーティリティバー */}
            <div className="h-9 border-y lg:border-b-0 border-neutral-200 bg-neutral-50/70 px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={handleShuffleAll}
                  className="shrink-0 font-mono text-[9.5px] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white active:bg-neutral-800"
                >
                  SHUFFLE
                </button>
                <span className="font-mono text-[9.5px] text-neutral-500 truncate">
                  {selectedDai.name} / {selectedSize.label} / {hanaoPatternOutput.patternLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {debugAllowed && (
                  <button
                    type="button"
                    onClick={handleToggleAdjustOpen}
                    className={
                      'font-mono text-[9.5px] border px-2 py-0.5 ' +
                      (showAdjustPanel
                        ? 'border-neutral-950 bg-neutral-950 text-white'
                        : 'border-neutral-950 bg-white text-neutral-950 font-medium')
                    }
                  >
                    {showAdjustPanel ? '調整中 ×' : 'メッシュ・位置調整'}
                  </button>
                )}
                {!isAdjustOpen && (
                  <button
                    type="button"
                    onClick={() => setMobilePreviewMode((m) => (m === 'auto' ? 'large' : 'auto'))}
                    className="lg:hidden font-mono text-[9.5px] border border-neutral-300 bg-white px-1.5 py-0.5 text-neutral-700"
                  >
                    {mobilePreviewMode === 'large' ? '標準' : '大画面'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShadingMode((m) => (m === 'weak' ? 'strong' : m === 'strong' ? 'none' : 'weak'))}
                  className="lg:hidden font-mono text-[9.5px] text-neutral-600"
                >
                  陰影:{shadingMode === 'none' ? 'なし' : shadingMode === 'weak' ? '弱' : '強'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsZoomModalOpen(true)}
                  className="font-mono text-[9.5px] text-neutral-700 underline underline-offset-2"
                >
                  拡大
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* モバイル専用：調整モード中はどのタブでも調整パネルを最優先表示 */}
        <div className="lg:hidden flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-3">
          {isAdjustOpen ? (
            renderAdjustPanel()
          ) : (
            <React.Fragment>
              {syncNotice && mobileTab !== 'order' && (
                <div className="mb-3 border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-[10.5px] text-neutral-700 flex items-center justify-between gap-2">
                  <span>{syncNotice}</span>
                  <button type="button" onClick={() => setSyncNotice(null)} className="text-neutral-400">
                    ×
                  </button>
                </div>
              )}

              {mobileTab === 'preview' && (
                <div className="space-y-4">
                  {renderPresetsBlock(true)}
                  <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setMobileTab('dai')}
                      className="border border-neutral-200 bg-neutral-50/70 px-2.5 py-2 text-left"
                    >
                      <div className="font-mono text-[8.5px] text-neutral-400">台・サイズ</div>
                      <div className="font-medium truncate">
                        {selectedDai.name} / {selectedSize.label}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setColorTarget('hanaoBg');
                        setMobileTab('color');
                      }}
                      className="border border-neutral-200 bg-neutral-50/70 px-2.5 py-2 text-left"
                    >
                      <div className="font-mono text-[8.5px] text-neutral-400">鼻緒</div>
                      <div className="font-medium truncate">
                        {hanaoPatternOutput.patternLabel}・{formatColorShort(hanaoPattern.bgColor)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setColorTarget('ura');
                        setMobileTab('color');
                      }}
                      className="border border-neutral-200 bg-neutral-50/70 px-2.5 py-2 text-left"
                    >
                      <div className="font-mono text-[8.5px] text-neutral-400">
                        鼻緒裏{isUraSingleLocked ? '（固定）' : ''}
                      </div>
                      <div className="font-medium truncate text-neutral-600">
                        {formatPartColorShort(uraColor, allowedUraColors)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setColorTarget('tsubo');
                        setMobileTab('color');
                      }}
                      className="border border-neutral-200 bg-neutral-50/70 px-2.5 py-2 text-left"
                    >
                      <div className="font-mono text-[8.5px] text-neutral-400">
                        ツボ{isTsuboSingleLocked ? '（固定）' : ''}
                      </div>
                      <div className="font-medium truncate text-neutral-600">
                        {formatPartColorShort(tsuboColor, allowedTsuboColors)}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {mobileTab === 'dai' && renderDaiAndSizeBlock()}
              {mobileTab === 'pattern' && renderHanaoPatternBlock()}
              {mobileTab === 'color' && renderColorSection(true)}
              {mobileTab === 'order' && renderOrderSection('m', true)}
            </React.Fragment>
          )}
        </div>

        {/* PC専用：右側操作パネル（調整モード中は最上段に調整パネルを表示） */}
        <div className="hidden lg:flex lg:w-[44%] flex-col gap-3">
          {isAdjustOpen && renderAdjustPanel()}
          {syncNotice && (
            <div className="border border-neutral-300 bg-white px-3.5 py-2 text-[11px] text-neutral-700 flex items-center justify-between gap-2">
              <span>{syncNotice}</span>
              <button type="button" onClick={() => setSyncNotice(null)} className="text-neutral-400 hover:text-neutral-950">
                ×
              </button>
            </div>
          )}
          {renderPresetsBlock(false)}
          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            <section className="p-5">{renderDaiAndSizeBlock()}</section>
            <section className="p-5">{renderHanaoPatternBlock()}</section>
            <section className="p-5">{renderColorSection(false)}</section>
            <section className="p-5 bg-neutral-50/40">{renderOrderSection('d', false)}</section>
          </div>
          <div className="flex justify-end gap-3 text-[10.5px] text-neutral-500 px-1">
            <Link href="/" className="hover:text-neutral-950 underline underline-offset-2">帯 →</Link>
            <Link href="/kimono" className="hover:text-neutral-950 underline underline-offset-2">着物 →</Link>
            <Link href="/haneri" className="hover:text-neutral-950 underline underline-offset-2">半襟 →</Link>
            <Link href="/obiage" className="hover:text-neutral-950 underline underline-offset-2">帯揚げ →</Link>
          </div>
        </div>
      </main>

      {/* モバイル専用：下部固定タブバー */}
      <nav aria-label="草履カスタム切替" className="lg:hidden shrink-0 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-[52px]">
          {mobileTabs.map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMobileTab(tab.id);
                  setMobileCompactPreview(false);
                }}
                className={
                  'relative flex flex-col items-center justify-center py-2 text-[11px] transition-colors ' +
                  (active ? 'text-neutral-950 font-semibold' : 'text-neutral-500')
                }
              >
                {active && <span aria-hidden="true" className="absolute inset-x-3 top-0 h-[2px] bg-neutral-950" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <footer className="hidden lg:block border-t border-neutral-200 bg-white mt-auto">
        <div className="w-full max-w-[1480px] mx-auto px-10 py-3.5 flex justify-between font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
          <span>IRO-LAB / 色と柄の実験室</span>
          <span>HANAO 10×50cm / 150dpi</span>
        </div>
      </footer>

      {isZoomModalOpen && (
        <div
          style={{ zIndex: 99999 }}
          className="fixed inset-0 bg-white/95 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsZoomModalOpen(false)}
        >
          <div
            className="relative w-full max-w-[680px] bg-white border border-neutral-200 p-4 sm:p-6 flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex justify-between items-center mb-3 pb-2.5 border-b border-neutral-200">
              <span className="text-xs font-medium text-neutral-950">ZOOM / {trimmedTitle}</span>
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="font-mono text-[11px] text-neutral-500 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>
            <div className="w-full max-w-[560px] aspect-square bg-white relative overflow-hidden">
              <ZoriPreviewStage
                daiSrc={selectedDai.image}
                hanaoPattern={hanaoPattern}
                hanaoPatternOutput={hanaoPatternOutput}
                hanaoMaskImg={hanaoMaskImg}
                tileMips={activeTileMips}
                hanaoCurves={curves}
                warpEnabled={warpEnabled}
                hanaoRotate90={hanaoRotate90}
                uraColor={uraColor}
                tsuboColor={tsuboColor}
                shadingOpacity={shadingOpacity}
                isolateCurveId={null}
                showMeshOverlay={false}
                handleEditZoomOut={false}
                showFrameGuide={false}
                dragAllCurves={false}
                activeCurveId={activeCurveId}
                onSelectCurve={setActiveCurveId}
                onUpdatePoint={handleUpdatePoint}
                onReplaceCurves={handleReplaceCurves}
                stageView={stageView}
                maxRenderSize={1100}
                onImageError={markImageFailed}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

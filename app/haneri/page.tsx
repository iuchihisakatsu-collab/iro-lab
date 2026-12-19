'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import Link from 'next/link';
import LabHeader from '../components/LabHeader';
import { TRADITIONAL_COLORS } from '../lib/constants';
import { getColorByHex, isLightColor } from '../lib/colors';
import {
  IRO_LAB_ITEM_SPECS,
  buildFactoryPrintUrl,
  generateDesignId,
  getMakeshopProductBaseUrl,
  resolveOrderBatchSchedule,
  submitIroLabOrder,
} from '../lib/orders/makeshop';
import type { SubmitIroLabOrderResult } from '../lib/orders/makeshop';
import {
  buildConfirmSheetImage,
  loadImageElement,
} from '../lib/orders/confirmSheet';
import type { ConfirmSheetSpecLine } from '../lib/orders/confirmSheet';
import {
  isPatternSyncEnabled,
  loadRecentColors,
  loadSharedPattern,
  pushRecentColor,
  saveSharedPattern,
} from '../lib/sharedPattern';
import type { SharedPatternState, SharedPatternType } from '../lib/sharedPattern';
import {
  HANERI_STAMP_HEIGHT_CM,
  HANERI_STAMP_MARGIN_END_CM,
  HANERI_STAMP_WIDTH_CM,
  buildPatternTile,
  exportSinglePrintPng,
  exportSinglePrintSvg,
  getPrintDimensions,
  renderPrintStampPreviewDataUrl,
} from '../lib/printExport';
import type {
  PatternTileInfo,
  PrintStampOptions,
  PrintStampPosition,
  PrintStampTheme,
} from '../lib/printExport';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';

type HaneriLayerId = 'haneri01' | 'haneri02' | 'haneri03';
type ShadingMode = 'none' | 'weak' | 'strong';
type MobileTabId = 'preview' | 'pattern' | 'color' | 'order';
type ColorFamily = 'all' | 'red' | 'yellow' | 'green' | 'blue' | 'purple' | 'mono';

interface HaneriLayerSpec {
  id: HaneriLayerId;
  shortLabel: string;
  label: string;
  src: string;
  z: number;
  rot: number;
  scale: number;
  shiftX: number;
  shiftY: number;
}

interface HaneriPatternOutput extends PatternTileInfo {
  bgColor: string;
  patternLabel: string;
  specSummary: string;
}

interface HaneriPreset {
  id: string;
  label: string;
  swatchA: string;
  swatchB: string;
  pattern: SharedPatternState;
}

interface SpecTokenPayload {
  p: SharedPatternState;
  t?: string;
  id?: string;
  se?: 0 | 1;
  st?: PrintStampTheme;
  sp?: PrintStampPosition;
  fs?: string;
  ym?: string;
}

// MakeShop 半衿商品ページ（環境変数 NEXT_PUBLIC_MAKESHOP_HANERI_URL 未設定時のフォールバック）
const MAKESHOP_HANERI_FALLBACK_URL =
  'https://store.gofukuyasan.com/view/item/000000007442';

const DEFAULT_HANERI_TITLE = 'カスタム半衿';

// page.tsx のため export は付けず、調整後にこの配列を上書きして確定する（?debug=1 で微調整可能）
const INITIAL_HANERI_LAYERS: HaneriLayerSpec[] = [
  {
    id: 'haneri01',
    shortLabel: '01 後ろ',
    label: '後ろ首元（衣紋側）',
    src: '/haneri01.png',
    z: 10,
    rot: 90,
    scale: 100,
    shiftX: 0,
    shiftY: 0,
  },
  {
    id: 'haneri03',
    shortLabel: '03 下前',
    label: '下前（奥・2片）',
    src: '/haneri03.png',
    z: 20,
    rot: -18,
    scale: 100,
    shiftX: 0,
    shiftY: 0,
  },
  {
    id: 'haneri02',
    shortLabel: '02 上前',
    label: '上前（手前・1本）',
    src: '/haneri02.png',
    z: 30,
    rot: 15,
    scale: 100,
    shiftX: 0,
    shiftY: 0,
  },
];

// 元PNG内の透明余白を潰して正方形いっぱいに見せる拡大率（?debug=1 調整中は自動解除）
const PREVIEW_STAGE_ZOOM = 1.18;
const PREVIEW_STAGE_OFFSET_Y = 0;

// 衿元キャンバス幅を約320mm相当として柄の実寸比率を計算
const HANERI_LOGICAL_WIDTH_MM = 320;
const TILE_CANVAS_SIZE = 384;
const QUICK_ROT_DEGREES: number[] = [-90, 0, 90, 180];

// 落款プレートの仮見本表示（顧客画面プレビュー専用・未入力時の原稿出力には使わない）
const SAMPLE_FORMAL_SERIAL = '202701-001';
const SAMPLE_PROD_YEAR_MONTH = '2027.02';
const STAMP_YM_QUICK_CHOICES = ['2027.02', '2027.04'] as const;

// 左半分で極小（0.5mm＝1リピート1mm・遠目無地風）〜小千鳥（5.5mm）を細かく狙える非線形ステップ
const HOUNDSTOOTH_MM_STEPS: readonly number[] = [
  0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0,
  3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 7.0, 8.0, 9.0, 10, 12, 14, 16, 18, 20, 24, 28,
  32, 36, 42, 50, 60, 75, 90,
];
const HANERI_DEFAULT_HOUNDSTOOTH_MM = 3.5;

const QUICK_CLASSIC_HEXES: Array<{ label: string; hex: string }> = [
  { label: '生成', hex: '#f6f5ec' },
  { label: '白練', hex: '#f3f3f2' },
  { label: '漆黒', hex: '#17161a' },
  { label: '藍色', hex: '#163b5c' },
  { label: '紺', hex: '#223a70' },
  { label: '臙脂', hex: '#b94047' },
  { label: '青磁', hex: '#7ebea5' },
  { label: '山吹', hex: '#e6b422' },
  { label: '鴇', hex: '#f4b3c2' },
];

const SHADING_OPACITY: Record<ShadingMode, number> = {
  none: 0,
  weak: 0.55,
  strong: 0.95,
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

const STAMP_THEME_LABELS: Record<PrintStampTheme, string> = {
  light: '生成白地×墨',
  dark: '墨地×生成白',
  auto: '自動反転',
};

const STAMP_POSITION_LABELS: Record<PrintStampPosition, string> = {
  bottom: '下端側',
  top: '上端側',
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

const DEFAULT_PATTERN_STATE: SharedPatternState = {
  patternType: 'houndstooth',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#f6f5ec', // 生成
  patternColor: '#17161a', // 漆黒
  primaryMm: 3.5,
  secondaryMm: 8,
};

const HANERI_PRESETS: HaneriPreset[] = [
  {
    id: 'houndstooth-small',
    label: '小千鳥（生成×漆黒）',
    swatchA: '#f6f5ec',
    swatchB: '#17161a',
    pattern: {
      patternType: 'houndstooth',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f6f5ec',
      patternColor: '#17161a',
      primaryMm: 3.5,
      secondaryMm: 8,
    },
  },
  {
    id: 'houndstooth-micro-ai',
    label: '微塵千鳥（白練×藍）',
    swatchA: '#f3f3f2',
    swatchB: '#163b5c',
    pattern: {
      patternType: 'houndstooth',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#163b5c',
      primaryMm: 1.0,
      secondaryMm: 8,
    },
  },
  {
    id: 'plain-shironeri',
    label: '白練 無地',
    swatchA: '#f3f3f2',
    swatchB: '#f3f3f2',
    pattern: {
      patternType: 'plain',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#163b5c',
      primaryMm: 6,
      secondaryMm: 8,
    },
  },
  {
    id: 'ichimatsu-ai',
    label: '市松（生成×藍）',
    swatchA: '#f6f5ec',
    swatchB: '#163b5c',
    pattern: {
      patternType: 'checker',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f6f5ec',
      patternColor: '#163b5c',
      primaryMm: 6,
      secondaryMm: 8,
    },
  },
  {
    id: 'stripe-sumi',
    label: '縦縞（白練×漆黒）',
    swatchA: '#f3f3f2',
    swatchB: '#17161a',
    pattern: {
      patternType: 'stripe',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#17161a',
      primaryMm: 4,
      secondaryMm: 6,
    },
  },
  {
    id: 'dot-enji',
    label: '水玉（生成×臙脂）',
    swatchA: '#f6f5ec',
    swatchB: '#b94047',
    pattern: {
      patternType: 'dot',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f6f5ec',
      patternColor: '#b94047',
      primaryMm: 4,
      secondaryMm: 10,
    },
  },
  {
    id: 'grid-kon',
    label: '格子（白練×紺）',
    swatchA: '#f3f3f2',
    swatchB: '#223a70',
    pattern: {
      patternType: 'grid',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#223a70',
      primaryMm: 2,
      secondaryMm: 12,
    },
  },
];

function fmtMm(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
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

const cloneLayers = (layers: HaneriLayerSpec[]): HaneriLayerSpec[] =>
  layers.map((l) => ({ ...l }));

const randomInt = (min: number, max: number): number =>
  Math.floor(min + Math.random() * (max - min + 1));

function formatLayersAsCode(layers: HaneriLayerSpec[]): string {
  const lines: string[] = ['const INITIAL_HANERI_LAYERS: HaneriLayerSpec[] = ['];
  for (let i = 0; i < layers.length; i += 1) {
    const l = layers[i];
    lines.push('  {');
    lines.push("    id: '" + l.id + "',");
    lines.push("    shortLabel: '" + l.shortLabel + "',");
    lines.push("    label: '" + l.label + "',");
    lines.push("    src: '" + l.src + "',");
    lines.push('    z: ' + String(l.z) + ',');
    lines.push('    rot: ' + String(Math.round(l.rot * 10) / 10) + ',');
    lines.push('    scale: ' + String(Math.round(l.scale)) + ',');
    lines.push('    shiftX: ' + String(Math.round(l.shiftX * 10) / 10) + ',');
    lines.push('    shiftY: ' + String(Math.round(l.shiftY * 10) / 10) + ',');
    lines.push('  },');
  }
  lines.push('];');
  return lines.join('\n');
}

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
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : undefined;
}

function formatColorSpec(hex: string): string {
  const meta = getColorByHex(hex);
  if (meta) {
    return meta.name + ' (#' + String(meta.code) + ') ' + hex.toUpperCase();
  }
  const masterName = getMasterColorName(hex);
  if (masterName) {
    return masterName + ' ' + hex.toUpperCase();
  }
  return hex.toUpperCase();
}

function formatColorShort(hex: string): string {
  return (
    getColorByHex(hex)?.name ?? getMasterColorName(hex) ?? hex.toUpperCase()
  );
}

function formatSignedDeg(deg: number): string {
  const rounded = Math.round(deg * 10) / 10;
  return (rounded > 0 ? '+' : '') + String(rounded) + '°';
}

function pickRandomDistinctHexes(count: number): string[] {
  const copy = TRADITIONAL_COLORS.map((c) => c.hex);
  if (copy.length === 0) return ['#f6f5ec', '#163b5c', '#b94047'];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return Array.from({ length: count }, (_, k) => copy[k % copy.length]);
}

function sanitizeSharedState(
  raw: unknown,
  fallback: SharedPatternState
): SharedPatternState {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const o = raw as Record<string, unknown>;
  const types: SharedPatternType[] = [
    'plain',
    'stripe',
    'dot',
    'grid',
    'gingham',
    'checker',
    'houndstooth',
  ];
  const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
  const layouts: DotLayout[] = ['staggered', 'grid'];
  const isHex = (v: unknown): v is string =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  const num = (v: unknown, lo: number, hi: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(lo, Math.min(hi, v))
      : fb;

  return {
    patternType:
      typeof o.patternType === 'string' &&
      types.includes(o.patternType as SharedPatternType)
        ? (o.patternType as SharedPatternType)
        : fallback.patternType,
    stripeDir:
      typeof o.stripeDir === 'string' &&
      dirs.includes(o.stripeDir as StripeDirection)
        ? (o.stripeDir as StripeDirection)
        : fallback.stripeDir,
    dotLayout:
      typeof o.dotLayout === 'string' &&
      layouts.includes(o.dotLayout as DotLayout)
        ? (o.dotLayout as DotLayout)
        : fallback.dotLayout,
    bgColor: isHex(o.bgColor) ? o.bgColor : fallback.bgColor,
    patternColor: isHex(o.patternColor) ? o.patternColor : fallback.patternColor,
    primaryMm: num(o.primaryMm, 0.5, 120, fallback.primaryMm),
    secondaryMm: num(o.secondaryMm, 0, 60, fallback.secondaryMm),
  };
}

function encodeSpecToken(data: SpecTokenPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSpecToken(token: string): SpecTokenPayload | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    const o = JSON.parse(new TextDecoder().decode(bytes)) as Record<
      string,
      unknown
    >;
    if (!o || typeof o !== 'object') return null;

    const se: 0 | 1 = o.se === 0 ? 0 : 1;
    const st: PrintStampTheme =
      o.st === 'dark' || o.st === 'auto' ? o.st : 'light';
    const sp: PrintStampPosition = o.sp === 'top' ? 'top' : 'bottom';

    return {
      p: sanitizeSharedState(o.p, DEFAULT_PATTERN_STATE),
      t: typeof o.t === 'string' ? o.t : undefined,
      id: typeof o.id === 'string' ? o.id : undefined,
      se,
      st,
      sp,
      fs: typeof o.fs === 'string' ? o.fs.slice(0, 32) : undefined,
      ym: typeof o.ym === 'string' ? o.ym.slice(0, 16) : undefined,
    };
  } catch {
    return null;
  }
}

function buildHaneriPatternOutput(
  state: SharedPatternState
): HaneriPatternOutput {
  const tile = buildPatternTile(state);
  const patternLabel = PATTERN_LABELS[state.patternType];
  let sizeDetail = '';

  if (state.patternType === 'stripe') {
    const dirLabel =
      state.stripeDir === 'vertical'
        ? '縦縞'
        : state.stripeDir === 'horizontal'
          ? '横縞'
          : '斜め縞';
    sizeDetail =
      dirLabel +
      ' / 線幅 ' +
      fmtMm(state.primaryMm) +
      'mm・間隔 ' +
      fmtMm(state.secondaryMm) +
      'mm';
  } else if (state.patternType === 'dot') {
    sizeDetail =
      (state.dotLayout === 'staggered' ? '千鳥' : '正方格子') +
      ' / 直径 ' +
      fmtMm(state.primaryMm * 2) +
      'mm・間隔 ' +
      fmtMm(state.secondaryMm) +
      'mm';
  } else if (
    state.patternType === 'checker' ||
    state.patternType === 'houndstooth'
  ) {
    sizeDetail = '1柄サイズ ' + fmtMm(state.primaryMm) + 'mm角';
  } else if (state.patternType !== 'plain') {
    sizeDetail =
      '線幅 ' +
      fmtMm(state.primaryMm) +
      'mm・間隔 ' +
      fmtMm(state.secondaryMm) +
      'mm';
  }

  const specSummary =
    state.patternType === 'plain'
      ? '柄種: 無地 / 色: ' + formatColorSpec(state.bgColor)
      : '柄種: ' +
        patternLabel +
        '（' +
        sizeDetail +
        ' / 1リピート ' +
        fmtMm(tile.tileSizeMm) +
        'mm角）\n地色: ' +
        formatColorSpec(state.bgColor) +
        '\n柄色: ' +
        formatColorSpec(state.patternColor);

  return {
    ...tile,
    bgColor: state.bgColor,
    patternLabel,
    specSummary,
  };
}

function pickMipCanvas(
  mips: HTMLCanvasElement[],
  targetTilePx: number
): HTMLCanvasElement {
  const desired = Math.max(4, targetTilePx * 1.5);
  for (let i = mips.length - 1; i >= 0; i -= 1) {
    if (mips[i].width >= desired) {
      return mips[i];
    }
  }
  return mips[0];
}

async function createPatternTileMips(
  patternOutput: HaneriPatternOutput,
  baseSize: number
): Promise<HTMLCanvasElement[]> {
  const tileImg = await loadImageElement(patternOutput.svgDataUrl);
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

async function renderHaneriCompositePngDataUrl(params: {
  layers: HaneriLayerSpec[];
  patternType: SharedPatternType;
  patternOutput: HaneriPatternOutput;
  shadingOpacity: number;
  maxSize: number;
  zoomCrop: boolean;
}): Promise<string> {
  const {
    layers,
    patternType,
    patternOutput,
    shadingOpacity,
    maxSize,
    zoomCrop,
  } = params;
  const ordered = [...layers].sort((a, b) => a.z - b.z);
  const loadedImgs = await Promise.all(
    ordered.map((layer) => loadImageElement(layer.src))
  );

  const natW = loadedImgs[0]?.naturalWidth || 1000;
  const natH = loadedImgs[0]?.naturalHeight || 1000;
  const scaleExport = natW > maxSize ? maxSize / natW : 1;
  const width = Math.max(1, Math.round(natW * scaleExport));
  const height = Math.max(1, Math.round(natH * scaleExport));

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = width;
  rawCanvas.height = height;
  const ctx = rawCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('合成用キャンバスの初期化に失敗しました。');
  }
  ctx.clearRect(0, 0, width, height);

  const scratch = document.createElement('canvas');
  scratch.width = width;
  scratch.height = height;
  const lCtx = scratch.getContext('2d');

  let tileMips: HTMLCanvasElement[] = [];
  try {
    if (patternType !== 'plain') {
      tileMips = await createPatternTileMips(patternOutput, TILE_CANVAS_SIZE);
    }

    if (lCtx) {
      for (let i = 0; i < ordered.length; i += 1) {
        const layer = ordered[i];
        const maskImg = loadedImgs[i];

        lCtx.setTransform(1, 0, 0, 1, 0, 0);
        lCtx.globalCompositeOperation = 'source-over';
        lCtx.globalAlpha = 1;
        lCtx.imageSmoothingEnabled = true;
        lCtx.clearRect(0, 0, width, height);
        lCtx.fillStyle = patternOutput.bgColor;
        lCtx.fillRect(0, 0, width, height);

        if (patternType !== 'plain' && tileMips.length > 0) {
          const tilePx = Math.max(
            1.4,
            width *
              (patternOutput.tileSizeMm / HANERI_LOGICAL_WIDTH_MM) *
              (layer.scale / 100)
          );
          const mipCanvas = pickMipCanvas(tileMips, tilePx);
          const pattern = lCtx.createPattern(mipCanvas, 'repeat');
          if (pattern) {
            const k = tilePx / mipCanvas.width;
            const span = Math.ceil(Math.hypot(width, height));
            const drawSpan = span / k + mipCanvas.width;

            lCtx.save();
            lCtx.translate(width / 2, height / 2);
            lCtx.rotate((layer.rot * Math.PI) / 180);
            lCtx.translate(
              (layer.shiftX / 100) * width,
              (layer.shiftY / 100) * height
            );
            lCtx.scale(k, k);
            lCtx.translate(-mipCanvas.width / 2, -mipCanvas.height / 2);
            lCtx.fillStyle = pattern;
            lCtx.fillRect(-drawSpan, -drawSpan, drawSpan * 2, drawSpan * 2);
            lCtx.restore();
          }
        }

        if (shadingOpacity > 0) {
          lCtx.save();
          lCtx.globalCompositeOperation = 'multiply';
          lCtx.globalAlpha = shadingOpacity;
          lCtx.drawImage(maskImg, 0, 0, width, height);
          lCtx.restore();
        }

        lCtx.globalCompositeOperation = 'destination-in';
        lCtx.drawImage(maskImg, 0, 0, width, height);
        ctx.drawImage(scratch, 0, 0);
      }
    }

    if (!zoomCrop || PREVIEW_STAGE_ZOOM <= 1) {
      return rawCanvas.toDataURL('image/png');
    }

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const oCtx = out.getContext('2d');
    if (!oCtx) return rawCanvas.toDataURL('image/png');
    oCtx.fillStyle = '#ffffff';
    oCtx.fillRect(0, 0, width, height);
    const zw = width * PREVIEW_STAGE_ZOOM;
    const zh = height * PREVIEW_STAGE_ZOOM;
    const ox = (width - zw) / 2;
    const oy = (height - zh) / 2 + (height * PREVIEW_STAGE_OFFSET_Y) / 100;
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

/**
 * 確認シートの展開図枠向けに、半衿（16×110cm）の横長平面イメージCanvasを生成する
 */
async function renderHaneriFlatCanvas(params: {
  patternType: SharedPatternType;
  patternOutput: HaneriPatternOutput;
  widthCm: number;
  heightCm: number;
  stampEnabled: boolean;
  stampPosition: PrintStampPosition;
  stampTheme: PrintStampTheme;
}): Promise<HTMLCanvasElement> {
  const {
    patternType,
    patternOutput,
    widthCm,
    heightCm,
    stampEnabled,
    stampPosition,
    stampTheme,
  } = params;

  const pxPerCm = 10; // 110cm = 1100px, 16cm = 160px
  const padX = 28;
  const padTop = 34;
  const padBottom = 38;
  const fabricW = Math.round(heightCm * pxPerCm);
  const fabricH = Math.round(widthCm * pxPerCm);

  const canvas = document.createElement('canvas');
  canvas.width = fabricW + padX * 2;
  canvas.height = fabricH + padTop + padBottom;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('展開図キャンバスの初期化に失敗しました。');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 生地エリア塗りつぶし
  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padTop, fabricW, fabricH);
  ctx.clip();

  ctx.fillStyle = patternOutput.bgColor;
  ctx.fillRect(padX, padTop, fabricW, fabricH);

  let tileMips: HTMLCanvasElement[] = [];
  try {
    if (patternType !== 'plain') {
      tileMips = await createPatternTileMips(patternOutput, TILE_CANVAS_SIZE);
      const pxPerMm = pxPerCm / 10;
      const tilePx = Math.max(1.4, patternOutput.tileSizeMm * pxPerMm);
      const mipCanvas = pickMipCanvas(tileMips, tilePx);
      const pat = ctx.createPattern(mipCanvas, 'repeat');
      if (pat) {
        const k = tilePx / mipCanvas.width;
        ctx.save();
        ctx.translate(padX + fabricW / 2, padTop + fabricH / 2);
        // 縦長原稿（16×110cm）を90度倒して横長表示するため柄も追従
        ctx.rotate(-Math.PI / 2);
        ctx.scale(k, k);
        const span = Math.ceil(Math.hypot(fabricW, fabricH)) / k + mipCanvas.width;
        ctx.fillStyle = pat;
        ctx.fillRect(-span, -span, span * 2, span * 2);
        ctx.restore();
      }
    }
  } finally {
    tileMips.forEach((c) => {
      c.width = 0;
      c.height = 0;
    });
  }

  // 落款プレート配置位置の目安ガイド（半衿用小ぶり 10.0×2.8cm・端から3.0cm内側）
  if (stampEnabled) {
    const marginPx = HANERI_STAMP_MARGIN_END_CM * pxPerCm;
    const plateAlongLenPx = HANERI_STAMP_HEIGHT_CM * pxPerCm;
    const plateAcrossWidthPx = HANERI_STAMP_WIDTH_CM * pxPerCm;
    const plateY = padTop + (fabricH - plateAcrossWidthPx) / 2;
    const plateX =
      stampPosition === 'top'
        ? padX + marginPx
        : padX + fabricW - marginPx - plateAlongLenPx;

    const useDark =
      stampTheme === 'dark' ||
      (stampTheme === 'auto' && isLightColor(patternOutput.bgColor));
    ctx.fillStyle = useDark ? 'rgba(23,22,26,0.9)' : 'rgba(253,251,247,0.92)';
    ctx.fillRect(plateX, plateY, plateAlongLenPx, plateAcrossWidthPx);
    ctx.strokeStyle = useDark ? '#ffffff' : '#17161a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(plateX, plateY, plateAlongLenPx, plateAcrossWidthPx);
  }

  ctx.restore();

  // 外枠
  ctx.strokeStyle = '#52525b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX, padTop, fabricW, fabricH);

  // 寸法注釈
  ctx.fillStyle = '#52525b';
  ctx.font = '600 16px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('← 上端（長辺 ' + String(heightCm) + 'cm）', padX, padTop - 16);
  ctx.textAlign = 'right';
  ctx.fillText('下端 →', padX + fabricW, padTop - 16);

  ctx.textAlign = 'center';
  ctx.fillText(
    '幅 ' +
      String(widthCm) +
      'cm × 長さ ' +
      String(heightCm) +
      'cm（全面同柄' +
      (stampEnabled
        ? '・' +
          STAMP_POSITION_LABELS[stampPosition] +
          'に落款プレート ' +
          HANERI_STAMP_WIDTH_CM.toFixed(1) +
          '×' +
          HANERI_STAMP_HEIGHT_CM.toFixed(1) +
          'cm 配置'
        : '・落款なし') +
      '）',
    padX + fabricW / 2,
    padTop + fabricH + 20
  );

  return canvas;
}

function PatternGlyph({ type }: { type: SharedPatternType }) {
  if (type === 'plain') {
    return (
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="12" height="12" />
      </svg>
    );
  }
  if (type === 'stripe') {
    return (
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="currentColor"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="2" height="12" />
        <rect x="7" y="2" width="2" height="12" />
        <rect x="12" y="2" width="2" height="12" />
      </svg>
    );
  }
  if (type === 'dot') {
    return (
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="currentColor"
        aria-hidden="true"
      >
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
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        aria-hidden="true"
      >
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
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="currentColor"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.8"
        />
        <rect x="2" y="2" width="4" height="12" fillOpacity="0.35" />
        <rect x="10" y="2" width="4" height="12" fillOpacity="0.35" />
        <rect x="2" y="2" width="12" height="4" fillOpacity="0.35" />
        <rect x="2" y="10" width="12" height="4" fillOpacity="0.35" />
      </svg>
    );
  }
  if (type === 'houndstooth') {
    return (
      <svg
        viewBox="0 0 100 100"
        width="12"
        height="12"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M0 0H75L50 25V50L0 100V75L25 50H0ZM100 0V25L75 50H50ZM50 75V100H25Z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="4" height="4" />
      <rect x="10" y="2" width="4" height="4" />
      <rect x="6" y="6" width="4" height="4" />
      <rect x="2" y="10" width="4" height="4" />
      <rect x="10" y="10" width="4" height="4" />
    </svg>
  );
}

function HaneriPreviewStage({
  layers,
  patternType,
  patternOutput,
  shadingOpacity,
  isolateLayerId,
  zoomFactor,
  onImageError,
}: {
  layers: HaneriLayerSpec[];
  patternType: SharedPatternType;
  patternOutput: HaneriPatternOutput;
  shadingOpacity: number;
  isolateLayerId: HaneriLayerId | null;
  zoomFactor: number;
  onImageError: (src: string) => void;
}) {
  const ordered = useMemo(
    () => [...layers].sort((a, b) => a.z - b.z),
    [layers]
  );

  const stageTransform: CSSProperties =
    zoomFactor <= 1
      ? {}
      : {
          transform:
            'scale(' +
            String(zoomFactor) +
            ') translateY(' +
            String(PREVIEW_STAGE_OFFSET_Y) +
            '%)',
          transformOrigin: 'center center',
        };

  return (
    <div className="relative aspect-square h-full max-h-full max-w-full mx-auto bg-white overflow-hidden">
      <div className="absolute inset-0" style={stageTransform}>
        {ordered.map((layer) => {
          const maskUrl = 'url("' + layer.src + '")';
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

          const layerOpacity =
            isolateLayerId && isolateLayerId !== layer.id ? 0.16 : 1;

          const tilePct =
            ((patternOutput.tileSizeMm * (layer.scale / 100)) /
              (HANERI_LOGICAL_WIDTH_MM * 2.5)) *
            100;

          const innerFillStyle: CSSProperties =
            patternType === 'plain'
              ? { backgroundColor: patternOutput.bgColor }
              : {
                  position: 'absolute',
                  top: '-75%',
                  left: '-75%',
                  width: '250%',
                  height: '250%',
                  backgroundColor: patternOutput.bgColor,
                  backgroundImage: 'url("' + patternOutput.svgDataUrl + '")',
                  backgroundRepeat: 'repeat',
                  backgroundPosition: 'center center',
                  backgroundSize: tilePct.toFixed(4) + '% auto',
                  transform:
                    'rotate(' +
                    String(layer.rot) +
                    'deg) translate(' +
                    String(layer.shiftX * 0.4) +
                    '%, ' +
                    String(layer.shiftY * 0.4) +
                    '%)',
                  transformOrigin: 'center center',
                };

          return (
            <div
              key={layer.id}
              className="pointer-events-none absolute inset-0 h-full w-full transition-opacity"
              style={{ zIndex: layer.z, opacity: layerOpacity }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
                style={maskStyle}
              >
                {patternType === 'plain' ? (
                  <div className="h-full w-full" style={innerFillStyle} />
                ) : (
                  <div style={innerFillStyle} />
                )}
              </div>
              <img
                src={layer.src}
                alt=""
                aria-hidden="true"
                onError={() => onImageError(layer.src)}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                style={{
                  mixBlendMode: 'multiply',
                  opacity: shadingOpacity,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HaneriLayerAdjustPanel({
  layers,
  activeLayerId,
  isolateActive,
  copyLayerFeedback,
  onSelectLayer,
  onToggleIsolate,
  onApplyTestStripe,
  onUpdateField,
  onCopyCode,
  onReset,
}: {
  layers: HaneriLayerSpec[];
  activeLayerId: HaneriLayerId;
  isolateActive: boolean;
  copyLayerFeedback: 'idle' | 'copied' | 'error';
  onSelectLayer: (id: HaneriLayerId) => void;
  onToggleIsolate: () => void;
  onApplyTestStripe: () => void;
  onUpdateField: (
    id: HaneriLayerId,
    field: 'rot' | 'scale' | 'shiftX' | 'shiftY',
    value: number
  ) => void;
  onCopyCode: () => void;
  onReset: () => void;
}) {
  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  return (
    <div className="bg-white border border-neutral-300 p-4 text-left space-y-3">
      <div className="pb-2.5 border-b border-neutral-200 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-[11px] font-semibold text-neutral-950">
            DEBUG: 半衿パーツ角度・位置調整（?debug=1 専用）
          </h4>
          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
            細い縞で確認し、確定後にコピーして INITIAL_HANERI_LAYERS を上書きしてください。
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={onToggleIsolate}
            className={
              'px-2 py-1 text-[10px] border transition-colors ' +
              (isolateActive
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950')
            }
          >
            強調
          </button>
          <button
            type="button"
            onClick={onApplyTestStripe}
            className="px-2 py-1 text-[10px] border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 transition-colors"
          >
            細縞テスト
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
        {layers.map((layer) => (
          <button
            key={layer.id}
            type="button"
            onClick={() => onSelectLayer(layer.id)}
            className={
              'py-1.5 px-1 text-[10.5px] transition-colors truncate ' +
              (layer.id === activeLayer.id
                ? 'bg-neutral-950 text-white font-medium'
                : 'text-neutral-600 hover:text-neutral-950')
            }
          >
            {layer.shortLabel}
          </button>
        ))}
      </div>

      <div className="space-y-3 border border-neutral-200 bg-neutral-50/50 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-neutral-900">
            {activeLayer.label}
          </span>
          <span className="font-mono text-[9.5px] text-neutral-400">
            {activeLayer.src}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1 tabular-nums">
              <span>ROT / 角度</span>
              <span className="font-mono text-neutral-900">
                {formatSignedDeg(activeLayer.rot)}
              </span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              step="0.5"
              value={activeLayer.rot}
              onChange={(e) =>
                onUpdateField(activeLayer.id, 'rot', Number(e.target.value))
              }
              className="lab-slider"
            />
            <div className="mt-1.5 flex gap-1">
              {QUICK_ROT_DEGREES.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onUpdateField(activeLayer.id, 'rot', deg)}
                  className={
                    'flex-1 py-0.5 font-mono text-[9.5px] border ' +
                    (Math.abs(activeLayer.rot - deg) < 0.01
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-950')
                  }
                >
                  {formatSignedDeg(deg)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1 tabular-nums">
              <span>SCALE / 倍率</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeLayer.scale))}%
              </span>
            </div>
            <input
              type="range"
              min="50"
              max="150"
              step="1"
              value={activeLayer.scale}
              onChange={(e) =>
                onUpdateField(activeLayer.id, 'scale', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1 tabular-nums">
              <span>SHIFT X / 横送り</span>
              <span className="font-mono text-neutral-900">
                {activeLayer.shiftX.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min="-25"
              max="25"
              step="0.5"
              value={activeLayer.shiftX}
              onChange={(e) =>
                onUpdateField(activeLayer.id, 'shiftX', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[9.5px] text-neutral-500 mb-1 tabular-nums">
              <span>SHIFT Y / 縦送り</span>
              <span className="font-mono text-neutral-900">
                {activeLayer.shiftY.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min="-25"
              max="25"
              step="0.5"
              value={activeLayer.shiftY}
              onChange={(e) =>
                onUpdateField(activeLayer.id, 'shiftY', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCopyCode}
          className="flex-1 py-2 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[10.5px] transition-colors"
        >
          {copyLayerFeedback === 'copied'
            ? 'コピーしました'
            : copyLayerFeedback === 'error'
              ? 'コピー失敗'
              : 'INITIAL_HANERI_LAYERS をコピー'}
        </button>
        <button
          type="button"
          onClick={onReset}
          className="px-3 py-2 border border-neutral-300 bg-white hover:border-neutral-950 text-neutral-700 text-[10.5px] transition-colors"
        >
          戻す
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
            onClick={() =>
              onChange(HOUNDSTOOTH_MM_STEPS[Math.max(0, idx - 1)])
            }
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
            onClick={() =>
              onChange(HOUNDSTOOTH_MM_STEPS[Math.min(maxIdx, idx + 1)])
            }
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
        onChange={(e) =>
          onChange(HOUNDSTOOTH_MM_STEPS[Number(e.target.value)])
        }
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
            onClick={() =>
              onChange(Math.round(Math.max(min, value - step) * 10) / 10)
            }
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
            onClick={() =>
              onChange(Math.round(Math.min(max, value + step) * 10) / 10)
            }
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

function SpecimenColorGrid({
  selectedHex,
  onSelect,
  query,
  onQueryChange,
  family,
  onFamilyChange,
  recentColors,
  compact = false,
}: {
  selectedHex: string;
  onSelect: (hex: string) => void;
  query: string;
  onQueryChange: (v: string) => void;
  family: ColorFamily;
  onFamilyChange: (f: ColorFamily) => void;
  recentColors: string[];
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

  return (
    <div className="space-y-2">
      {/* 定番・最近使った色（1タップ即切替） */}
      <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-thin items-center">
        {recentColors.length > 0 && (
          <React.Fragment>
            <span className="shrink-0 font-mono text-[8.5px] text-neutral-400 pr-0.5">
              最近
            </span>
            {recentColors.slice(0, 5).map((hex) => {
              const sel = hex.toLowerCase() === selectedHex.toLowerCase();
              return (
                <button
                  key={'r-' + hex}
                  type="button"
                  onClick={() => onSelect(hex)}
                  title={formatColorShort(hex)}
                  className={
                    'shrink-0 h-6 w-6 border ' +
                    (sel
                      ? 'border-neutral-950 ring-1 ring-neutral-950'
                      : 'border-neutral-300')
                  }
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <span
              className="shrink-0 w-px h-4 bg-neutral-200 mx-0.5"
              aria-hidden="true"
            />
          </React.Fragment>
        )}
        <span className="shrink-0 font-mono text-[8.5px] text-neutral-400 pr-0.5">
          定番
        </span>
        {QUICK_CLASSIC_HEXES.map((item) => {
          const sel = item.hex.toLowerCase() === selectedHex.toLowerCase();
          return (
            <button
              key={'q-' + item.hex}
              type="button"
              onClick={() => onSelect(item.hex)}
              className={
                'shrink-0 flex items-center gap-1 border px-1.5 py-0.5 text-[9.5px] ' +
                (sel
                  ? 'border-neutral-950 bg-neutral-950 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700')
              }
            >
              <span
                className="h-2.5 w-2.5 border border-black/15"
                style={{ backgroundColor: item.hex }}
              />
              <span>{item.label}</span>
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

      <div
        className={
          compact ? 'pr-0.5' : 'max-h-[260px] overflow-y-auto pr-1 scrollbar-thin'
        }
      >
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
                    (sel
                      ? 'border-neutral-950 ring-1 ring-neutral-950'
                      : 'border-neutral-200 hover:border-neutral-500')
                  }
                >
                  <div
                    className="h-7 w-full border-b border-neutral-200/70"
                    style={{ backgroundColor: col.hex }}
                  />
                  <div className="px-1 py-1 flex items-center justify-between gap-0.5">
                    <span className="text-[8.5px] leading-none text-neutral-700 truncate">
                      {col.name.split(' ')[0]}
                    </span>
                    {sel && (
                      <span className="h-1.5 w-1.5 rounded-full bg-neutral-950 shrink-0" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-5 text-center text-[11px] text-neutral-400">
            一致する色が見つかりませんでした。
          </p>
        )}
      </div>
    </div>
  );
}

export default function HaneriPage() {
  const [pattern, setPattern] = useState<SharedPatternState>({
    ...DEFAULT_PATTERN_STATE,
  });
  const [layers, setLayers] = useState<HaneriLayerSpec[]>(() =>
    cloneLayers(INITIAL_HANERI_LAYERS)
  );
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [mobileTab, setMobileTab] = useState<MobileTabId>('pattern');
  const [mobilePreviewMode, setMobilePreviewMode] = useState<'auto' | 'large'>(
    'auto'
  );
  const [mobileCompactPreview, setMobileCompactPreview] =
    useState<boolean>(false);

  const [debugAllowed, setDebugAllowed] = useState<boolean>(false);
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [activeLayerId, setActiveLayerId] = useState<HaneriLayerId>('haneri02');
  const [isolateActive, setIsolateActive] = useState<boolean>(false);
  const [isPrintMode, setIsPrintMode] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // 落款プレート刻印設定（顧客UI＋工場PC ?print=1 共通）
  const [stampEnabled, setStampEnabled] = useState<boolean>(true);
  const [stampTheme, setStampTheme] = useState<PrintStampTheme>('light');
  const [stampPosition, setStampPosition] =
    useState<PrintStampPosition>('bottom');
  const [formalSerial, setFormalSerial] = useState<string>('');
  const [prodYearMonth, setProdYearMonth] = useState<string>('');
  const [stampPreviewUrl, setStampPreviewUrl] = useState<string | null>(null);
  const [printStampPreviewUrl, setPrintStampPreviewUrl] = useState<
    string | null
  >(null);

  const [openPaletteFor, setOpenPaletteFor] = useState<'bg' | 'pattern'>('bg');
  const [desktopPaletteOpen, setDesktopPaletteOpen] = useState<boolean>(false);
  const [colorQuery, setColorQuery] = useState<string>('');
  const [colorFamily, setColorFamily] = useState<ColorFamily>('all');
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);

  const [title, setTitle] = useState<string>(DEFAULT_HANERI_TITLE);
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [batchSchedule, setBatchSchedule] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );
  const [copyIdFeedback, setCopyIdFeedback] = useState<
    'idle' | 'copied' | 'error'
  >('idle');
  const [copyLayerFeedback, setCopyLayerFeedback] = useState<
    'idle' | 'copied' | 'error'
  >('idle');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [printMessage, setPrintMessage] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] =
    useState<SubmitIroLabOrderResult | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const idCopyTimerRef = useRef<number | null>(null);
  const layerCopyTimerRef = useRef<number | null>(null);
  const blurTimerRef = useRef<number | null>(null);
  const printDims = useMemo(() => getPrintDimensions('haneri'), []);
  const haneriSpec = IRO_LAB_ITEM_SPECS.haneri;

  const markImageFailed = useCallback((src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);

  // 初回マウント：デザインID採番・発送枠計算・URLパラメータ（?debug=1 / ?print=1&spec=...）・共有柄復元
  useEffect(() => {
    setSerialNumber(generateDesignId('haneri'));
    setBatchSchedule(resolveOrderBatchSchedule(new Date(), 'haneri'));
    setRecentColors(loadRecentColors());

    const clearAllTimers = () => {
      if (copyTimerRef.current !== null)
        window.clearTimeout(copyTimerRef.current);
      if (idCopyTimerRef.current !== null)
        window.clearTimeout(idCopyTimerRef.current);
      if (layerCopyTimerRef.current !== null)
        window.clearTimeout(layerCopyTimerRef.current);
      if (blurTimerRef.current !== null)
        window.clearTimeout(blurTimerRef.current);
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const dbg = params.get('debug') === '1' || params.get('adjust') === '1';
      setDebugAllowed(dbg);
      if (dbg) setShowAdjustPanel(true);

      const printFlag = params.get('print') === '1';
      const specParam = params.get('spec');
      if (specParam) {
        const decoded = decodeSpecToken(specParam);
        if (decoded) {
          setPattern(decoded.p);
          if (decoded.t) setTitle(decoded.t);
          if (decoded.id) setSerialNumber(decoded.id);
          if (decoded.se !== undefined) setStampEnabled(decoded.se === 1);
          if (decoded.st) setStampTheme(decoded.st);
          if (decoded.sp) setStampPosition(decoded.sp);
          if (decoded.fs) setFormalSerial(decoded.fs);
          if (decoded.ym) setProdYearMonth(decoded.ym);
          setIsPrintMode(printFlag);
          return clearAllTimers;
        }
      }
      if (printFlag) setIsPrintMode(true);

      if (isPatternSyncEnabled()) {
        const shared = loadSharedPattern();
        if (shared && shared.sourceItem !== 'haneri') {
          setPattern(sanitizeSharedState(shared, DEFAULT_PATTERN_STATE));
          setSyncNotice('他アイテムの柄を引き継ぎました');
        }
      }
    }
    return clearAllTimers;
  }, []);

  const patternOutput = useMemo(
    () => buildHaneriPatternOutput(pattern),
    [pattern]
  );

  const missingImages = useMemo(
    () => layers.map((l) => l.src).filter((src) => Boolean(failedSrcs[src])),
    [layers, failedSrcs]
  );

  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle = title.trim() || DEFAULT_HANERI_TITLE;
  const effectivePaletteTarget: 'bg' | 'pattern' =
    pattern.patternType === 'plain' ? 'bg' : openPaletteFor;
  const activeStageZoom =
    debugAllowed && showAdjustPanel ? 1 : PREVIEW_STAGE_ZOOM;

  // 原稿出力用（半衿用小ぶり 10.0×2.8cm・未入力時は誤印字防止のため日付省略）
  const stampOptionsForPrint = useMemo<PrintStampOptions>(
    () => ({
      enabled: stampEnabled,
      formalSerial: formalSerial.trim() || undefined,
      title: trimmedTitle,
      prodYearMonth: prodYearMonth.trim() || undefined,
      position: stampPosition,
      theme: stampTheme,
      widthCm: HANERI_STAMP_WIDTH_CM,
      heightCm: HANERI_STAMP_HEIGHT_CM,
      marginEndCm: HANERI_STAMP_MARGIN_END_CM,
    }),
    [
      stampEnabled,
      formalSerial,
      trimmedTitle,
      prodYearMonth,
      stampPosition,
      stampTheme,
    ]
  );

  // 顧客画面見本用（未入力の番号・年月は仮見本を表示して完成イメージを伝える）
  const stampOptionsForPreview = useMemo<PrintStampOptions>(
    () => ({
      enabled: stampEnabled,
      formalSerial: formalSerial.trim() || SAMPLE_FORMAL_SERIAL,
      title: trimmedTitle,
      prodYearMonth: prodYearMonth.trim() || SAMPLE_PROD_YEAR_MONTH,
      position: stampPosition,
      theme: stampTheme,
      widthCm: HANERI_STAMP_WIDTH_CM,
      heightCm: HANERI_STAMP_HEIGHT_CM,
      marginEndCm: HANERI_STAMP_MARGIN_END_CM,
    }),
    [
      stampEnabled,
      formalSerial,
      trimmedTitle,
      prodYearMonth,
      stampPosition,
      stampTheme,
    ]
  );

  useEffect(() => {
    if (!stampEnabled) {
      setStampPreviewUrl(null);
      return;
    }
    const url = renderPrintStampPreviewDataUrl({
      itemId: 'haneri',
      serialNumber: serialNumber || 'IRO-HN',
      targetBandBgColor: pattern.bgColor,
      stamp: stampOptionsForPreview,
      previewDpi: 150,
    });
    setStampPreviewUrl(url);
  }, [stampEnabled, serialNumber, pattern.bgColor, stampOptionsForPreview]);

  useEffect(() => {
    if (!isPrintMode || !stampEnabled) {
      setPrintStampPreviewUrl(null);
      return;
    }
    const url = renderPrintStampPreviewDataUrl({
      itemId: 'haneri',
      serialNumber: serialNumber || 'IRO-HN',
      targetBandBgColor: pattern.bgColor,
      stamp: stampOptionsForPrint,
      previewDpi: 120,
    });
    setPrintStampPreviewUrl(url);
  }, [
    isPrintMode,
    stampEnabled,
    serialNumber,
    pattern.bgColor,
    stampOptionsForPrint,
  ]);

  // タブに応じてスマホ時のプレビュー高さを調整し、操作エリアの狭さを解消
  const mobilePreviewWrapClass =
    mobilePreviewMode === 'large'
      ? 'w-full aspect-square'
      : mobileTab === 'color'
        ? 'w-full h-[30dvh]'
        : mobileTab === 'pattern'
          ? 'w-full h-[35dvh]'
          : mobileTab === 'order'
            ? 'w-full h-[27dvh]'
            : 'w-full aspect-square max-h-[48dvh]';

  const buildSpecToken = useCallback(
    (idOverride?: string): string => {
      return encodeSpecToken({
        p: pattern,
        t: trimmedTitle,
        id: idOverride || serialNumber || 'IRO-HN',
        se: stampEnabled ? 1 : 0,
        st: stampTheme,
        sp: stampPosition,
        fs: formalSerial.trim() || undefined,
        ym: prodYearMonth.trim() || undefined,
      });
    },
    [
      pattern,
      trimmedTitle,
      serialNumber,
      stampEnabled,
      stampTheme,
      stampPosition,
      formalSerial,
      prodYearMonth,
    ]
  );

  const buildSpecUrl = useCallback(
    (idOverride?: string): string => {
      const token = buildSpecToken(idOverride);
      return buildFactoryPrintUrl('haneri', token);
    },
    [buildSpecToken]
  );

  const hankoSummaryText = useMemo(() => {
    if (!stampEnabled) return '落款プレート刻印なし（全面柄）';
    return (
      trimmedTitle +
      ' / ' +
      STAMP_POSITION_LABELS[stampPosition] +
      '・' +
      STAMP_THEME_LABELS[stampTheme]
    );
  }, [stampEnabled, trimmedTitle, stampPosition, stampTheme]);

  const stampSummaryLine = useMemo(() => {
    if (!stampEnabled) return '落款プレート刻印: なし';
    const parts = [
      STAMP_THEME_LABELS[stampTheme],
      STAMP_POSITION_LABELS[stampPosition] +
        '・端から' +
        HANERI_STAMP_MARGIN_END_CM.toFixed(1) +
        'cm内側',
      HANERI_STAMP_WIDTH_CM.toFixed(1) +
        '×' +
        HANERI_STAMP_HEIGHT_CM.toFixed(1) +
        'cm',
    ];
    if (formalSerial.trim()) parts.push('正式シリアル ' + formalSerial.trim());
    if (prodYearMonth.trim()) parts.push('製作年月 ' + prodYearMonth.trim());
    return '落款プレート刻印: あり（無料 / ' + parts.join(' / ') + '）';
  }, [
    stampEnabled,
    stampTheme,
    stampPosition,
    formalSerial,
    prodYearMonth,
  ]);

  const fullSpecSummary = useMemo(() => {
    const lines = [
      'アイテム: ' + haneriSpec.fullLabel,
      '販売価格: ' + haneriSpec.priceTaxIncluded,
      '原稿サイズ: ' +
        String(printDims.widthCm) +
        ' × ' +
        String(printDims.heightCm) +
        ' cm（縦長 / ' +
        String(printDims.dpi) +
        'dpi: ' +
        String(printDims.widthPx) +
        ' × ' +
        String(printDims.heightPx) +
        ' px）',
      patternOutput.specSummary,
      stampSummaryLine,
    ];
    if (memo.trim()) lines.push('メモ: ' + memo.trim());
    return lines.join('\n');
  }, [
    haneriSpec.fullLabel,
    haneriSpec.priceTaxIncluded,
    printDims,
    patternOutput,
    stampSummaryLine,
    memo,
  ]);

  const publishShared = (next: SharedPatternState) => {
    if (isPatternSyncEnabled()) {
      saveSharedPattern(next, 'haneri');
    }
  };

  const handleUpdatePattern = (
    updater: (prev: SharedPatternState) => SharedPatternState
  ) => {
    setSyncNotice(null);
    setSubmitResult(null);
    setPattern((prev) => {
      const next = updater(prev);
      publishShared(next);
      return next;
    });
  };

  const handleSelectColor = (hex: string) => {
    setRecentColors(pushRecentColor(hex));
    handleUpdatePattern((p) =>
      effectivePaletteTarget === 'bg'
        ? { ...p, bgColor: hex }
        : { ...p, patternColor: hex }
    );
  };

  const handleApplyPreset = (preset: HaneriPreset) => {
    const next = { ...preset.pattern };
    setPattern(next);
    if (next.patternType === 'plain') setOpenPaletteFor('bg');
    setSyncNotice(null);
    setSubmitResult(null);
    setSubmitError(null);
    publishShared(next);
  };

  const handleShuffleAll = () => {
    const pool: SharedPatternType[] = [
      'plain',
      'stripe',
      'dot',
      'grid',
      'gingham',
      'checker',
      'houndstooth',
    ];
    const houndPool = [1.0, 1.6, 2.5, 3.5, 5.0, 8.0];
    const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
    const hexes = pickRandomDistinctHexes(2);
    const pt = pool[randomInt(0, pool.length - 1)];
    const mm =
      pt === 'dot'
        ? randomInt(2, 6)
        : pt === 'houndstooth'
          ? houndPool[randomInt(0, houndPool.length - 1)]
          : pt === 'checker'
            ? randomInt(3, 10)
            : randomInt(2, 10);
    const next: SharedPatternState = {
      patternType: pt,
      stripeDir: dirs[randomInt(0, dirs.length - 1)],
      dotLayout: randomInt(0, 1) === 0 ? 'staggered' : 'grid',
      bgColor: hexes[0],
      patternColor: hexes[1],
      primaryMm: mm,
      secondaryMm: randomInt(4, 12),
    };
    setPattern(next);
    if (next.patternType === 'plain') setOpenPaletteFor('bg');
    setSyncNotice(null);
    setSubmitResult(null);
    publishShared(next);
  };

  const handleShuffleColors = () => {
    const hexes = pickRandomDistinctHexes(2);
    handleUpdatePattern((prev) => ({
      ...prev,
      bgColor: hexes[0],
      patternColor: hexes[1],
    }));
  };

  const handleUpdateLayerField = useCallback(
    (
      id: HaneriLayerId,
      field: 'rot' | 'scale' | 'shiftX' | 'shiftY',
      value: number
    ) => {
      setLayers((prev) =>
        prev.map((layer) =>
          layer.id === id ? { ...layer, [field]: value } : layer
        )
      );
    },
    []
  );

  const handleApplyTestStripe = () => {
    setPattern({
      patternType: 'stripe',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#17161a',
      primaryMm: 3,
      secondaryMm: 5,
    });
  };

  const handleCopyLayerCode = async () => {
    try {
      await navigator.clipboard.writeText(formatLayersAsCode(layers));
      setCopyLayerFeedback('copied');
    } catch {
      setCopyLayerFeedback('error');
    }
    if (layerCopyTimerRef.current !== null)
      window.clearTimeout(layerCopyTimerRef.current);
    layerCopyTimerRef.current = window.setTimeout(
      () => setCopyLayerFeedback('idle'),
      2500
    );
  };

  const handleCopyDesignId = async (idToCopy: string) => {
    try {
      await navigator.clipboard.writeText(idToCopy);
      setCopyIdFeedback('copied');
    } catch {
      setCopyIdFeedback('error');
    }
    if (idCopyTimerRef.current !== null)
      window.clearTimeout(idCopyTimerRef.current);
    idCopyTimerRef.current = window.setTimeout(
      () => setCopyIdFeedback('idle'),
      2500
    );
  };

  const handleCopySpec = async () => {
    const currentId = serialNumber || generateDesignId('haneri');
    const text = [
      'デザインID: ' + currentId,
      '品名: ' + trimmedTitle,
      fullSpecSummary,
      'プリント出力URL（PC用）: ' + buildSpecUrl(currentId),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback('copied');
    } catch {
      setCopyFeedback('error');
    }
    if (copyTimerRef.current !== null)
      window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyFeedback('idle'), 2500);
  };

  const handleDownloadPreviewPng = async () => {
    setIsExporting(true);
    setSubmitError(null);
    try {
      const url = await renderHaneriCompositePngDataUrl({
        layers,
        patternType: pattern.patternType,
        patternOutput,
        shadingOpacity,
        maxSize: 1200,
        zoomCrop: true,
      });
      const link = document.createElement('a');
      link.href = url;
      link.download = (serialNumber || 'IRO-HN') + '_preview.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e: unknown) {
      setSubmitError(
        e instanceof Error ? e.message : '画像の保存に失敗しました。'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPrintPng = async () => {
    setIsPrinting(true);
    setPrintMessage(null);
    try {
      const d = await exportSinglePrintPng({
        itemId: 'haneri',
        pattern,
        serialNumber: serialNumber || 'IRO-HN',
        stamp: stampOptionsForPrint,
      });
      const stampNote = stampEnabled
        ? ' ／ 刻印: ' +
          (formalSerial.trim() || serialNumber || 'IRO-HN') +
          (prodYearMonth.trim() ? '・' + prodYearMonth.trim() : '・日付なし')
        : ' ／ 刻印なし';
      setPrintMessage({
        kind: 'ok',
        text:
          '原寸PNGを書き出しました（' +
          String(d.widthPx) +
          '×' +
          String(d.heightPx) +
          'px / ' +
          String(d.dpi) +
          'dpi' +
          stampNote +
          '）',
      });
    } catch (e: unknown) {
      setPrintMessage({
        kind: 'err',
        text:
          e instanceof Error
            ? e.message
            : '原寸PNGの出力に失敗しました。PCブラウザまたはSVGをお試しください。',
      });
    } finally {
      setIsPrinting(false);
    }
  };

  const handleExportPrintSvg = () => {
    try {
      const d = exportSinglePrintSvg({
        itemId: 'haneri',
        pattern,
        serialNumber: serialNumber || 'IRO-HN',
        stamp: stampOptionsForPrint,
      });
      const stampNote = stampEnabled
        ? ' ／ 刻印あり（本番はフォント差の起きないPNG推奨）'
        : ' ／ 刻印なし';
      setPrintMessage({
        kind: 'ok',
        text:
          '原寸SVGを書き出しました（' +
          String(d.widthCm) +
          '×' +
          String(d.heightCm) +
          'cm' +
          stampNote +
          '）',
      });
    } catch (e: unknown) {
      setPrintMessage({
        kind: 'err',
        text:
          e instanceof Error ? e.message : '原寸SVGの出力に失敗しました。',
      });
    }
  };

  const handleSubmitOrder = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitResult(null);

    let flatCanvas: HTMLCanvasElement | null = null;
    try {
      const currentId = generateDesignId('haneri');
      setSerialNumber(currentId);

      const resolvedBatch = resolveOrderBatchSchedule(new Date(), 'haneri');
      setBatchSchedule(resolvedBatch);

      // 1. 立体プレビュー・展開図・落款見本を生成して確認シートPNGを作成
      const previewDataUrl = await renderHaneriCompositePngDataUrl({
        layers,
        patternType: pattern.patternType,
        patternOutput,
        shadingOpacity,
        maxSize: 900,
        zoomCrop: true,
      });
      const previewImg = await loadImageElement(previewDataUrl);

      flatCanvas = await renderHaneriFlatCanvas({
        patternType: pattern.patternType,
        patternOutput,
        widthCm: printDims.widthCm,
        heightCm: printDims.heightCm,
        stampEnabled,
        stampPosition,
        stampTheme,
      });

      let hankoImg: HTMLImageElement | null = null;
      if (stampEnabled) {
        const hankoUrl = renderPrintStampPreviewDataUrl({
          itemId: 'haneri',
          serialNumber: currentId,
          targetBandBgColor: pattern.bgColor,
          stamp: stampOptionsForPreview,
          previewDpi: 150,
        });
        if (hankoUrl) {
          hankoImg = await loadImageElement(hankoUrl);
        }
      }

      const specLines: ConfirmSheetSpecLine[] = [
        { label: '柄種', value: patternOutput.patternLabel },
        { label: '地色', value: formatColorSpec(pattern.bgColor) },
      ];
      if (pattern.patternType !== 'plain') {
        specLines.push({
          label: '柄色',
          value: formatColorSpec(pattern.patternColor),
        });
        specLines.push({
          label: '1リピート',
          value: fmtMm(patternOutput.tileSizeMm) + 'mm角',
        });
      }
      specLines.push({
        label: '落款位置',
        value: stampEnabled
          ? STAMP_POSITION_LABELS[stampPosition] +
            '（' +
            STAMP_THEME_LABELS[stampTheme] +
            ' / ' +
            HANERI_STAMP_WIDTH_CM.toFixed(1) +
            '×' +
            HANERI_STAMP_HEIGHT_CM.toFixed(1) +
            'cm）'
          : 'なし',
      });
      specLines.push({
        label: '原稿解像度',
        value:
          String(printDims.widthPx) +
          '×' +
          String(printDims.heightPx) +
          'px（' +
          String(printDims.dpi) +
          'dpi）',
      });

      const dimensionsLabel =
        String(printDims.widthCm) + '×' + String(printDims.heightCm) + 'cm';

      const sheet = await buildConfirmSheetImage({
        itemType: 'haneri',
        designId: currentId,
        title: trimmedTitle,
        layoutLabel: patternOutput.patternLabel + '（全面同柄）',
        dimensions: dimensionsLabel,
        priceTaxIncluded: haneriSpec.priceTaxIncluded,
        hankoText: hankoSummaryText,
        batchSchedule: resolvedBatch,
        specLines,
        previewSource: previewImg,
        previewCaption: '着用イメージ（半衿・見え方はイメージです）',
        flatSource: flatCanvas,
        flatCaption: '展開図（' + dimensionsLabel + ' 平面イメージ）',
        hankoSource: hankoImg,
        hankoCaption: stampEnabled
          ? '落款プレート見本（' +
            HANERI_STAMP_WIDTH_CM.toFixed(1) +
            '×' +
            HANERI_STAMP_HEIGHT_CM.toFixed(1) +
            'cm／端から' +
            HANERI_STAMP_MARGIN_END_CM.toFixed(1) +
            'cm内側）'
          : '落款プレート刻印なし（全面柄）',
        note: memo.trim() || undefined,
      });

      // 2. 工場PC復元用 spec トークン＆MakeShop URL解決
      const specToken = buildSpecToken(currentId);
      const printUrl = buildFactoryPrintUrl('haneri', specToken);
      const makeshopBaseUrl =
        getMakeshopProductBaseUrl('haneri') || MAKESHOP_HANERI_FALLBACK_URL;

      // 3. Vercel Blob 保存 ＋ 工房通知メール送信 ＋ MakeShop遷移URL生成
      const res = await submitIroLabOrder({
        itemType: 'haneri',
        title: trimmedTitle,
        designId: currentId,
        sheetBlob: sheet.blob,
        specParam: specToken,
        printUrl,
        specSummary: fullSpecSummary,
        layoutLabel: patternOutput.patternLabel + '（全面同柄）',
        dimensions: dimensionsLabel,
        priceTaxIncluded: haneriSpec.priceTaxIncluded,
        hankoText: hankoSummaryText,
        note: memo.trim() || undefined,
        details: {
          柄種: patternOutput.patternLabel,
          地色: formatColorShort(pattern.bgColor),
          柄色:
            pattern.patternType === 'plain'
              ? 'なし（無地）'
              : formatColorShort(pattern.patternColor),
          落款刻印: stampEnabled
            ? STAMP_POSITION_LABELS[stampPosition] +
              ' / ' +
              STAMP_THEME_LABELS[stampTheme] +
              ' (' +
              HANERI_STAMP_WIDTH_CM.toFixed(1) +
              '×' +
              HANERI_STAMP_HEIGHT_CM.toFixed(1) +
              'cm)'
            : 'なし',
        },
        makeshopBaseUrl,
        requireEmailSuccess: true,
      });

      // 4. 名入れ欄への貼り付け用にデザインIDをクリップボードへ自動コピー
      try {
        await navigator.clipboard.writeText(res.designId);
        setCopyIdFeedback('copied');
        if (idCopyTimerRef.current !== null)
          window.clearTimeout(idCopyTimerRef.current);
        idCopyTimerRef.current = window.setTimeout(
          () => setCopyIdFeedback('idle'),
          4000
        );
      } catch {
        // モバイルブラウザ等で自動コピー不可時はボタンから手動コピー
      }

      setSubmitResult(res);
    } catch (e: unknown) {
      setSubmitError(
        e instanceof Error
          ? e.message
          : 'データ送信処理に失敗しました。時間をおいてもう一度お試しください。'
      );
    } finally {
      if (flatCanvas) {
        flatCanvas.width = 0;
        flatCanvas.height = 0;
      }
      setIsSubmitting(false);
    }
  };

  const handleInputFocus = () => {
    if (blurTimerRef.current !== null)
      window.clearTimeout(blurTimerRef.current);
    setMobileCompactPreview(true);
  };
  const handleInputBlur = () => {
    blurTimerRef.current = window.setTimeout(
      () => setMobileCompactPreview(false),
      180
    );
  };

  const renderPresetsBlock = (compact: boolean) => (
    <div
      className={
        compact
          ? 'space-y-2'
          : 'bg-white border border-neutral-200 px-4 py-3 space-y-2'
      }
    >
      <div className="flex justify-between items-baseline">
        <span className="text-[10.5px] font-medium text-neutral-700">
          おすすめ配色・柄
        </span>
        <span className="font-mono text-[9px] text-neutral-400">PRESETS</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {HANERI_PRESETS.map((pr) => (
          <button
            key={pr.id}
            type="button"
            onClick={() => handleApplyPreset(pr)}
            className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 hover:border-neutral-950 transition-colors"
          >
            <span className="flex shrink-0 border border-black/15">
              <span
                className="h-2.5 w-2.5"
                style={{ backgroundColor: pr.swatchA }}
              />
              {pr.swatchA.toLowerCase() !== pr.swatchB.toLowerCase() && (
                <span
                  className="h-2.5 w-2.5"
                  style={{ backgroundColor: pr.swatchB }}
                />
              )}
            </span>
            <span>{pr.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const renderPatternChoices = () => (
    <div className="space-y-2.5">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <span className="text-[11px] font-medium text-neutral-900">
          柄を選ぶ（無地＋幾何学6種）
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={handleShuffleColors}
            className="font-mono text-[9.5px] border border-neutral-200 bg-white px-2 py-0.5 text-neutral-700 hover:border-neutral-950"
          >
            色のみ
          </button>
          <button
            type="button"
            onClick={handleShuffleAll}
            className="font-mono text-[9.5px] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white hover:bg-neutral-800"
          >
            SHUFFLE
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {PATTERN_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={pattern.patternType === opt.value}
            onClick={() => {
              handleUpdatePattern((p) => {
                let nextMm = p.primaryMm;
                if (
                  opt.value === 'houndstooth' &&
                  p.patternType !== 'houndstooth'
                ) {
                  nextMm = HANERI_DEFAULT_HOUNDSTOOTH_MM;
                } else if (opt.value !== 'houndstooth' && p.primaryMm < 1) {
                  nextMm = 4;
                }
                return { ...p, patternType: opt.value, primaryMm: nextMm };
              });
              if (opt.value === 'plain') setOpenPaletteFor('bg');
            }}
            className={
              'flex flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] border transition-colors ' +
              (pattern.patternType === opt.value
                ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
            }
          >
            <PatternGlyph type={opt.value} />
            <span className="leading-none whitespace-nowrap">{opt.label}</span>
          </button>
        ))}
      </div>

      {pattern.patternType === 'stripe' && (
        <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
          {(
            [
              { value: 'vertical', label: '縦縞（衿なり）' },
              { value: 'horizontal', label: '横縞（幅）' },
              { value: 'diagonal', label: '斜め' },
            ] as const
          ).map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() =>
                handleUpdatePattern((p) => ({ ...p, stripeDir: d.value }))
              }
              className={
                'flex-1 py-1.5 text-[10.5px] ' +
                (pattern.stripeDir === d.value
                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                  : 'text-neutral-500 hover:text-neutral-900')
              }
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      {pattern.patternType === 'dot' && (
        <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
          {(
            [
              { value: 'staggered', label: '千鳥（互い違い）' },
              { value: 'grid', label: '正方格子' },
            ] as const
          ).map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() =>
                handleUpdatePattern((p) => ({ ...p, dotLayout: l.value }))
              }
              className={
                'flex-1 py-1.5 text-[10.5px] ' +
                (pattern.dotLayout === l.value
                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                  : 'text-neutral-500 hover:text-neutral-900')
              }
            >
              {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const renderSizeControls = () => {
    if (pattern.patternType === 'plain') return null;
    const isHoundstooth = pattern.patternType === 'houndstooth';
    const isChecker = pattern.patternType === 'checker';

    return (
      <div className="space-y-3 border-t border-neutral-200 pt-3">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">
            寸法（mm目安）
          </span>
          <span className="font-mono text-[9.5px] text-neutral-500 tabular-nums">
            REPEAT {fmtMm(patternOutput.tileSizeMm)}mm
          </span>
        </div>

        {isHoundstooth ? (
          <HoundstoothScaleSlider
            value={pattern.primaryMm}
            onChange={(v) =>
              handleUpdatePattern((p) => ({ ...p, primaryMm: v }))
            }
          />
        ) : (
          <React.Fragment>
            <StepperSlider
              label={
                pattern.patternType === 'dot'
                  ? '水玉の直径'
                  : isChecker
                    ? '1マスの大きさ'
                    : '線の太さ'
              }
              value={pattern.primaryMm}
              unit={pattern.patternType === 'dot' ? '×2' : ''}
              min={1}
              max={
                pattern.patternType === 'dot'
                  ? 30
                  : isChecker
                    ? 60
                    : 40
              }
              step={isChecker ? 0.5 : 1}
              onChange={(v) =>
                handleUpdatePattern((p) => ({ ...p, primaryMm: v }))
              }
            />

            {!isChecker && (
              <StepperSlider
                label="間隔（余白）"
                value={pattern.secondaryMm}
                unit=""
                min={0}
                max={60}
                onChange={(v) =>
                  handleUpdatePattern((p) => ({ ...p, secondaryMm: v }))
                }
              />
            )}
          </React.Fragment>
        )}
      </div>
    );
  };

  const renderColorSection = (isMobile: boolean) => {
    const selectedHex =
      effectivePaletteTarget === 'bg' ? pattern.bgColor : pattern.patternColor;
    const isPaletteVisible = isMobile ? true : desktopPaletteOpen;

    const swatchBtn = (target: 'bg' | 'pattern', hex: string, sub: string) => {
      const active = isPaletteVisible && effectivePaletteTarget === target;
      return (
        <button
          type="button"
          onClick={() => {
            setOpenPaletteFor(target);
            if (!isMobile) {
              setDesktopPaletteOpen((prev) =>
                effectivePaletteTarget === target ? !prev : true
              );
            }
          }}
          className={
            'flex flex-col border text-left overflow-hidden ' +
            (active
              ? 'border-neutral-950 ring-1 ring-neutral-950'
              : 'border-neutral-200 hover:border-neutral-400')
          }
        >
          <div
            className={
              'h-7 w-full border-b ' +
              (isLightColor(hex) ? 'border-neutral-200' : 'border-neutral-200/80')
            }
            style={{ backgroundColor: hex }}
          />
          <div className="px-2 py-1 bg-white flex items-baseline justify-between gap-1">
            <div className="min-w-0">
              <div className="font-mono text-[8px] text-neutral-400">{sub}</div>
              <div className="text-[10.5px] font-medium text-neutral-950 truncate">
                {formatColorShort(hex)}
              </div>
            </div>
            <span className="font-mono text-[8.5px] text-neutral-400 shrink-0 hidden sm:inline">
              {hex.toUpperCase()}
            </span>
          </div>
        </button>
      );
    };

    return (
      <div className="space-y-2.5">
        <div className="flex justify-between items-baseline">
          <span className="text-[11px] font-medium text-neutral-900">
            色を選ぶ（伝統色 {TRADITIONAL_COLORS.length}色）
          </span>
          {pattern.patternType !== 'plain' && (
            <button
              type="button"
              onClick={() =>
                handleUpdatePattern((p) => ({
                  ...p,
                  bgColor: p.patternColor,
                  patternColor: p.bgColor,
                }))
              }
              className="font-mono text-[10px] text-neutral-600 hover:text-neutral-950"
            >
              ⇄ SWAP
            </button>
          )}
        </div>

        <div
          className={
            'grid gap-2 ' +
            (pattern.patternType === 'plain' ? 'grid-cols-1' : 'grid-cols-2')
          }
        >
          {swatchBtn(
            'bg',
            pattern.bgColor,
            pattern.patternType === 'plain' ? 'BASE / 無地' : 'GROUND / 地色'
          )}
          {pattern.patternType !== 'plain' &&
            swatchBtn('pattern', pattern.patternColor, 'MOTIF / 柄色')}
        </div>

        {isPaletteVisible && (
          <div
            className={
              isMobile
                ? 'space-y-2'
                : 'bg-neutral-50 border border-neutral-200 p-3 space-y-2'
            }
          >
            {!isMobile && (
              <div className="flex justify-between items-center">
                <span className="text-[10.5px] font-medium text-neutral-700">
                  {effectivePaletteTarget === 'bg'
                    ? '地色（連続で試せます）'
                    : '柄色（連続で試せます）'}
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
            <SpecimenColorGrid
              selectedHex={selectedHex}
              onSelect={handleSelectColor}
              query={colorQuery}
              onQueryChange={setColorQuery}
              family={colorFamily}
              onFamilyChange={setColorFamily}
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
        <span className="text-[11px] font-medium tracking-[0.06em] text-neutral-900">
          名づける・落款刻印・お仕立て
        </span>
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
          <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums">
            {serialNumber}
          </span>
        </div>
      </div>

      {/* 価格・月次締切＆発送枠サマリー */}
      <div className="border border-neutral-200 bg-white px-3 py-2.5 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-neutral-800">
            {haneriSpec.fullLabel}
          </span>
          <span className="text-[13px] font-semibold text-neutral-950 tabular-nums">
            {haneriSpec.priceTaxIncluded}
          </span>
        </div>
        {batchSchedule && (
          <p className="text-[10px] text-neutral-600 leading-relaxed">
            {batchSchedule}
          </p>
        )}
        <p className="text-[9.5px] text-neutral-500 leading-relaxed">
          ※受注生産のため、ご着用予定がお決まりの方は注文早めにお手続きください。
        </p>
      </div>

      <div>
        <label
          htmlFor={idPrefix + '-haneri-title'}
          className="block font-mono text-[9px] text-neutral-400 mb-1"
        >
          NAME / この配色の名前（落款プレートにも印字・自由に変更可）
        </label>
        <input
          id={idPrefix + '-haneri-title'}
          type="text"
          value={title}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onChange={(e) => {
            setTitle(e.target.value);
            setSubmitResult(null);
          }}
          placeholder="例：カスタム半衿（お好きな名前を入力できます）"
          className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium focus:border-neutral-950 focus:outline-none"
        />
      </div>

      {/* 落款プレート風シリアル刻印：あり／なし切替＆作品名リアルタイム見本 */}
      <div className="border border-neutral-200 bg-white p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-neutral-900">
              落款プレート刻印（無料）
            </div>
            <div className="text-[9.5px] text-neutral-500">
              着用時は隠れる端から {HANERI_STAMP_MARGIN_END_CM.toFixed(1)}cm 内側（
              {HANERI_STAMP_WIDTH_CM.toFixed(1)}×{HANERI_STAMP_HEIGHT_CM.toFixed(1)}cm）に印字
            </div>
          </div>
          <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200 shrink-0">
            <button
              type="button"
              aria-pressed={stampEnabled}
              onClick={() => {
                setStampEnabled(true);
                setSubmitResult(null);
              }}
              className={
                'px-2.5 py-1 text-[10px] ' +
                (stampEnabled
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-600 hover:text-neutral-950')
              }
            >
              刻印あり
            </button>
            <button
              type="button"
              aria-pressed={!stampEnabled}
              onClick={() => {
                setStampEnabled(false);
                setSubmitResult(null);
              }}
              className={
                'px-2.5 py-1 text-[10px] ' +
                (!stampEnabled
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-600 hover:text-neutral-950')
              }
            >
              なし
            </button>
          </div>
        </div>

        {stampEnabled ? (
          <React.Fragment>
            {/* リアルタイム落款プレート見本 */}
            <div
              className="border border-neutral-200 px-3 py-3 flex flex-col items-center justify-center gap-1.5"
              style={{ backgroundColor: pattern.bgColor }}
            >
              {stampPreviewUrl ? (
                <img
                  src={stampPreviewUrl}
                  alt="落款プレート刻印の仕上がり見本"
                  className="w-full max-w-[260px] h-auto block"
                />
              ) : (
                <div className="py-3 text-[10px] text-neutral-500">
                  見本を読み込み中...
                </div>
              )}
              <span className="px-1.5 py-0.5 text-[9px] font-mono bg-white/85 text-neutral-700">
                実寸 {HANERI_STAMP_WIDTH_CM.toFixed(1)} × {HANERI_STAMP_HEIGHT_CM.toFixed(1)} cm（半衿用・小ぶりサイズ）
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="block font-mono text-[8.5px] text-neutral-400">
                  PLATE COLOR / プレート配色
                </span>
                <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
                  {(['light', 'dark', 'auto'] as const).map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => {
                        setStampTheme(th);
                        setSubmitResult(null);
                      }}
                      className={
                        'flex-1 py-1 text-[9.5px] ' +
                        (stampTheme === th
                          ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                          : 'text-neutral-500 hover:text-neutral-900')
                      }
                    >
                      {th === 'light'
                        ? '白地×墨'
                        : th === 'dark'
                          ? '墨地×白'
                          : '自動'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block font-mono text-[8.5px] text-neutral-400">
                  POSITION / 配置する端
                </span>
                <div className="flex bg-neutral-100 p-0.5 border border-neutral-200">
                  {(['bottom', 'top'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        setStampPosition(pos);
                        setSubmitResult(null);
                      }}
                      className={
                        'flex-1 py-1 text-[9.5px] ' +
                        (stampPosition === pos
                          ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                          : 'text-neutral-500 hover:text-neutral-900')
                      }
                    >
                      {STAMP_POSITION_LABELS[pos]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="text-[9.5px] text-neutral-500 leading-relaxed">
              {formalSerial.trim() && prodYearMonth.trim()
                ? '入力中の正式シリアル・製作年月を反映しています。'
                : '※見本の番号（' +
                  SAMPLE_FORMAL_SERIAL +
                  '）と年月（' +
                  SAMPLE_PROD_YEAR_MONTH +
                  '）は仮表示です。締切後に正式な連番と製作年月を工房で刻印します。'}
            </p>
          </React.Fragment>
        ) : (
          <p className="text-[10px] text-neutral-500">
            刻印を入れず、全面に柄のみをプリントします。
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor={idPrefix + '-haneri-memo'}
          className="block font-mono text-[9px] text-neutral-400 mb-1"
        >
          NOTE / ご希望メモ（任意）
        </label>
        <textarea
          id={idPrefix + '-haneri-memo'}
          rows={2}
          value={memo}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onChange={(e) => {
            setMemo(e.target.value);
            setSubmitResult(null);
          }}
          placeholder="柄出しなどのご要望があればご記入ください"
          className="w-full border border-neutral-200 bg-white px-3 py-2 text-[12px] focus:border-neutral-950 focus:outline-none"
        />
      </div>

      {submitError && (
        <div className="border border-red-200 bg-white px-3 py-2 text-[11px] text-red-700">
          {submitError}
        </div>
      )}

      {submitResult && (
        <div className="border border-neutral-950 bg-white p-3.5 text-[11.5px] space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200">
            <span className="font-semibold text-neutral-950">
              工房へのデザインデータ送信が完了しました
            </span>
            <span className="font-mono text-[9.5px] text-neutral-500">
              STEP 2 / 3 完了
            </span>
          </div>

          <div className="bg-neutral-50 border border-neutral-200 p-2.5 space-y-1.5">
            <div className="font-mono text-[9px] text-neutral-500">
              DESIGN ID（MakeShop の名入れ欄へ貼り付けてください）
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-bold text-neutral-950 break-all">
                {submitResult.designId}
              </span>
              <button
                type="button"
                onClick={() => handleCopyDesignId(submitResult.designId)}
                className="shrink-0 border border-neutral-950 bg-white px-2.5 py-1 text-[10px] font-medium text-neutral-950 hover:bg-neutral-100"
              >
                {copyIdFeedback === 'copied'
                  ? 'コピー済み'
                  : copyIdFeedback === 'error'
                    ? 'コピー失敗'
                    : 'IDをコピー'}
              </button>
            </div>
          </div>

          <p className="text-[10.5px] text-neutral-600 leading-relaxed">
            下のボタンから MakeShop 商品ページを開き、<strong>「名入れ欄」</strong>
            に上記デザインIDを貼り付けて決済を完了してください。
            <br />
            発送枠目安：{submitResult.batchSchedule}
          </p>

          <div className="flex flex-col gap-2 pt-0.5">
            {submitResult.makeshopUrl && (
              <a
                href={submitResult.makeshopUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full block text-center bg-neutral-950 hover:bg-neutral-800 px-4 py-2.5 text-[12px] font-medium tracking-[0.06em] text-white"
              >
                MakeShop 購入ページへ進む →
              </a>
            )}
            <a
              href={submitResult.sheetImageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full block text-center border border-neutral-300 bg-white hover:border-neutral-950 px-3 py-1.5 text-[10.5px] text-neutral-700"
            >
              送信した確認シートPNGを見る
            </a>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleSubmitOrder}
        disabled={isSubmitting || missingImages.length > 0}
        className="w-full bg-neutral-950 py-3 px-4 text-center text-white hover:bg-neutral-800 disabled:opacity-50"
      >
        <span className="block text-[13px] font-medium tracking-[0.08em]">
          {isSubmitting
            ? '確認シート作成・工房へ送信中...'
            : 'この半衿で注文へ進む →'}
        </span>
        <span className="mt-0.5 block text-[10px] text-neutral-400">
          {haneriSpec.priceTaxIncluded}・確認シートを工房へ送信＆デザインID発行
        </span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopySpec}
          className="border border-neutral-300 bg-white py-2 text-[11px] hover:border-neutral-950"
        >
          {copyFeedback === 'copied'
            ? 'コピー完了'
            : copyFeedback === 'error'
              ? 'コピー失敗'
              : '仕様をコピー'}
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

      {/* 工場・PC向け 原寸プリント出力 */}
      <div className="border-t border-neutral-200 pt-3 space-y-2">
        <div className="flex justify-between items-baseline">
          <span className="font-mono text-[9.5px] text-neutral-500">
            PRINT DATA / {printDims.widthCm}×{printDims.heightCm}cm・
            {printDims.dpi}dpi 縦長
          </span>
          <span className="font-mono text-[9px] text-neutral-400 tabular-nums">
            {printDims.widthPx}×{printDims.heightPx}px
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportPrintPng}
            disabled={isPrinting}
            className="border border-neutral-950 bg-white py-2 text-[10.5px] font-medium text-neutral-950 hover:bg-neutral-50 disabled:opacity-40"
          >
            {isPrinting ? '出力中...' : '原寸PNG（PC推奨）'}
          </button>
          <button
            type="button"
            onClick={handleExportPrintSvg}
            className="border border-neutral-300 bg-white py-2 text-[10.5px] text-neutral-800 hover:border-neutral-950"
          >
            原寸SVG（軽量）
          </button>
        </div>
        {printMessage && (
          <p
            className={
              'text-[10.5px] ' +
              (printMessage.kind === 'ok' ? 'text-neutral-700' : 'text-red-700')
            }
          >
            {printMessage.text}
          </p>
        )}
      </div>

      <p className="text-[10px] text-neutral-400 leading-relaxed">
        ※画面上のプレビューは仕上がりイメージです。モニター環境や裁断・着付け位置により、実物の色味や柄の見え方が若干異なる場合があります。
      </p>
    </div>
  );

  const mobileTabs: Array<{ id: MobileTabId; label: string }> = [
    { id: 'preview', label: '見本' },
    { id: 'pattern', label: '柄・寸' },
    { id: 'color', label: '色' },
    { id: 'order', label: '注文' },
  ];

  return (
    <div className="h-[100dvh] overflow-hidden lg:h-auto lg:min-h-screen lg:overflow-visible bg-white lg:bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader
        subtitle={
          haneriSpec.fullLabel +
          ' × 伝統色' +
          String(TRADITIONAL_COLORS.length) +
          '色 × 幾何学7柄'
        }
      />

      {/* 工場PC用 ?print=1 出力バー（正式シリアル・製作年月・刻印切替・出力前プレビュー） */}
      {isPrintMode && (
        <div className="shrink-0 border-b border-neutral-950 bg-neutral-950 text-white px-4 py-3 text-[11px] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              プリント原稿出力モード：{printDims.widthCm}×{printDims.heightCm}cm /{' '}
              {printDims.dpi}dpi 縦長（{printDims.widthPx}×{printDims.heightPx}px）
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportPrintPng}
                disabled={isPrinting}
                className="bg-white text-neutral-950 px-3 py-1 font-medium disabled:opacity-50"
              >
                {isPrinting ? '出力中...' : '原寸PNG出力'}
              </button>
              <button
                type="button"
                onClick={handleExportPrintSvg}
                className="border border-white/60 px-3 py-1"
              >
                原寸SVG出力
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-white/20">
            <div className="space-y-1">
              <span className="block font-mono text-[9px] text-neutral-300">
                刻印（{HANERI_STAMP_WIDTH_CM.toFixed(1)}×{HANERI_STAMP_HEIGHT_CM.toFixed(1)}cm）
              </span>
              <div className="inline-flex border border-white/40">
                <button
                  type="button"
                  onClick={() => setStampEnabled(true)}
                  className={
                    'px-2.5 py-1 text-[10.5px] ' +
                    (stampEnabled
                      ? 'bg-white text-neutral-950 font-medium'
                      : 'text-white/80 hover:text-white')
                  }
                >
                  あり
                </button>
                <button
                  type="button"
                  onClick={() => setStampEnabled(false)}
                  className={
                    'px-2.5 py-1 text-[10.5px] ' +
                    (!stampEnabled
                      ? 'bg-white text-neutral-950 font-medium'
                      : 'text-white/80 hover:text-white')
                  }
                >
                  なし
                </button>
              </div>
            </div>

            {stampEnabled && (
              <React.Fragment>
                <div className="space-y-1">
                  <label
                    htmlFor="print-formal-serial"
                    className="block font-mono text-[9px] text-neutral-300"
                  >
                    正式シリアル番号（例：202701-001）
                  </label>
                  <input
                    id="print-formal-serial"
                    type="text"
                    value={formalSerial}
                    onChange={(e) => setFormalSerial(e.target.value)}
                    placeholder="202701-001"
                    className="w-40 bg-white text-neutral-950 px-2.5 py-1 text-[12px] font-mono border border-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="print-prod-ym"
                    className="block font-mono text-[9px] text-neutral-300"
                  >
                    製作年月（例：2027.02）
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="print-prod-ym"
                      type="text"
                      value={prodYearMonth}
                      onChange={(e) => setProdYearMonth(e.target.value)}
                      placeholder="2027.02"
                      className="w-24 bg-white text-neutral-950 px-2 py-1 text-[12px] font-mono border border-white focus:outline-none"
                    />
                    {STAMP_YM_QUICK_CHOICES.map((ym) => (
                      <button
                        key={ym}
                        type="button"
                        onClick={() => setProdYearMonth(ym)}
                        className={
                          'px-2 py-1 font-mono text-[10px] border ' +
                          (prodYearMonth === ym
                            ? 'bg-white text-neutral-950 border-white font-medium'
                            : 'border-white/40 text-white/80 hover:text-white')
                        }
                      >
                        {ym}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="print-stamp-title"
                    className="block font-mono text-[9px] text-neutral-300"
                  >
                    作品名（修正可）
                  </label>
                  <input
                    id="print-stamp-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={DEFAULT_HANERI_TITLE}
                    className="w-44 bg-white text-neutral-950 px-2.5 py-1 text-[12px] border border-white focus:outline-none"
                  />
                </div>

                {printStampPreviewUrl && (
                  <div className="bg-white/10 p-1.5 border border-white/25">
                    <img
                      src={printStampPreviewUrl}
                      alt="出力される落款プレート確認"
                      className="h-11 w-auto block"
                    />
                  </div>
                )}

                <div className="text-[10px] text-neutral-300 space-y-0.5">
                  {!formalSerial.trim() && (
                    <div>※番号未入力時は仮ID（{serialNumber || 'IRO-HN'}）を刻印</div>
                  )}
                  {!prodYearMonth.trim() && (
                    <div>※年月未入力時は日付を印字しません（誤印字防止）</div>
                  )}
                </div>
              </React.Fragment>
            )}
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
          <div className="bg-white lg:border lg:border-neutral-200 overflow-hidden">
            {/* PC専用トップバー */}
            <div className="hidden lg:flex px-4 py-2.5 border-b border-neutral-200 items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2.5">
                <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.06em] bg-neutral-950 text-white">
                  半衿
                </span>
                <span className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-400">
                  {printDims.widthCm} × {printDims.heightCm} cm /{' '}
                  {patternOutput.patternLabel}
                </span>
              </div>
              <div className="flex items-center gap-3">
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
                        (shadingMode === o.id
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600')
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

            {/* プレビュー枠（スマホではタブに応じて高さを自動調整） */}
            <div
              className={
                'relative bg-white p-0 overflow-hidden transition-all duration-150 lg:w-full lg:h-auto lg:max-h-none lg:aspect-square ' +
                mobilePreviewWrapClass
              }
            >
              <HaneriPreviewStage
                layers={layers}
                patternType={pattern.patternType}
                patternOutput={patternOutput}
                shadingOpacity={shadingOpacity}
                isolateLayerId={
                  debugAllowed && showAdjustPanel && isolateActive
                    ? activeLayerId
                    : null
                }
                zoomFactor={activeStageZoom}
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
                  {patternOutput.patternLabel} /{' '}
                  {formatColorShort(pattern.bgColor)}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setMobilePreviewMode((m) =>
                      m === 'auto' ? 'large' : 'auto'
                    )
                  }
                  className="lg:hidden font-mono text-[9.5px] border border-neutral-300 bg-white px-1.5 py-0.5 text-neutral-700"
                >
                  {mobilePreviewMode === 'large' ? '標準' : '大画面'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setShadingMode((m) =>
                      m === 'weak' ? 'strong' : m === 'strong' ? 'none' : 'weak'
                    )
                  }
                  className="lg:hidden font-mono text-[9.5px] text-neutral-600"
                >
                  陰影:
                  {shadingMode === 'none'
                    ? 'なし'
                    : shadingMode === 'weak'
                      ? '弱'
                      : '強'}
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

            {/* 見え方イメージ注釈（PC・スマホ共通） */}
            <div className="border-b lg:border-b-0 lg:border-t border-neutral-200 bg-white px-3 py-1.5 text-[9.5px] text-neutral-500 leading-snug">
              ※プレビューの見え方・柄の出方（折り目・重なり含む）はイメージです。
            </div>
          </div>

          {debugAllowed && (
            <div className="hidden lg:flex flex-col gap-2">
              <div className="flex justify-between items-center px-1">
                <button
                  type="button"
                  onClick={() => setShowAdjustPanel((p) => !p)}
                  className="font-mono text-[10px] underline text-neutral-600"
                >
                  {showAdjustPanel
                    ? 'CLOSE LAYER ADJUST ×'
                    : 'LAYER ADJUST (?debug=1)'}
                </button>
              </div>
              {showAdjustPanel && (
                <HaneriLayerAdjustPanel
                  layers={layers}
                  activeLayerId={activeLayerId}
                  isolateActive={isolateActive}
                  copyLayerFeedback={copyLayerFeedback}
                  onSelectLayer={setActiveLayerId}
                  onToggleIsolate={() => setIsolateActive((p) => !p)}
                  onApplyTestStripe={handleApplyTestStripe}
                  onUpdateField={handleUpdateLayerField}
                  onCopyCode={handleCopyLayerCode}
                  onReset={() => setLayers(cloneLayers(INITIAL_HANERI_LAYERS))}
                />
              )}
            </div>
          )}
        </div>

        {/* モバイル専用：選択中の1タブ分だけ表示 */}
        <div className="lg:hidden flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-3">
          {syncNotice && mobileTab !== 'order' && (
            <div className="mb-3 border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-[10.5px] text-neutral-700 flex items-center justify-between gap-2">
              <span>{syncNotice}</span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                className="text-neutral-400"
              >
                ×
              </button>
            </div>
          )}

          {mobileTab === 'preview' && (
            <div className="space-y-4">
              {renderPresetsBlock(true)}
              <div className="border-t border-neutral-200 pt-3 text-[10.5px] text-neutral-500 space-y-1">
                <div>
                  サイズ目安：約 {printDims.widthCm} × {printDims.heightCm} cm（縦長）／{' '}
                  {haneriSpec.priceTaxIncluded}
                </div>
                <div>
                  現在の仕様：{patternOutput.patternLabel} / 地色{' '}
                  {formatColorShort(pattern.bgColor)}
                  {pattern.patternType !== 'plain'
                    ? '・柄色 ' + formatColorShort(pattern.patternColor)
                    : ''}
                  {' / 落款刻印 '}
                  {stampEnabled
                    ? 'あり（無料・' +
                      HANERI_STAMP_WIDTH_CM.toFixed(1) +
                      '×' +
                      HANERI_STAMP_HEIGHT_CM.toFixed(1) +
                      'cm）'
                    : 'なし'}
                </div>
              </div>
              {debugAllowed && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAdjustPanel((p) => !p)}
                    className="font-mono text-[10px] underline text-neutral-600 mb-2"
                  >
                    {showAdjustPanel ? 'CLOSE ADJUST ×' : 'LAYER ADJUST'}
                  </button>
                  {showAdjustPanel && (
                    <HaneriLayerAdjustPanel
                      layers={layers}
                      activeLayerId={activeLayerId}
                      isolateActive={isolateActive}
                      copyLayerFeedback={copyLayerFeedback}
                      onSelectLayer={setActiveLayerId}
                      onToggleIsolate={() => setIsolateActive((p) => !p)}
                      onApplyTestStripe={handleApplyTestStripe}
                      onUpdateField={handleUpdateLayerField}
                      onCopyCode={handleCopyLayerCode}
                      onReset={() =>
                        setLayers(cloneLayers(INITIAL_HANERI_LAYERS))
                      }
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {mobileTab === 'pattern' && (
            <div className="space-y-3.5">
              {renderPatternChoices()}
              {renderSizeControls()}
            </div>
          )}
          {mobileTab === 'color' && renderColorSection(true)}
          {mobileTab === 'order' && renderOrderSection('m', true)}
        </div>

        {/* PC専用：右側フラット操作パネル */}
        <div className="hidden lg:flex lg:w-[44%] flex-col gap-3">
          {syncNotice && (
            <div className="border border-neutral-300 bg-white px-3.5 py-2 text-[11px] text-neutral-700 flex items-center justify-between gap-2">
              <span>{syncNotice}</span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                className="text-neutral-400 hover:text-neutral-950"
              >
                ×
              </button>
            </div>
          )}
          {renderPresetsBlock(false)}
          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            <section className="p-5 space-y-4">
              {renderPatternChoices()}
              {renderSizeControls()}
            </section>
            <section className="p-5">{renderColorSection(false)}</section>
            <section className="p-5 bg-neutral-50/40">
              {renderOrderSection('d', false)}
            </section>
          </div>
          <div className="flex justify-end gap-3 text-[10.5px] text-neutral-500 px-1">
            <Link
              href="/"
              className="hover:text-neutral-950 underline underline-offset-2"
            >
              帯 →
            </Link>
            <Link
              href="/kimono"
              className="hover:text-neutral-950 underline underline-offset-2"
            >
              着物 →
            </Link>
            <Link
              href="/zori"
              className="hover:text-neutral-950 underline underline-offset-2"
            >
              草履 →
            </Link>
            <Link
              href="/obiage"
              className="hover:text-neutral-950 underline underline-offset-2"
            >
              帯揚げ →
            </Link>
          </div>
        </div>
      </main>

      {/* モバイル専用：下部固定タブバー（柄・寸法を統合した4タブ構成） */}
      <nav
        aria-label="半衿カスタム切替"
        className="lg:hidden shrink-0 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-[52px]">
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
                  'relative flex flex-col items-center justify-center py-2 text-[11.5px] transition-colors ' +
                  (active
                    ? 'text-neutral-950 font-semibold'
                    : 'text-neutral-500')
                }
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 top-0 h-[2px] bg-neutral-950"
                  />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <footer className="hidden lg:block border-t border-neutral-200 bg-white mt-auto">
        <div className="w-full max-w-[1480px] mx-auto px-10 py-3.5 flex justify-between font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
          <span>IRO-LAB / 色と柄の実験室</span>
          <span>
            HANERI {printDims.widthCm}×{printDims.heightCm}cm / {printDims.dpi}dpi
          </span>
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
              <span className="text-xs font-medium text-neutral-950">
                ZOOM / {trimmedTitle}
              </span>
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="font-mono text-[11px] text-neutral-500 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>
            <div className="w-full max-w-[560px] aspect-square bg-white relative overflow-hidden">
              <HaneriPreviewStage
                layers={layers}
                patternType={pattern.patternType}
                patternOutput={patternOutput}
                shadingOpacity={shadingOpacity}
                isolateLayerId={null}
                zoomFactor={1.1}
                onImageError={markImageFailed}
              />
            </div>
            <p className="mt-2.5 text-[10px] text-neutral-500 text-center">
              ※プレビューの見え方・柄の出方はイメージです。
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import Link from 'next/link';
import LabHeader from '../components/LabHeader';
import { TRADITIONAL_COLORS } from '../lib/constants';
import { getColorByHex, isLightColor } from '../lib/colors';
import { processMakeshopOrder } from '../lib/orders/makeshop';
import {
  generateCheckerSvg,
  generateDotSvg,
  generateGinghamSvg,
  generateGridSvg,
  generateStripeSvg,
} from '../utils/geometricPatterns';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';

type ObiageMode = 'tricolor' | 'single';
type ObiageZoneId = 'sideA' | 'center' | 'sideB';
type ObiageLayerGroupId = 'back' | 'right' | 'left';
type ObiagePatternType =
  | 'plain'
  | 'stripe'
  | 'dot'
  | 'grid'
  | 'gingham'
  | 'checker';
type ShadingMode = 'none' | 'weak' | 'strong';

interface ObiageLayerGroupSpec {
  id: ObiageLayerGroupId;
  shortLabel: string;
  label: string;
  filesLabel: string;
  rot: number;
  scale: number;
  shiftX: number;
  shiftY: number;
}

interface ObiagePatternState {
  patternType: ObiagePatternType;
  stripeDir: StripeDirection;
  dotLayout: DotLayout;
  bgColor: string;
  patternColor: string;
  primaryMm: number;
  secondaryMm: number;
}

interface ObiagePatternOutput {
  svgDataUrl: string;
  tileSizeMm: number;
  bgColor: string;
  patternLabel: string;
  specSummary: string;
}

interface TricolorBlocks {
  sideA: ObiagePatternState;
  center: ObiagePatternState;
  sideB: ObiagePatternState;
}

interface TricolorPreset {
  id: string;
  label: string;
  suggestedTitle: string;
  blocks: TricolorBlocks;
}

interface SinglePreset {
  id: string;
  label: string;
  suggestedTitle: string;
  pattern: ObiagePatternState;
}

interface ObiageRenderLayer {
  id: string;
  src: string;
  z: number;
  groupId: ObiageLayerGroupId;
  output: ObiagePatternOutput;
  patternType: ObiagePatternType;
  isBack: boolean;
}

// page.tsx のため export は付けず、調整後にここを上書きして確定する
const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = [
  {
    id: 'back',
    shortLabel: '01 裏面',
    label: '折り返し裏（中央の裏）',
    filesLabel: 'obiage01.png',
    rot: 40,
    scale: 100,
    shiftX: 0,
    shiftY: 0,
  },
  {
    id: 'right',
    shortLabel: '02・04 右面',
    label: '右面・本体（02 中央＋04 端A）',
    filesLabel: 'obiage02.png / obiage04.png',
    rot: 40,
    scale: 100,
    shiftX: 0,
    shiftY: 0,
  },
  {
    id: 'left',
    shortLabel: '03・05 左面',
    label: '左羽根（03 中央＋05 端B）',
    filesLabel: 'obiage03.png / obiage05.png',
    rot: 65,
    scale: 100,
    shiftX: 0,
    shiftY: 0,
  },
];

const INITIAL_BACK_DESAT_PCT = 35;

const OBIAGE_IMAGES = {
  back: '/obiage01.png',
  rightBase: '/obiage02.png',
  leftBase: '/obiage03.png',
  rightOverlay: '/obiage04.png',
  leftOverlay: '/obiage05.png',
};

const OBIAGE_TOTAL_LENGTH_CM = 172;
const OBIAGE_WIDTH_CM = 28.5;
const OBIAGE_ZONE_CM: Record<ObiageZoneId, number> = {
  sideA: 35,
  center: 102,
  sideB: 35,
};

const OBIAGE_LOGICAL_WIDTH_MM = 420;
const TILE_CANVAS_SIZE = 384;
const QUICK_ROT_DEGREES: number[] = [-90, 0, 90, 180];

const SHADING_OPACITY: Record<ShadingMode, number> = {
  none: 0,
  weak: 0.55,
  strong: 0.95,
};

const PATTERN_OPTIONS: Array<{ value: ObiagePatternType; label: string }> = [
  { value: 'plain', label: '無地' },
  { value: 'stripe', label: '縞' },
  { value: 'dot', label: '水玉' },
  { value: 'grid', label: '格子' },
  { value: 'gingham', label: 'ギンガム' },
  { value: 'checker', label: '市松' },
];

const PATTERN_LABELS: Record<ObiagePatternType, string> = {
  plain: '無地',
  stripe: '縞',
  dot: '水玉',
  grid: '格子',
  gingham: 'ギンガム',
  checker: '市松',
};

const ZONE_META: Array<{
  id: ObiageZoneId;
  shortLabel: string;
  label: string;
  partNote: string;
}> = [
  {
    id: 'sideA',
    shortLabel: '端A',
    label: '端A（' + String(OBIAGE_ZONE_CM.sideA) + 'cm）',
    partNote: '04 手前',
  },
  {
    id: 'center',
    shortLabel: '中央',
    label: '中央（' + String(OBIAGE_ZONE_CM.center) + 'cm）',
    partNote: '02・03・01裏',
  },
  {
    id: 'sideB',
    shortLabel: '端B',
    label: '端B（' + String(OBIAGE_ZONE_CM.sideB) + 'cm）',
    partNote: '05 左端',
  },
];

const DEFAULT_TRICOLOR_BLOCKS: TricolorBlocks = {
  sideA: {
    patternType: 'dot',
    stripeDir: 'vertical',
    dotLayout: 'staggered',
    bgColor: '#7ebea5', // 青磁
    patternColor: '#f3f3f2', // 白練
    primaryMm: 4,
    secondaryMm: 9,
  },
  center: {
    patternType: 'plain',
    stripeDir: 'vertical',
    dotLayout: 'staggered',
    bgColor: '#f6f5ec', // 生成
    patternColor: '#163b5c', // 藍色
    primaryMm: 10,
    secondaryMm: 10,
  },
  sideB: {
    patternType: 'stripe',
    stripeDir: 'horizontal',
    dotLayout: 'staggered',
    bgColor: '#f3f3f2', // 白練
    patternColor: '#b94047', // 臙脂
    primaryMm: 4,
    secondaryMm: 6,
  },
};

const DEFAULT_SINGLE_PATTERN: ObiagePatternState = {
  patternType: 'checker',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#f6f5ec', // 生成
  patternColor: '#163b5c', // 藍色
  primaryMm: 10,
  secondaryMm: 10,
};

const TRICOLOR_PRESETS: TricolorPreset[] = [
  {
    id: 'mix-dot-stripe',
    label: '水玉×無地×縞',
    suggestedTitle: '青磁水玉と臙脂縞のトリコロール',
    blocks: {
      sideA: { ...DEFAULT_TRICOLOR_BLOCKS.sideA },
      center: { ...DEFAULT_TRICOLOR_BLOCKS.center },
      sideB: { ...DEFAULT_TRICOLOR_BLOCKS.sideB },
    },
  },
  {
    id: 'classic-no3',
    label: '山吹×紅×漆黒',
    suggestedTitle: '山吹と紅のトリコロール',
    blocks: {
      sideA: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#e6b422',
        patternColor: '#17161a',
        primaryMm: 8,
        secondaryMm: 8,
      },
      center: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#a22041',
        patternColor: '#f3f3f2',
        primaryMm: 8,
        secondaryMm: 8,
      },
      sideB: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#17161a',
        patternColor: '#f3f3f2',
        primaryMm: 8,
        secondaryMm: 8,
      },
    },
  },
  {
    id: 'pastel-toki',
    label: '鴇×生成×青磁',
    suggestedTitle: '鴇と青磁のトリコロール',
    blocks: {
      sideA: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f4b3c2',
        patternColor: '#f3f3f2',
        primaryMm: 6,
        secondaryMm: 8,
      },
      center: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#7ebea5',
        patternColor: '#f3f3f2',
        primaryMm: 6,
        secondaryMm: 8,
      },
      sideB: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f2eada',
        patternColor: '#b94047',
        primaryMm: 6,
        secondaryMm: 8,
      },
    },
  },
  {
    id: 'modern-ichimatsu',
    label: '紺×白練×市松',
    suggestedTitle: '紺と市松のトリコロール',
    blocks: {
      sideA: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#223a70',
        patternColor: '#f3f3f2',
        primaryMm: 10,
        secondaryMm: 10,
      },
      center: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f3f3f2',
        patternColor: '#17161a',
        primaryMm: 10,
        secondaryMm: 10,
      },
      sideB: {
        patternType: 'checker',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f6f5ec',
        patternColor: '#17161a',
        primaryMm: 10,
        secondaryMm: 10,
      },
    },
  },
  {
    id: 'grid-enji',
    label: '臙脂×生成×紺格子',
    suggestedTitle: '臙脂と紺格子のトリコロール',
    blocks: {
      sideA: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#b94047',
        patternColor: '#f3f3f2',
        primaryMm: 3,
        secondaryMm: 10,
      },
      center: {
        patternType: 'plain',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f6f5ec',
        patternColor: '#223a70',
        primaryMm: 3,
        secondaryMm: 10,
      },
      sideB: {
        patternType: 'grid',
        stripeDir: 'vertical',
        dotLayout: 'staggered',
        bgColor: '#f3f3f2',
        patternColor: '#223a70',
        primaryMm: 2,
        secondaryMm: 10,
      },
    },
  },
];

const SINGLE_PRESETS: SinglePreset[] = [
  {
    id: 'single-plain-kinari',
    label: '生成 無地',
    suggestedTitle: '生成の無地帯揚げ',
    pattern: {
      patternType: 'plain',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f6f5ec',
      patternColor: '#163b5c',
      primaryMm: 10,
      secondaryMm: 10,
    },
  },
  {
    id: 'single-checker-ai',
    label: '市松（生成×藍）',
    suggestedTitle: '藍色の市松帯揚げ',
    pattern: {
      patternType: 'checker',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f6f5ec',
      patternColor: '#163b5c',
      primaryMm: 10,
      secondaryMm: 10,
    },
  },
  {
    id: 'single-stripe-sumi',
    label: '縞（白練×漆黒）',
    suggestedTitle: '漆黒縞の帯揚げ',
    pattern: {
      patternType: 'stripe',
      stripeDir: 'horizontal',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#17161a',
      primaryMm: 4,
      secondaryMm: 6,
    },
  },
  {
    id: 'single-dot-seiji',
    label: '水玉（青磁×白練）',
    suggestedTitle: '青磁水玉の帯揚げ',
    pattern: {
      patternType: 'dot',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#7ebea5',
      patternColor: '#f3f3f2',
      primaryMm: 4,
      secondaryMm: 9,
    },
  },
  {
    id: 'single-grid-kon',
    label: '格子（白練×紺）',
    suggestedTitle: '紺格子の帯揚げ',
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

function cloneGroups(groups: ObiageLayerGroupSpec[]): ObiageLayerGroupSpec[] {
  return groups.map((g) => ({
    id: g.id,
    shortLabel: g.shortLabel,
    label: g.label,
    filesLabel: g.filesLabel,
    rot: g.rot,
    scale: g.scale,
    shiftX: g.shiftX,
    shiftY: g.shiftY,
  }));
}

function formatGroupsAsCode(
  groups: ObiageLayerGroupSpec[],
  backDesatPct: number
): string {
  const lines: string[] = [
    'const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = [',
  ];
  for (let i = 0; i < groups.length; i += 1) {
    const g = groups[i];
    lines.push('  {');
    lines.push("    id: '" + g.id + "',");
    lines.push("    shortLabel: '" + g.shortLabel + "',");
    lines.push("    label: '" + g.label + "',");
    lines.push("    filesLabel: '" + g.filesLabel + "',");
    lines.push('    rot: ' + String(Math.round(g.rot * 10) / 10) + ',');
    lines.push('    scale: ' + String(Math.round(g.scale)) + ',');
    lines.push('    shiftX: ' + String(Math.round(g.shiftX * 10) / 10) + ',');
    lines.push('    shiftY: ' + String(Math.round(g.shiftY * 10) / 10) + ',');
    lines.push('  },');
  }
  lines.push('];');
  lines.push(
    'const INITIAL_BACK_DESAT_PCT = ' + String(Math.round(backDesatPct)) + ';'
  );
  return lines.join('\n');
}

function createSerialId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return 'IRO-OBG-' + String(num);
}

function getMasterColorName(hex: string): string | undefined {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : undefined;
}

function getColorReading(hex: string): string {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  if (!found) return '';
  const start = found.name.indexOf('(');
  const end = found.name.indexOf(')');
  if (start >= 0 && end > start) {
    return found.name.slice(start + 1, end);
  }
  return '';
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
  const pool = TRADITIONAL_COLORS.map((c) => c.hex);
  if (pool.length === 0) return ['#f6f5ec', '#163b5c', '#b94047'];
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  const out: string[] = [];
  for (let k = 0; k < count; k += 1) {
    out.push(copy[k % copy.length]);
  }
  return out;
}

function randomInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

function buildObiagePatternOutput(
  state: ObiagePatternState
): ObiagePatternOutput {
  const {
    patternType,
    stripeDir,
    dotLayout,
    bgColor,
    patternColor,
    primaryMm,
    secondaryMm,
  } = state;

  let svgString = '';
  let tileSizeMm = 20;
  let sizeDetail = '';
  const period = primaryMm + secondaryMm;

  if (patternType === 'plain') {
    svgString =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">' +
      '<rect width="100" height="100" fill="' +
      bgColor +
      '"/></svg>';
    tileSizeMm = 100;
  } else if (patternType === 'stripe') {
    svgString = generateStripeSvg({
      direction: stripeDir,
      lineWidth: primaryMm,
      gap: secondaryMm,
      bgColor,
      stripeColor: patternColor,
    });
    tileSizeMm = stripeDir === 'diagonal' ? period * 2 : period;
    const dirLabel =
      stripeDir === 'vertical'
        ? '縦縞'
        : stripeDir === 'horizontal'
          ? '横縞'
          : '斜め縞';
    sizeDetail =
      dirLabel +
      ' / 線幅 ' +
      String(primaryMm) +
      'mm・間隔 ' +
      String(secondaryMm) +
      'mm';
  } else if (patternType === 'dot') {
    svgString = generateDotSvg({
      layout: dotLayout,
      radius: primaryMm,
      gap: secondaryMm,
      bgColor,
      dotColor: patternColor,
    });
    tileSizeMm = primaryMm * 2 + secondaryMm;
    const layoutLabel = dotLayout === 'staggered' ? '千鳥' : '正方格子';
    sizeDetail =
      layoutLabel +
      ' / 直径 ' +
      String(primaryMm * 2) +
      'mm・間隔 ' +
      String(secondaryMm) +
      'mm';
  } else if (patternType === 'grid') {
    svgString = generateGridSvg({
      lineWidth: primaryMm,
      gap: secondaryMm,
      bgColor,
      gridColor: patternColor,
    });
    tileSizeMm = period;
    sizeDetail =
      '線幅 ' + String(primaryMm) + 'mm・間隔 ' + String(secondaryMm) + 'mm';
  } else if (patternType === 'gingham') {
    svgString = generateGinghamSvg({
      lineWidth: primaryMm,
      gap: secondaryMm,
      bgColor,
      checkColor: patternColor,
    });
    tileSizeMm = period;
    sizeDetail =
      '線幅 ' + String(primaryMm) + 'mm・間隔 ' + String(secondaryMm) + 'mm';
  } else {
    svgString = generateCheckerSvg({
      blockSize: primaryMm,
      bgColor,
      checkColor: patternColor,
    });
    tileSizeMm = primaryMm * 2;
    sizeDetail = '1マス ' + String(primaryMm) + 'mm角';
  }

  const svgDataUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent(svgString);
  const patternLabel = PATTERN_LABELS[patternType];
  const specSummary =
    patternType === 'plain'
      ? '柄種: 無地 / 色: ' + formatColorSpec(bgColor)
      : '柄種: ' +
        patternLabel +
        '（' +
        sizeDetail +
        ' / 1リピート ' +
        String(tileSizeMm) +
        'mm角）\n地色: ' +
        formatColorSpec(bgColor) +
        '\n柄色: ' +
        formatColorSpec(patternColor);

  return {
    svgDataUrl,
    tileSizeMm,
    bgColor,
    patternLabel,
    specSummary,
  };
}

function buildMiniStripStyle(
  patternType: ObiagePatternType,
  output: ObiagePatternOutput,
  scaleFactor = 0.85
): CSSProperties {
  if (patternType === 'plain') {
    return { backgroundColor: output.bgColor };
  }
  const tilePx = Math.max(
    8,
    Math.min(30, Math.round(output.tileSizeMm * scaleFactor))
  );
  return {
    backgroundColor: output.bgColor,
    backgroundImage: 'url("' + output.svgDataUrl + '")',
    backgroundRepeat: 'repeat',
    backgroundPosition: 'center center',
    backgroundSize: String(tilePx) + 'px ' + String(tilePx) + 'px',
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('画像の読み込みに失敗しました: ' + src));
    img.src = src;
  });
}

async function createPatternTileCanvas(
  output: ObiagePatternOutput,
  tileCanvasSize: number
): Promise<HTMLCanvasElement> {
  const tileImg = await loadImage(output.svgDataUrl);
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = tileCanvasSize;
  tileCanvas.height = tileCanvasSize;
  const tCtx = tileCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = output.bgColor;
    tCtx.fillRect(0, 0, tileCanvasSize, tileCanvasSize);
    tCtx.drawImage(tileImg, 0, 0, tileCanvasSize, tileCanvasSize);
  }
  return tileCanvas;
}

function applyBacksideDesaturation(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  desatPct: number
) {
  if (desatPct <= 0) return;
  const ratio = Math.max(0, Math.min(1, desatPct / 100));
  const sat = 1 - ratio;
  const veil = ratio * 0.14;

  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      let nr = luma + (r - luma) * sat;
      let ng = luma + (g - luma) * sat;
      let nb = luma + (b - luma) * sat;
      nr = nr + (248 - nr) * veil;
      ng = ng + (248 - ng) * veil;
      nb = nb + (248 - nb) * veil;
      data[i] = Math.round(nr);
      data[i + 1] = Math.round(ng);
      data[i + 2] = Math.round(nb);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    ctx.save();
    ctx.fillStyle = 'rgba(245, 245, 245, ' + (ratio * 0.38).toFixed(2) + ')';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

async function renderObiageCompositePngDataUrl(params: {
  layers: ObiageRenderLayer[];
  groups: ObiageLayerGroupSpec[];
  shadingOpacity: number;
  backDesatPct: number;
}): Promise<string> {
  const { layers, groups, shadingOpacity, backDesatPct } = params;
  const ordered = [...layers].sort((a, b) => a.z - b.z);
  const loadedImgs = await Promise.all(
    ordered.map((layer) => loadImage(layer.src))
  );

  const width = loadedImgs[0]?.naturalWidth || 1000;
  const height = loadedImgs[0]?.naturalHeight || 1000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('合成用キャンバスの初期化に失敗しました。');
  }
  ctx.clearRect(0, 0, width, height);

  const tileCache = new Map<string, HTMLCanvasElement>();

  for (let i = 0; i < ordered.length; i += 1) {
    const layer = ordered[i];
    const maskImg = loadedImgs[i];
    const group =
      groups.find((g) => g.id === layer.groupId) ?? groups[0];

    const layerCanvas = document.createElement('canvas');
    layerCanvas.width = width;
    layerCanvas.height = height;
    const lCtx = layerCanvas.getContext('2d');
    if (!lCtx) continue;

    lCtx.fillStyle = layer.output.bgColor;
    lCtx.fillRect(0, 0, width, height);

    if (layer.patternType !== 'plain') {
      const cacheKey = layer.output.svgDataUrl + '|' + layer.output.bgColor;
      let tileCanvas = tileCache.get(cacheKey);
      if (!tileCanvas) {
        tileCanvas = await createPatternTileCanvas(
          layer.output,
          TILE_CANVAS_SIZE
        );
        tileCache.set(cacheKey, tileCanvas);
      }

      const pattern = lCtx.createPattern(tileCanvas, 'repeat');
      if (pattern) {
        const tilePx = Math.max(
          4,
          width *
            (layer.output.tileSizeMm / OBIAGE_LOGICAL_WIDTH_MM) *
            (group.scale / 100)
        );
        const k = tilePx / tileCanvas.width;
        const span = Math.ceil(Math.hypot(width, height));
        const drawSpan = span / k + tileCanvas.width;

        lCtx.save();
        lCtx.translate(width / 2, height / 2);
        lCtx.rotate((group.rot * Math.PI) / 180);
        lCtx.translate(
          (group.shiftX / 100) * width,
          (group.shiftY / 100) * height
        );
        lCtx.scale(k, k);
        lCtx.translate(-tileCanvas.width / 2, -tileCanvas.height / 2);
        lCtx.fillStyle = pattern;
        lCtx.fillRect(-drawSpan, -drawSpan, drawSpan * 2, drawSpan * 2);
        lCtx.restore();
      }
    }

    if (layer.isBack && backDesatPct > 0) {
      applyBacksideDesaturation(lCtx, width, height, backDesatPct);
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

    ctx.drawImage(layerCanvas, 0, 0);
  }

  return canvas.toDataURL('image/png');
}

function PatternGlyph({ type }: { type: ObiagePatternType }) {
  if (type === 'plain') {
    return (
      <svg
        viewBox="0 0 16 16"
        width="13"
        height="13"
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
        width="13"
        height="13"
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
        width="13"
        height="13"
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
        width="13"
        height="13"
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
        width="13"
        height="13"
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
  return (
    <svg
      viewBox="0 0 16 16"
      width="13"
      height="13"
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

function ObiagePreviewStage({
  layers,
  groups,
  shadingOpacity,
  backDesatPct,
  isolateGroupId,
  maxWidthClass,
  onImageError,
}: {
  layers: ObiageRenderLayer[];
  groups: ObiageLayerGroupSpec[];
  shadingOpacity: number;
  backDesatPct: number;
  isolateGroupId: ObiageLayerGroupId | null;
  maxWidthClass: string;
  onImageError: (src: string) => void;
}) {
  const ordered = useMemo(
    () => [...layers].sort((a, b) => a.z - b.z),
    [layers]
  );

  const satFactor = Math.max(0, 1 - backDesatPct / 100);
  const backVeilOpacity = (backDesatPct / 100) * 0.14;

  return (
    <div
      className={
        'relative aspect-square w-full mx-auto bg-white overflow-hidden ' +
        maxWidthClass
      }
    >
      {ordered.map((layer) => {
        const group =
          groups.find((g) => g.id === layer.groupId) ?? groups[0];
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
          isolateGroupId && isolateGroupId !== layer.groupId ? 0.15 : 1;

        const tilePct =
          ((layer.output.tileSizeMm * (group.scale / 100)) /
            (OBIAGE_LOGICAL_WIDTH_MM * 2.5)) *
          100;

        const innerFillStyle: CSSProperties =
          layer.patternType === 'plain'
            ? { backgroundColor: layer.output.bgColor }
            : {
                position: 'absolute',
                top: '-75%',
                left: '-75%',
                width: '250%',
                height: '250%',
                backgroundColor: layer.output.bgColor,
                backgroundImage: 'url("' + layer.output.svgDataUrl + '")',
                backgroundRepeat: 'repeat',
                backgroundPosition: 'center center',
                backgroundSize: tilePct.toFixed(4) + '% auto',
                transform:
                  'rotate(' +
                  String(group.rot) +
                  'deg) translate(' +
                  String(group.shiftX * 0.4) +
                  '%, ' +
                  String(group.shiftY * 0.4) +
                  '%)',
                transformOrigin: 'center center',
              };

        const backFilterStyle: CSSProperties | undefined =
          layer.isBack && backDesatPct > 0
            ? {
                filter:
                  'saturate(' +
                  satFactor.toFixed(2) +
                  ') brightness(' +
                  (1 + backVeilOpacity * 0.35).toFixed(2) +
                  ')',
              }
            : undefined;

        return (
          <div
            key={layer.id}
            className="pointer-events-none absolute inset-0 h-full w-full transition-opacity"
            style={{ zIndex: layer.z, opacity: layerOpacity }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
              style={{ ...maskStyle, ...backFilterStyle }}
            >
              {layer.patternType === 'plain' ? (
                <div className="h-full w-full" style={innerFillStyle} />
              ) : (
                <div style={innerFillStyle} />
              )}
              {layer.isBack && backVeilOpacity > 0 && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundColor: '#f8f8f8',
                    opacity: backVeilOpacity,
                  }}
                />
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
  );
}

function TricolorDiagramCard({
  blocks,
  outputs,
  activeZone,
  onSelectZone,
  onRotate,
}: {
  blocks: TricolorBlocks;
  outputs: Record<ObiageZoneId, ObiagePatternOutput>;
  activeZone: ObiageZoneId;
  onSelectZone: (zone: ObiageZoneId) => void;
  onRotate: () => void;
}) {
  const flatGridStyle: CSSProperties = {
    gridTemplateColumns:
      String(OBIAGE_ZONE_CM.sideA) +
      'fr ' +
      String(OBIAGE_ZONE_CM.center) +
      'fr ' +
      String(OBIAGE_ZONE_CM.sideB) +
      'fr',
  };

  return (
    <div className="bg-white border border-neutral-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-medium tracking-[0.08em] text-neutral-900">
            展開図と結び方の見え方
          </span>
          <span className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-400 tabular-nums">
            {String(OBIAGE_ZONE_CM.sideA)} : {String(OBIAGE_ZONE_CM.center)} :{' '}
            {String(OBIAGE_ZONE_CM.sideB)} cm
          </span>
        </div>
        <button
          type="button"
          onClick={onRotate}
          className="font-mono text-[9.5px] tracking-[0.1em] border border-neutral-200 bg-neutral-50 hover:border-neutral-950 hover:text-neutral-950 text-neutral-600 px-2.5 py-1 transition-colors"
          title="3ブロックの並び順をローテーション"
        >
          ⇄ ROTATE
        </button>
      </div>

      {/* 広げた1枚の展開図バー（クリックで編集面切替） */}
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between font-mono text-[9px] tracking-[0.12em] text-neutral-400">
          <span>
            FLAT LAYOUT / 約{String(OBIAGE_TOTAL_LENGTH_CM)} ×{' '}
            {String(OBIAGE_WIDTH_CM)} cm
          </span>
          <span>クリックで編集切替</span>
        </div>

        <div
          className="grid w-full h-11 border border-neutral-300 overflow-hidden bg-white"
          style={flatGridStyle}
        >
          {ZONE_META.map((zone, idx) => {
            const active = activeZone === zone.id;
            const style = buildMiniStripStyle(
              blocks[zone.id].patternType,
              outputs[zone.id],
              0.78
            );
            const borderClass = idx > 0 ? ' border-l border-neutral-900/20' : '';
            const activeClass = active
              ? ' ring-2 ring-inset ring-neutral-950 z-10'
              : ' opacity-90 hover:opacity-100';
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => onSelectZone(zone.id)}
                className={
                  'relative h-full w-full transition-all' +
                  borderClass +
                  activeClass
                }
                style={style}
                title={zone.label + ' を編集'}
              >
                <span className="sr-only">{zone.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid w-full text-center" style={flatGridStyle}>
          {ZONE_META.map((zone) => {
            const active = activeZone === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => onSelectZone(zone.id)}
                className={
                  'pt-0.5 text-[10px] leading-tight transition-colors ' +
                  (active
                    ? 'font-semibold text-neutral-950'
                    : 'text-neutral-500 hover:text-neutral-900')
                }
              >
                <span>{zone.shortLabel}</span>
                <span className="ml-1 font-mono text-[9px] text-neutral-400 tabular-nums">
                  {String(OBIAGE_ZONE_CM[zone.id])}cm
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 結び方3通りミニ図解 */}
      <div className="border-t border-neutral-200 pt-3.5 space-y-2.5">
        <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
          3-WAY STYLING / 結び方による表情の変化（正面イメージ）
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* ① 端Aを上に一結び */}
          <div className="space-y-1">
            <div
              className="grid h-6 w-full border border-neutral-200 overflow-hidden"
              style={{ gridTemplateColumns: '42fr 16fr 42fr' }}
            >
              <div
                style={buildMiniStripStyle(
                  blocks.center.patternType,
                  outputs.center,
                  0.65
                )}
              />
              <div
                className="border-x border-black/15"
                style={buildMiniStripStyle(
                  blocks.sideA.patternType,
                  outputs.sideA,
                  0.65
                )}
              />
              <div
                style={buildMiniStripStyle(
                  blocks.center.patternType,
                  outputs.center,
                  0.65
                )}
              />
            </div>
            <div className="text-[10px] text-neutral-600 leading-tight">
              ① 端Aを上に一結び
            </div>
          </div>

          {/* ② 端Bを上に一結び */}
          <div className="space-y-1">
            <div
              className="grid h-6 w-full border border-neutral-200 overflow-hidden"
              style={{ gridTemplateColumns: '42fr 16fr 42fr' }}
            >
              <div
                style={buildMiniStripStyle(
                  blocks.center.patternType,
                  outputs.center,
                  0.65
                )}
              />
              <div
                className="border-x border-black/15"
                style={buildMiniStripStyle(
                  blocks.sideB.patternType,
                  outputs.sideB,
                  0.65
                )}
              />
              <div
                style={buildMiniStripStyle(
                  blocks.center.patternType,
                  outputs.center,
                  0.65
                )}
              />
            </div>
            <div className="text-[10px] text-neutral-600 leading-tight">
              ② 端Bを上に一結び
            </div>
          </div>

          {/* ③ 真ん中をつまんで結ぶ */}
          <div className="space-y-1">
            <div
              className="grid h-6 w-full border border-neutral-200 overflow-hidden"
              style={{ gridTemplateColumns: '34fr 16fr 16fr 34fr' }}
            >
              <div
                style={buildMiniStripStyle(
                  blocks.center.patternType,
                  outputs.center,
                  0.65
                )}
              />
              <div
                className="border-l border-black/15"
                style={buildMiniStripStyle(
                  blocks.sideA.patternType,
                  outputs.sideA,
                  0.65
                )}
              />
              <div
                className="border-x border-black/15"
                style={buildMiniStripStyle(
                  blocks.sideB.patternType,
                  outputs.sideB,
                  0.65
                )}
              />
              <div
                style={buildMiniStripStyle(
                  blocks.center.patternType,
                  outputs.center,
                  0.65
                )}
              />
            </div>
            <div className="text-[10px] text-neutral-600 leading-tight">
              ③ 中央をつまんで3色見せ
            </div>
          </div>
        </div>

        <p className="text-[9.5px] text-neutral-400 leading-relaxed">
          ※帯結びの後ろにヒダ飾りとして出しても、3つの柄・色の重なりが活きます。
        </p>
      </div>
    </div>
  );
}

function ObiageLayerAdjustPanel({
  groups,
  backDesatPct,
  activeGroupId,
  isolateActive,
  copyGroupFeedback,
  onSelectGroup,
  onToggleIsolate,
  onApplyTestStripe,
  onUpdateField,
  onUpdateBackDesat,
  onCopyCode,
  onReset,
}: {
  groups: ObiageLayerGroupSpec[];
  backDesatPct: number;
  activeGroupId: ObiageLayerGroupId;
  isolateActive: boolean;
  copyGroupFeedback: 'idle' | 'copied' | 'error';
  onSelectGroup: (id: ObiageLayerGroupId) => void;
  onToggleIsolate: () => void;
  onApplyTestStripe: () => void;
  onUpdateField: (
    id: ObiageLayerGroupId,
    field: 'rot' | 'scale' | 'shiftX' | 'shiftY',
    value: number
  ) => void;
  onUpdateBackDesat: (value: number) => void;
  onCopyCode: () => void;
  onReset: () => void;
}) {
  const activeGroup =
    groups.find((g) => g.id === activeGroupId) ?? groups[0];

  return (
    <div className="bg-white border border-neutral-300 p-4 sm:p-5 text-left space-y-4 animate-fade-in">
      <div className="pb-3 border-b border-neutral-200 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-[11.5px] font-semibold tracking-[0.06em] text-neutral-950">
            帯揚げパーツ角度・位置調整（3グループ連動）
          </h4>
          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
            02・04 と 03・05 をペアで連動させているため、切り替え線の柄がズレずに調整できます。確定後は INITIAL_OBIAGE_GROUPS を上書きしてください。
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={onToggleIsolate}
            className={
              'px-2.5 py-1 text-[10px] border transition-colors ' +
              (isolateActive
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950')
            }
          >
            選択グループを強調
          </button>
          <button
            type="button"
            onClick={onApplyTestStripe}
            className="px-2.5 py-1 text-[10px] border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 transition-colors"
          >
            確認用の細縞を適用
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
        {groups.map((group) => {
          const active = group.id === activeGroup.id;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => onSelectGroup(group.id)}
              className={
                'py-1.5 px-1 text-[10.5px] transition-colors truncate ' +
                (active
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-600 hover:text-neutral-950')
              }
            >
              {group.shortLabel}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 border border-neutral-200 bg-neutral-50/50 p-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-neutral-900">
            {activeGroup.label}
          </span>
          <span className="font-mono text-[9.5px] tracking-[0.06em] text-neutral-400">
            {activeGroup.filesLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>ROT / 角度</span>
              <span className="font-mono text-neutral-900">
                {formatSignedDeg(activeGroup.rot)}
              </span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              step="0.5"
              value={activeGroup.rot}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'rot', Number(e.target.value))
              }
              className="lab-slider"
            />
            <div className="mt-2 flex gap-1">
              {QUICK_ROT_DEGREES.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onUpdateField(activeGroup.id, 'rot', deg)}
                  className={
                    'flex-1 py-0.5 font-mono text-[9.5px] border transition-colors ' +
                    (Math.abs(activeGroup.rot - deg) < 0.01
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
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>SCALE / 倍率</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeGroup.scale))}%
              </span>
            </div>
            <input
              type="range"
              min="50"
              max="150"
              step="1"
              value={activeGroup.scale}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'scale', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>SHIFT X / 横送り</span>
              <span className="font-mono text-neutral-900">
                {activeGroup.shiftX.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min="-25"
              max="25"
              step="0.5"
              value={activeGroup.shiftX}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'shiftX', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>SHIFT Y / 縦送り</span>
              <span className="font-mono text-neutral-900">
                {activeGroup.shiftY.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min="-25"
              max="25"
              step="0.5"
              value={activeGroup.shiftY}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'shiftY', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>
        </div>
      </div>

      {/* 裏面（obiage01）彩度調整 */}
      <div className="border border-neutral-200 bg-white p-3 space-y-2">
        <div className="flex justify-between items-baseline text-[10px] tabular-nums">
          <span className="font-medium text-neutral-800">
            01 裏面 彩度ダウン（裏地の褪せ感）
          </span>
          <span className="font-mono text-neutral-900">
            -{String(Math.round(backDesatPct))}%
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="85"
          step="5"
          value={backDesatPct}
          onChange={(e) => onUpdateBackDesat(Number(e.target.value))}
          className="lab-slider"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <button
          type="button"
          onClick={onCopyCode}
          className="py-2 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] tracking-[0.06em] transition-colors"
        >
          {copyGroupFeedback === 'copied'
            ? 'INITIAL_OBIAGE_GROUPS をコピーしました'
            : copyGroupFeedback === 'error'
              ? 'コピーに失敗しました'
              : 'INITIAL_OBIAGE_GROUPS をコピー'}
        </button>
        <button
          type="button"
          onClick={onReset}
          className="py-2 px-4 border border-neutral-300 bg-white hover:border-neutral-950 text-neutral-700 text-[11px] tracking-[0.06em] transition-colors"
        >
          初期値に戻す
        </button>
      </div>
    </div>
  );
}

function SpecimenColorGrid({
  selectedHex,
  onSelect,
  query,
  onQueryChange,
  maxHeightClass = 'max-h-[248px]',
}: {
  selectedHex: string;
  onSelect: (hex: string) => void;
  query: string;
  onQueryChange: (val: string) => void;
  maxHeightClass?: string;
}) {
  const trimmed = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!trimmed) return TRADITIONAL_COLORS;
    return TRADITIONAL_COLORS.filter(
      (col) =>
        col.name.toLowerCase().includes(trimmed) ||
        col.text.toLowerCase().includes(trimmed) ||
        col.hex.toLowerCase().includes(trimmed)
    );
  }, [trimmed]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="色名・よみ・HEX で検索（例：藍 / えんじ / #163b5c）"
          className="w-full border border-neutral-200 bg-white px-2.5 py-2 pr-7 text-[11px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none"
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

      <div className={maxHeightClass + ' overflow-y-auto pr-1 scrollbar-thin'}>
        {filtered.length > 0 ? (
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
            {filtered.map((col) => {
              const isSelected =
                col.hex.toLowerCase() === selectedHex.toLowerCase();
              const btnClass =
                'flex flex-col bg-white border text-left transition-colors overflow-hidden ' +
                (isSelected
                  ? 'border-neutral-950 ring-1 ring-neutral-950'
                  : 'border-neutral-200 hover:border-neutral-500');
              return (
                <button
                  key={col.name}
                  type="button"
                  title={col.name + ' ' + col.hex.toUpperCase()}
                  onClick={() => onSelect(col.hex)}
                  className={btnClass}
                >
                  <div
                    className="h-7 w-full border-b border-neutral-200/70"
                    style={{ backgroundColor: col.hex }}
                  />
                  <div className="px-1.5 py-1 flex items-center justify-between gap-0.5">
                    <span className="text-[8.5px] leading-none text-neutral-700 truncate">
                      {col.name.split(' ')[0]}
                    </span>
                    {isSelected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-neutral-950 shrink-0" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-6 text-center text-[11px] text-neutral-400">
            「{query}」に一致する色が見つかりませんでした。
          </p>
        )}
      </div>
    </div>
  );
}

function ObiagePatternEditor({
  state,
  output,
  sectionOffset,
  headingPrefix,
  openPaletteFor,
  colorQuery,
  onSetOpenPaletteFor,
  onColorQueryChange,
  onUpdateState,
}: {
  state: ObiagePatternState;
  output: ObiagePatternOutput;
  sectionOffset: number;
  headingPrefix: string;
  openPaletteFor: 'bg' | 'pattern' | null;
  colorQuery: string;
  onSetOpenPaletteFor: (target: 'bg' | 'pattern' | null) => void;
  onColorQueryChange: (val: string) => void;
  onUpdateState: (updater: (prev: ObiagePatternState) => ObiagePatternState) => void;
}) {
  const bgReading = getColorReading(state.bgColor);
  const motifReading = getColorReading(state.patternColor);
  const colorStep = state.patternType === 'plain' ? sectionOffset + 1 : sectionOffset + 2;

  return (
    <React.Fragment>
      {/* PATTERN */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
              {String(sectionOffset).padStart(2, '0')}
            </span>
            <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
              {headingPrefix}柄を選ぶ（無地＋幾何学5種）
            </h2>
          </div>
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
            PATTERN
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {PATTERN_OPTIONS.map((opt) => {
            const active = state.patternType === opt.value;
            const btnClass =
              'flex items-center gap-2 px-3 py-2.5 text-[11.5px] tracking-[0.04em] border transition-colors ' +
              (active
                ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400 hover:text-neutral-950');
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onUpdateState((prev) => ({
                    ...prev,
                    patternType: opt.value,
                  }));
                  if (opt.value === 'plain' && openPaletteFor === 'pattern') {
                    onSetOpenPaletteFor(null);
                    onColorQueryChange('');
                  }
                }}
                className={btnClass}
              >
                <PatternGlyph type={opt.value} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {state.patternType === 'stripe' && (
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[10.5px] text-neutral-500 shrink-0">向き</span>
            <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
              {(
                [
                  { value: 'vertical', label: '縦縞' },
                  { value: 'horizontal', label: '横縞' },
                  { value: 'diagonal', label: '斜め' },
                ] as const
              ).map((dir) => (
                <button
                  key={dir.value}
                  type="button"
                  onClick={() =>
                    onUpdateState((prev) => ({ ...prev, stripeDir: dir.value }))
                  }
                  className={
                    'flex-1 py-1 text-[10.5px] tracking-[0.04em] transition-colors ' +
                    (state.stripeDir === dir.value
                      ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                      : 'text-neutral-500 hover:text-neutral-900')
                  }
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {state.patternType === 'dot' && (
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[10.5px] text-neutral-500 shrink-0">配置</span>
            <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
              {(
                [
                  { value: 'staggered', label: '千鳥（互い違い）' },
                  { value: 'grid', label: '正方格子' },
                ] as const
              ).map((layout) => (
                <button
                  key={layout.value}
                  type="button"
                  onClick={() =>
                    onUpdateState((prev) => ({
                      ...prev,
                      dotLayout: layout.value,
                    }))
                  }
                  className={
                    'flex-1 py-1 text-[11px] tracking-[0.04em] transition-colors ' +
                    (state.dotLayout === layout.value
                      ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                      : 'text-neutral-500 hover:text-neutral-900')
                  }
                >
                  {layout.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* DIMENSIONS */}
      {state.patternType !== 'plain' && (
        <section className="p-5 sm:p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                {String(sectionOffset + 1).padStart(2, '0')}
              </span>
              <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                寸法を調整（実寸 mm 目安）
              </h2>
            </div>
            <span className="font-mono text-[10px] tracking-[0.1em] text-neutral-500 tabular-nums">
              REPEAT {output.tileSizeMm}mm
            </span>
          </div>

          {state.patternType === 'dot' && (
            <div className="space-y-5">
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">
                    水玉の直径
                  </span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {state.primaryMm * 2}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="30"
                  value={state.primaryMm}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      primaryMm: Number(e.target.value),
                    }))
                  }
                  className="lab-slider"
                />
              </div>
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">
                    間隔（余白）
                  </span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {state.secondaryMm}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="60"
                  value={state.secondaryMm}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      secondaryMm: Number(e.target.value),
                    }))
                  }
                  className="lab-slider"
                />
              </div>
            </div>
          )}

          {state.patternType === 'checker' && (
            <div>
              <div className="flex justify-between items-baseline mb-2.5">
                <span className="text-[11px] text-neutral-600">
                  1マスの大きさ
                </span>
                <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                  {state.primaryMm}
                  <span className="text-[10px] text-neutral-400 ml-0.5">
                    mm
                  </span>
                </span>
              </div>
              <input
                type="range"
                min="2"
                max="60"
                value={state.primaryMm}
                onChange={(e) =>
                  onUpdateState((prev) => ({
                    ...prev,
                    primaryMm: Number(e.target.value),
                  }))
                }
                className="lab-slider"
              />
            </div>
          )}

          {(state.patternType === 'stripe' ||
            state.patternType === 'grid' ||
            state.patternType === 'gingham') && (
            <div className="space-y-5">
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">線の太さ</span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {state.primaryMm}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="40"
                  value={state.primaryMm}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      primaryMm: Number(e.target.value),
                    }))
                  }
                  className="lab-slider"
                />
              </div>
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">
                    間隔（余白）
                  </span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {state.secondaryMm}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="60"
                  value={state.secondaryMm}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      secondaryMm: Number(e.target.value),
                    }))
                  }
                  className="lab-slider"
                />
              </div>
            </div>
          )}
        </section>
      )}

      {/* COLORS */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
              {String(colorStep).padStart(2, '0')}
            </span>
            <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
              色を選ぶ（伝統色 {TRADITIONAL_COLORS.length}色）
            </h2>
          </div>
          {state.patternType !== 'plain' ? (
            <button
              type="button"
              onClick={() =>
                onUpdateState((prev) => ({
                  ...prev,
                  bgColor: prev.patternColor,
                  patternColor: prev.bgColor,
                }))
              }
              className="font-mono text-[10px] tracking-[0.08em] text-neutral-500 hover:text-neutral-950 transition-colors"
              title="地色と柄色を入れ替え"
            >
              ⇄ SWAP
            </button>
          ) : (
            <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
              SPECIMEN
            </span>
          )}
        </div>

        <div
          className={
            'grid gap-2.5 ' +
            (state.patternType === 'plain' ? 'grid-cols-1' : 'grid-cols-2')
          }
        >
          <button
            type="button"
            onClick={() => {
              onSetOpenPaletteFor(openPaletteFor === 'bg' ? null : 'bg');
              onColorQueryChange('');
            }}
            className={
              'flex flex-col border text-left transition-colors overflow-hidden ' +
              (openPaletteFor === 'bg'
                ? 'border-neutral-950'
                : 'border-neutral-200 hover:border-neutral-400')
            }
          >
            <div
              className={
                'h-10 w-full border-b ' +
                (isLightColor(state.bgColor)
                  ? 'border-neutral-200'
                  : 'border-neutral-200/80')
              }
              style={{ backgroundColor: state.bgColor }}
            />
            <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                  {state.patternType === 'plain'
                    ? 'BASE / 無地'
                    : 'GROUND / 地色'}
                </div>
                <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
                  {formatColorShort(state.bgColor)}
                  {bgReading && (
                    <span className="ml-1 text-[10px] font-normal text-neutral-400">
                      {bgReading}
                    </span>
                  )}
                </div>
              </div>
              <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                {state.bgColor.toUpperCase()}
              </span>
            </div>
          </button>

          {state.patternType !== 'plain' && (
            <button
              type="button"
              onClick={() => {
                onSetOpenPaletteFor(
                  openPaletteFor === 'pattern' ? null : 'pattern'
                );
                onColorQueryChange('');
              }}
              className={
                'flex flex-col border text-left transition-colors overflow-hidden ' +
                (openPaletteFor === 'pattern'
                  ? 'border-neutral-950'
                  : 'border-neutral-200 hover:border-neutral-400')
              }
            >
              <div
                className={
                  'h-10 w-full border-b ' +
                  (isLightColor(state.patternColor)
                    ? 'border-neutral-200'
                    : 'border-neutral-200/80')
                }
                style={{ backgroundColor: state.patternColor }}
              />
              <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                    MOTIF / 柄色
                  </div>
                  <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
                    {formatColorShort(state.patternColor)}
                    {motifReading && (
                      <span className="ml-1 text-[10px] font-normal text-neutral-400">
                        {motifReading}
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                  {state.patternColor.toUpperCase()}
                </span>
              </div>
            </button>
          )}
        </div>

        {openPaletteFor && (
          <div className="bg-neutral-50 border border-neutral-200 p-3 space-y-3 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-neutral-700">
                {openPaletteFor === 'bg'
                  ? state.patternType === 'plain'
                    ? '無地の色を選択'
                    : '地色を選択'
                  : '柄色を選択'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onSetOpenPaletteFor(null);
                  onColorQueryChange('');
                }}
                className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>
            <SpecimenColorGrid
              selectedHex={
                openPaletteFor === 'bg' ? state.bgColor : state.patternColor
              }
              onSelect={(hex) => {
                onUpdateState((prev) =>
                  openPaletteFor === 'bg'
                    ? { ...prev, bgColor: hex }
                    : { ...prev, patternColor: hex }
                );
                onSetOpenPaletteFor(null);
                onColorQueryChange('');
              }}
              query={colorQuery}
              onQueryChange={onColorQueryChange}
            />
          </div>
        )}
      </section>
    </React.Fragment>
  );
}

export default function ObiagePage() {
  const [mode, setMode] = useState<ObiageMode>('tricolor');
  const [activeZone, setActiveZone] = useState<ObiageZoneId>('sideA');

  const [tricolorBlocks, setTricolorBlocks] = useState<TricolorBlocks>({
    sideA: { ...DEFAULT_TRICOLOR_BLOCKS.sideA },
    center: { ...DEFAULT_TRICOLOR_BLOCKS.center },
    sideB: { ...DEFAULT_TRICOLOR_BLOCKS.sideB },
  });
  const [singlePattern, setSinglePattern] = useState<ObiagePatternState>({
    ...DEFAULT_SINGLE_PATTERN,
  });

  const [groups, setGroups] = useState<ObiageLayerGroupSpec[]>(() =>
    cloneGroups(INITIAL_OBIAGE_GROUPS)
  );
  const [backDesatPct, setBackDesatPct] = useState<number>(
    INITIAL_BACK_DESAT_PCT
  );
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [activeGroupId, setActiveGroupId] =
    useState<ObiageLayerGroupId>('right');
  const [isolateActive, setIsolateActive] = useState<boolean>(false);

  const [openPaletteFor, setOpenPaletteFor] = useState<'bg' | 'pattern' | null>(
    null
  );
  const [colorQuery, setColorQuery] = useState<string>('');
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);

  const [title, setTitle] = useState<string>(
    TRICOLOR_PRESETS[0].suggestedTitle
  );
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );
  const [copyGroupFeedback, setCopyGroupFeedback] = useState<
    'idle' | 'copied' | 'error'
  >('idle');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    message: string;
    redirectUrl?: string;
  } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const groupCopyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSerialNumber(createSerialId());
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (groupCopyTimerRef.current !== null) {
        window.clearTimeout(groupCopyTimerRef.current);
      }
    };
  }, []);

  const markImageFailed = useCallback((src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);

  const tricolorOutputs: Record<ObiageZoneId, ObiagePatternOutput> = useMemo(
    () => ({
      sideA: buildObiagePatternOutput(tricolorBlocks.sideA),
      center: buildObiagePatternOutput(tricolorBlocks.center),
      sideB: buildObiagePatternOutput(tricolorBlocks.sideB),
    }),
    [tricolorBlocks]
  );

  const singleOutput = useMemo(
    () => buildObiagePatternOutput(singlePattern),
    [singlePattern]
  );

  const renderLayers: ObiageRenderLayer[] = useMemo(() => {
    if (mode === 'single') {
      return [
        {
          id: 'obiage01',
          src: OBIAGE_IMAGES.back,
          z: 10,
          groupId: 'back',
          output: singleOutput,
          patternType: singlePattern.patternType,
          isBack: true,
        },
        {
          id: 'obiage02',
          src: OBIAGE_IMAGES.rightBase,
          z: 20,
          groupId: 'right',
          output: singleOutput,
          patternType: singlePattern.patternType,
          isBack: false,
        },
        {
          id: 'obiage03',
          src: OBIAGE_IMAGES.leftBase,
          z: 30,
          groupId: 'left',
          output: singleOutput,
          patternType: singlePattern.patternType,
          isBack: false,
        },
      ];
    }

    return [
      {
        id: 'obiage01',
        src: OBIAGE_IMAGES.back,
        z: 10,
        groupId: 'back',
        output: tricolorOutputs.center,
        patternType: tricolorBlocks.center.patternType,
        isBack: true,
      },
      {
        id: 'obiage02',
        src: OBIAGE_IMAGES.rightBase,
        z: 20,
        groupId: 'right',
        output: tricolorOutputs.center,
        patternType: tricolorBlocks.center.patternType,
        isBack: false,
      },
      {
        id: 'obiage04',
        src: OBIAGE_IMAGES.rightOverlay,
        z: 25,
        groupId: 'right',
        output: tricolorOutputs.sideA,
        patternType: tricolorBlocks.sideA.patternType,
        isBack: false,
      },
      {
        id: 'obiage03',
        src: OBIAGE_IMAGES.leftBase,
        z: 30,
        groupId: 'left',
        output: tricolorOutputs.center,
        patternType: tricolorBlocks.center.patternType,
        isBack: false,
      },
      {
        id: 'obiage05',
        src: OBIAGE_IMAGES.leftOverlay,
        z: 35,
        groupId: 'left',
        output: tricolorOutputs.sideB,
        patternType: tricolorBlocks.sideB.patternType,
        isBack: false,
      },
    ];
  }, [mode, singleOutput, singlePattern.patternType, tricolorOutputs, tricolorBlocks]);

  const missingImages = useMemo(
    () =>
      renderLayers
        .map((layer) => layer.src)
        .filter((src) => Boolean(failedSrcs[src])),
    [renderLayers, failedSrcs]
  );

  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle =
    title.trim() ||
    (mode === 'tricolor' ? 'トリコロール帯揚げ' : 'カスタム帯揚げ');

  const fullSpecSummary = useMemo(() => {
    const sizeLine =
      'サイズ目安: 全長 約' +
      String(OBIAGE_TOTAL_LENGTH_CM) +
      'cm × 幅 約' +
      String(OBIAGE_WIDTH_CM) +
      'cm';
    const lines: string[] = [];

    if (mode === 'tricolor') {
      lines.push(
        'アイテム: 帯揚げ（トリコロール / 比率 ' +
          String(OBIAGE_ZONE_CM.sideA) +
          ' : ' +
          String(OBIAGE_ZONE_CM.center) +
          ' : ' +
          String(OBIAGE_ZONE_CM.sideB) +
          'cm）'
      );
      lines.push(sizeLine);
      lines.push(
        '【端A（約' +
          String(OBIAGE_ZONE_CM.sideA) +
          'cm）】\n' +
          tricolorOutputs.sideA.specSummary
      );
      lines.push(
        '【中央（約' +
          String(OBIAGE_ZONE_CM.center) +
          'cm）】\n' +
          tricolorOutputs.center.specSummary
      );
      lines.push(
        '【端B（約' +
          String(OBIAGE_ZONE_CM.sideB) +
          'cm）】\n' +
          tricolorOutputs.sideB.specSummary
      );
      lines.push(
        '裏面（01）: 中央柄の裏面表現（彩度 -' +
          String(Math.round(backDesatPct)) +
          '%）'
      );
    } else {
      lines.push('アイテム: 帯揚げ（単体）');
      lines.push(sizeLine);
      lines.push(singleOutput.specSummary);
    }

    if (memo.trim()) {
      lines.push('メモ: ' + memo.trim());
    }
    return lines.join('\n');
  }, [mode, tricolorOutputs, singleOutput, backDesatPct, memo]);

  const handleSwitchMode = (nextMode: ObiageMode) => {
    setMode(nextMode);
    setOpenPaletteFor(null);
    setColorQuery('');
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleSelectZone = (zone: ObiageZoneId) => {
    setActiveZone(zone);
    setOpenPaletteFor(null);
    setColorQuery('');
  };

  const handleUpdateEditorState = (
    updater: (prev: ObiagePatternState) => ObiagePatternState
  ) => {
    if (mode === 'single') {
      setSinglePattern((prev) => updater(prev));
    } else {
      setTricolorBlocks((prev) => ({
        ...prev,
        [activeZone]: updater(prev[activeZone]),
      }));
    }
    setSubmitResult(null);
  };

  const handleRotateBlocks = () => {
    setTricolorBlocks((prev) => ({
      sideA: prev.sideB,
      center: prev.sideA,
      sideB: prev.center,
    }));
    setSubmitResult(null);
  };

  const handleShuffleColorsOnly = () => {
    const picked = pickRandomDistinctHexes(6);
    setTricolorBlocks((prev) => ({
      sideA: {
        ...prev.sideA,
        bgColor: picked[0],
        patternColor: picked[1],
      },
      center: {
        ...prev.center,
        bgColor: picked[2],
        patternColor: picked[3],
      },
      sideB: {
        ...prev.sideB,
        bgColor: picked[4],
        patternColor: picked[5],
      },
    }));
    setOpenPaletteFor(null);
    setSubmitResult(null);
  };

  const handleShuffleAll = () => {
    const patternPool: ObiagePatternType[] = [
      'plain',
      'plain',
      'stripe',
      'dot',
      'grid',
      'gingham',
      'checker',
    ];
    const picked = pickRandomDistinctHexes(6);
    const makeRandomBlock = (bg: string, pat: string): ObiagePatternState => {
      const pType = patternPool[randomInt(0, patternPool.length - 1)];
      const stripeDirs: StripeDirection[] = [
        'vertical',
        'horizontal',
        'diagonal',
      ];
      return {
        patternType: pType,
        stripeDir: stripeDirs[randomInt(0, stripeDirs.length - 1)],
        dotLayout: randomInt(0, 1) === 0 ? 'staggered' : 'grid',
        bgColor: bg,
        patternColor: pat,
        primaryMm: pType === 'dot' ? randomInt(3, 7) : randomInt(3, 12),
        secondaryMm: randomInt(4, 14),
      };
    };

    const nextA = makeRandomBlock(picked[0], picked[1]);
    const nextC = makeRandomBlock(picked[2], picked[3]);
    const nextB = makeRandomBlock(picked[4], picked[5]);

    setTricolorBlocks({ sideA: nextA, center: nextC, sideB: nextB });
    setOpenPaletteFor(null);
    setSubmitResult(null);
  };

  const handleApplyTricolorPreset = (preset: TricolorPreset) => {
    setMode('tricolor');
    setTricolorBlocks({
      sideA: { ...preset.blocks.sideA },
      center: { ...preset.blocks.center },
      sideB: { ...preset.blocks.sideB },
    });
    setTitle(preset.suggestedTitle);
    setOpenPaletteFor(null);
    setColorQuery('');
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleApplySinglePreset = (preset: SinglePreset) => {
    setMode('single');
    setSinglePattern({ ...preset.pattern });
    setTitle(preset.suggestedTitle);
    setOpenPaletteFor(null);
    setColorQuery('');
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleUpdateGroupField = useCallback(
    (
      id: ObiageLayerGroupId,
      field: 'rot' | 'scale' | 'shiftX' | 'shiftY',
      value: number
    ) => {
      setGroups((prev) =>
        prev.map((group) => {
          if (group.id !== id) return group;
          if (field === 'rot') return { ...group, rot: value };
          if (field === 'scale') return { ...group, scale: value };
          if (field === 'shiftX') return { ...group, shiftX: value };
          return { ...group, shiftY: value };
        })
      );
    },
    []
  );

  const handleApplyTestStripe = () => {
    const testStripe: ObiagePatternState = {
      patternType: 'stripe',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#17161a',
      primaryMm: 3,
      secondaryMm: 5,
    };
    if (mode === 'single') {
      setSinglePattern(testStripe);
    } else {
      setTricolorBlocks({
        sideA: { ...testStripe, patternColor: '#b94047' },
        center: { ...testStripe },
        sideB: { ...testStripe, patternColor: '#223a70' },
      });
    }
    setOpenPaletteFor(null);
  };

  const handleCopyGroupCode = async () => {
    const code = formatGroupsAsCode(groups, backDesatPct);
    try {
      await navigator.clipboard.writeText(code);
      setCopyGroupFeedback('copied');
    } catch {
      setCopyGroupFeedback('error');
    }

    if (groupCopyTimerRef.current !== null) {
      window.clearTimeout(groupCopyTimerRef.current);
    }
    groupCopyTimerRef.current = window.setTimeout(() => {
      setCopyGroupFeedback('idle');
    }, 2500);
  };

  const handleResetGroups = () => {
    setGroups(cloneGroups(INITIAL_OBIAGE_GROUPS));
    setBackDesatPct(INITIAL_BACK_DESAT_PCT);
  };

  const handleToggleAdjust = () => {
    setShowAdjustPanel((prev) => {
      const next = !prev;
      if (!next) setIsolateActive(false);
      return next;
    });
  };

  const handleFocusGroup = (id: ObiageLayerGroupId) => {
    setActiveGroupId(id);
    setShowAdjustPanel(true);
  };

  const handleRegenerateId = () => {
    setSerialNumber(createSerialId());
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleCopySpec = async () => {
    const text = [
      'ID: ' + (serialNumber || 'IRO-OBG'),
      '品名: ' + trimmedTitle,
      fullSpecSummary,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback('copied');
    } catch {
      setCopyFeedback('error');
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback('idle');
    }, 2500);
  };

  const handleDownloadPng = async () => {
    setIsExporting(true);
    setSubmitError(null);
    try {
      const dataUrl = await renderObiageCompositePngDataUrl({
        layers: renderLayers,
        groups,
        shadingOpacity,
        backDesatPct,
      });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download =
        (serialNumber || 'IRO-OBG') +
        '_' +
        (mode === 'tricolor' ? 'tricolor' : 'obiage') +
        '.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : '画像の保存に失敗しました。';
      setSubmitError(message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSubmitOrder = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitResult(null);

    try {
      const currentId = serialNumber || createSerialId();
      if (!serialNumber) {
        setSerialNumber(currentId);
      }

      const imageUrl = await renderObiageCompositePngDataUrl({
        layers: renderLayers,
        groups,
        shadingOpacity,
        backDesatPct,
      });

      const result = await processMakeshopOrder({
        title: trimmedTitle,
        serialNumber: currentId,
        imageUrl,
        itemType: 'obiage',
        creationMode: 'geometric',
        specSummary: fullSpecSummary,
      });

      if (!result.success) {
        throw new Error(result.message || 'データ送信に失敗しました。');
      }

      setSubmitResult({
        message:
          result.message ||
          '工房へのデータ送信が完了しました。仕様テキストはクリップボードにもコピーされています。',
        redirectUrl: result.redirectUrl,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'データ送信処理に失敗しました。時間をおいてもう一度お試しください。';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeEditorState =
    mode === 'single' ? singlePattern : tricolorBlocks[activeZone];
  const activeEditorOutput =
    mode === 'single' ? singleOutput : tricolorOutputs[activeZone];
  const activeZoneInfo =
    ZONE_META.find((z) => z.id === activeZone) ?? ZONE_META[0];
  const activeIsolateGroupId =
    showAdjustPanel && isolateActive ? activeGroupId : null;

  const editorSectionOffset = mode === 'tricolor' ? 2 : 1;
  const orderSectionNum =
    activeEditorState.patternType === 'plain'
      ? editorSectionOffset + 2
      : editorSectionOffset + 3;

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader subtitle="帯揚げ（単体・トリコロール）× 伝統色114色 × 幾何学6柄" />

      <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 flex flex-col lg:flex-row lg:gap-8 xl:gap-10 items-start">
        {/* 左側：純白プレビュー標本ステージ */}
        <div className="w-full lg:w-[56%] shrink-0 lg:sticky lg:top-20 z-30 flex flex-col gap-2.5">
          <div className="bg-white border border-neutral-200 overflow-hidden animate-fade-in">
            <div className="px-4 py-2.5 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 bg-white">
              <div className="inline-flex items-center gap-2.5">
                <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.08em] bg-neutral-950 text-white">
                  {mode === 'tricolor' ? 'トリコロール帯揚げ' : '帯揚げ'}
                </span>
                <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
                  {mode === 'tricolor'
                    ? '3-WAY / 35 : 102 : 35'
                    : 'SINGLE / ' + singleOutput.patternLabel}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden sm:inline font-mono text-[9.5px] tracking-[0.12em] text-neutral-400">
                  SHADING
                </span>
                <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                  {(
                    [
                      { id: 'none', label: 'なし' },
                      { id: 'weak', label: '弱' },
                      { id: 'strong', label: '強' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShadingMode(opt.id)}
                      className={
                        'px-2.5 py-0.5 text-[10.5px] tracking-[0.04em] transition-colors ' +
                        (shadingMode === opt.id
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:text-neutral-950')
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-2 border-b border-neutral-200 bg-neutral-50/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[10px] tracking-[0.12em] text-neutral-500 tabular-nums">
                  {serialNumber || 'SPECIMEN'}
                </span>
                <button
                  type="button"
                  onClick={handleRegenerateId}
                  className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 hover:text-neutral-950 underline underline-offset-2 transition-colors"
                >
                  REISSUE
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsZoomModalOpen(true)}
                className="shrink-0 font-mono text-[10px] tracking-[0.14em] text-neutral-500 hover:text-neutral-950 transition-colors flex items-center gap-1 py-0.5"
                title="拡大プレビュー"
              >
                <svg
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  aria-hidden="true"
                >
                  <path d="M9.5 2.5h4v4" />
                  <path d="M13.5 2.5l-4 4" />
                  <path d="M6.5 13.5h-4v-4" />
                  <path d="M2.5 13.5l4-4" />
                </svg>
                <span className="hidden sm:inline">ZOOM</span>
              </button>
            </div>

            <div className="bg-white relative flex flex-col items-center justify-center px-5 py-7 sm:px-10 sm:py-10 min-h-[340px] sm:min-h-[430px]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3.5 h-3 w-3 border-t border-l border-neutral-300"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-3.5 h-3 w-3 border-t border-r border-neutral-300"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-3.5 left-3.5 h-3 w-3 border-b border-l border-neutral-300"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-3.5 right-3.5 h-3 w-3 border-b border-r border-neutral-300"
              />

              <div className="w-full flex flex-col items-center animate-fade-in">
                <ObiagePreviewStage
                  layers={renderLayers}
                  groups={groups}
                  shadingOpacity={shadingOpacity}
                  backDesatPct={backDesatPct}
                  isolateGroupId={activeIsolateGroupId}
                  maxWidthClass="max-w-[460px]"
                  onImageError={markImageFailed}
                />
              </div>

              {missingImages.length > 0 && (
                <div className="mt-4 w-full max-w-[460px] border border-red-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-red-700">
                  次の画像ファイルが読み込めませんでした：
                  {missingImages.join(', ')}。public/ 直下に小文字 .png
                  で配置されているかご確認ください。
                </div>
              )}
            </div>

            {/* 3グループ角度ストリップ */}
            <div className="grid grid-cols-3 divide-x divide-neutral-200 border-t border-neutral-200 bg-neutral-50/40">
              {groups.map((group) => {
                const active = showAdjustPanel && activeGroupId === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => handleFocusGroup(group.id)}
                    className={
                      'px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ' +
                      (active ? 'bg-white' : 'hover:bg-white/70')
                    }
                  >
                    <div className="min-w-0 leading-tight">
                      <div className="font-mono text-[8.5px] tracking-[0.1em] text-neutral-400">
                        {group.id === 'back'
                          ? 'BACK -' + String(Math.round(backDesatPct)) + '%'
                          : group.id === 'right'
                            ? 'RIGHT'
                            : 'LEFT'}
                      </div>
                      <div className="truncate text-[11px] font-medium text-neutral-900 mt-0.5">
                        {group.shortLabel}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-500 tabular-nums shrink-0">
                      {formatSignedDeg(group.rot)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-neutral-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 tabular-nums">
                {mode === 'tricolor'
                  ? '5 LAYERS / 35:102:35 cm'
                  : '3 LAYERS / LOGICAL ' + String(OBIAGE_LOGICAL_WIDTH_MM) + 'mm'}
              </span>
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isExporting || missingImages.length > 0}
                className="px-2.5 py-1 text-[10.5px] border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950 hover:text-neutral-950 transition-colors disabled:opacity-40"
              >
                {isExporting ? '作成中...' : 'PNG保存'}
              </button>
            </div>
          </div>

          {/* トリコロール時：展開図バー＆結び方3通りミニ図解 */}
          {mode === 'tricolor' && (
            <TricolorDiagramCard
              blocks={tricolorBlocks}
              outputs={tricolorOutputs}
              activeZone={activeZone}
              onSelectZone={handleSelectZone}
              onRotate={handleRotateBlocks}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
                {mode === 'tricolor'
                  ? 'TRICOLOR / 3 BLOCKS'
                  : 'SINGLE / ROTATED MASK'}
              </span>
              <button
                type="button"
                onClick={handleToggleAdjust}
                className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950 transition-colors underline underline-offset-2"
              >
                {showAdjustPanel ? 'CLOSE ADJUST ×' : 'LAYER ADJUST'}
              </button>
            </div>
            <div className="flex items-center gap-3 text-[10.5px] text-neutral-500">
              <Link
                href="/"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                帯 →
              </Link>
              <Link
                href="/kimono"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                着物 →
              </Link>
              <Link
                href="/zori"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                草履 →
              </Link>
              <Link
                href="/haneri"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                半襟 →
              </Link>
            </div>
          </div>

          {showAdjustPanel && (
            <ObiageLayerAdjustPanel
              groups={groups}
              backDesatPct={backDesatPct}
              activeGroupId={activeGroupId}
              isolateActive={isolateActive}
              copyGroupFeedback={copyGroupFeedback}
              onSelectGroup={setActiveGroupId}
              onToggleIsolate={() => setIsolateActive((prev) => !prev)}
              onApplyTestStripe={handleApplyTestStripe}
              onUpdateField={handleUpdateGroupField}
              onUpdateBackDesat={setBackDesatPct}
              onCopyCode={handleCopyGroupCode}
              onReset={handleResetGroups}
            />
          )}
        </div>

        {/* 右側：フラット操作パネル */}
        <div className="w-full lg:w-[44%] flex flex-col gap-3 mt-5 lg:mt-0">
          {/* モード切替 */}
          <div className="bg-white border border-neutral-200 p-0.5 flex">
            <button
              type="button"
              onClick={() => handleSwitchMode('tricolor')}
              className={
                'flex-1 py-2.5 text-[11.5px] tracking-[0.06em] transition-colors flex items-center justify-center gap-1.5 ' +
                (mode === 'tricolor'
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-500 hover:text-neutral-950')
              }
            >
              <span className="font-mono text-[9.5px] opacity-60">A</span>
              <span>トリコロール（3面）</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('single')}
              className={
                'flex-1 py-2.5 text-[11.5px] tracking-[0.06em] transition-colors flex items-center justify-center gap-1.5 ' +
                (mode === 'single'
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-500 hover:text-neutral-950')
              }
            >
              <span className="font-mono text-[9.5px] opacity-60">B</span>
              <span>単体（無地・柄）</span>
            </button>
          </div>

          {/* プリセット */}
          <div className="bg-white border border-neutral-200 px-4 py-3.5 space-y-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] font-medium tracking-[0.08em] text-neutral-700">
                おすすめ{mode === 'tricolor' ? 'トリコロール' : '配色'}
              </span>
              <span className="font-mono text-[9px] tracking-[0.16em] text-neutral-400">
                PRESETS
              </span>
            </div>

            {mode === 'tricolor' ? (
              <div className="flex flex-wrap gap-1.5">
                {TRICOLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyTricolorPreset(preset)}
                    className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 transition-colors hover:border-neutral-950 hover:text-neutral-950"
                  >
                    <span className="flex shrink-0 border border-black/15">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5"
                        style={{ backgroundColor: preset.blocks.sideA.bgColor }}
                      />
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5"
                        style={{
                          backgroundColor: preset.blocks.center.bgColor,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5"
                        style={{ backgroundColor: preset.blocks.sideB.bgColor }}
                      />
                    </span>
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {SINGLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplySinglePreset(preset)}
                    className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 transition-colors hover:border-neutral-950 hover:text-neutral-950"
                  >
                    <span className="flex shrink-0 border border-black/15">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5"
                        style={{ backgroundColor: preset.pattern.bgColor }}
                      />
                      {preset.pattern.patternType !== 'plain' && (
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5"
                          style={{
                            backgroundColor: preset.pattern.patternColor,
                          }}
                        />
                      )}
                    </span>
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            {/* トリコロール時：編集ブロック選択 & シャッフル */}
            {mode === 'tricolor' && (
              <section className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                      01
                    </span>
                    <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                      編集する面を選ぶ
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleRotateBlocks}
                      className="font-mono text-[9.5px] tracking-[0.08em] border border-neutral-200 bg-white px-2 py-0.5 text-neutral-600 hover:border-neutral-950 hover:text-neutral-950 transition-colors"
                    >
                      ⇄ ROTATE
                    </button>
                    <button
                      type="button"
                      onClick={handleShuffleColorsOnly}
                      className="font-mono text-[9.5px] tracking-[0.08em] border border-neutral-200 bg-white px-2 py-0.5 text-neutral-600 hover:border-neutral-950 hover:text-neutral-950 transition-colors"
                    >
                      色シャッフル
                    </button>
                    <button
                      type="button"
                      onClick={handleShuffleAll}
                      className="font-mono text-[9.5px] tracking-[0.08em] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white hover:bg-neutral-800 transition-colors"
                    >
                      SHUFFLE
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {ZONE_META.map((zone) => {
                    const active = activeZone === zone.id;
                    const blockState = tricolorBlocks[zone.id];
                    const blockOut = tricolorOutputs[zone.id];
                    const swatchStyle = buildMiniStripStyle(
                      blockState.patternType,
                      blockOut,
                      0.55
                    );
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => handleSelectZone(zone.id)}
                        className={
                          'flex flex-col border text-left overflow-hidden transition-colors ' +
                          (active
                            ? 'border-neutral-950 ring-1 ring-neutral-950'
                            : 'border-neutral-200 hover:border-neutral-400')
                        }
                      >
                        <div
                          className="h-9 w-full border-b border-neutral-200/80"
                          style={swatchStyle}
                        />
                        <div className="px-2 py-2 bg-white space-y-0.5">
                          <div className="flex items-baseline justify-between gap-1">
                            <span className="text-[11px] font-medium text-neutral-950">
                              {zone.shortLabel}
                            </span>
                            <span className="font-mono text-[8.5px] text-neutral-400 tabular-nums">
                              {String(OBIAGE_ZONE_CM[zone.id])}cm
                            </span>
                          </div>
                          <div className="text-[9.5px] text-neutral-500 truncate">
                            {blockOut.patternLabel}・
                            {formatColorShort(blockState.bgColor)}
                          </div>
                          <div className="font-mono text-[8px] text-neutral-400 truncate">
                            {zone.partNote}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 柄・寸法・色エディタ（選択中の面、または単体） */}
            <ObiagePatternEditor
              state={activeEditorState}
              output={activeEditorOutput}
              sectionOffset={editorSectionOffset}
              headingPrefix={
                mode === 'tricolor' ? '【' + activeZoneInfo.shortLabel + '】' : ''
              }
              openPaletteFor={openPaletteFor}
              colorQuery={colorQuery}
              onSetOpenPaletteFor={setOpenPaletteFor}
              onColorQueryChange={setColorQuery}
              onUpdateState={handleUpdateEditorState}
            />

            {/* 記録・お仕立て */}
            <section className="p-5 sm:p-6 space-y-4 bg-neutral-50/40">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    {String(orderSectionNum).padStart(2, '0')}
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    名づける・お仕立て
                  </h2>
                </div>
                {serialNumber && (
                  <span className="font-mono text-[10px] tracking-[0.1em] text-neutral-400 tabular-nums">
                    {serialNumber}
                  </span>
                )}
              </div>

              <div>
                <label
                  htmlFor="obiage-title"
                  className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                >
                  NAME / この配色の名前
                </label>
                <input
                  id="obiage-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例：夕暮れソーダ、抹茶ティラミス"
                  className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="obiage-memo"
                  className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                >
                  NOTE / ご希望メモ（任意）
                </label>
                <textarea
                  id="obiage-memo"
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="切り替え比率の変更や柄出しのご要望があればご記入ください"
                  className="w-full border border-neutral-200 bg-white px-3 py-2 text-[12px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none"
                />
              </div>

              {submitError && (
                <div className="border border-red-200 bg-white px-3 py-2.5 text-[11px] leading-relaxed text-red-700">
                  {submitError}
                </div>
              )}

              {submitResult && (
                <div className="border border-neutral-300 bg-white p-3.5 text-[11.5px] text-neutral-900 space-y-2.5">
                  <p className="leading-relaxed">{submitResult.message}</p>
                  {submitResult.redirectUrl && (
                    <a
                      href={submitResult.redirectUrl}
                      className="inline-block bg-neutral-950 px-3.5 py-1.5 text-[11px] tracking-[0.06em] text-white hover:bg-neutral-800 transition-colors"
                    >
                      注文画面へ進む →
                    </a>
                  )}
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSubmitOrder}
                  disabled={isSubmitting || missingImages.length > 0}
                  className="w-full bg-neutral-950 py-3.5 px-4 text-center text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="block text-[13px] font-medium tracking-[0.1em]">
                    {isSubmitting
                      ? 'デザインデータを送信中...'
                      : 'この帯揚げで注文へ進む →'}
                  </span>
                  <span className="mt-0.5 block text-[10px] tracking-[0.06em] text-neutral-400">
                    工房へデータを送信して確認・注文画面へ
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopySpec}
                    className="border border-neutral-300 bg-white py-2.5 text-[11px] tracking-[0.06em] text-neutral-800 transition-colors hover:border-neutral-950"
                  >
                    {copyFeedback === 'copied'
                      ? 'コピー完了'
                      : copyFeedback === 'error'
                        ? 'コピー失敗'
                        : '仕様をコピー'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={isExporting || missingImages.length > 0}
                    className="border border-neutral-300 bg-white py-2.5 text-[11px] tracking-[0.06em] text-neutral-800 transition-colors hover:border-neutral-950 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isExporting ? '作成中...' : 'PNG画像を保存'}
                  </button>
                </div>
              </div>

              <p className="text-[10px] leading-relaxed text-neutral-400">
                ※画面上の色味はモニター環境により実物と異なって見える場合があります。
              </p>
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-200 bg-white">
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-3.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
          <span>IRO-LAB / 色の実験室</span>
          <span>OBIAGE SPECIFICATION</span>
        </div>
      </footer>

      {isZoomModalOpen && (
        <div
          style={{ zIndex: 99999 }}
          className="fixed inset-0 bg-white/95 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 animate-fade-in"
          onClick={() => setIsZoomModalOpen(false)}
        >
          <div
            className="relative w-full max-w-[680px] bg-white border border-neutral-200 p-5 sm:p-8 flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between mb-4 pb-3 border-b border-neutral-200">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                  ZOOM VIEW
                </span>
                <span className="text-xs font-medium text-neutral-950">
                  {trimmedTitle}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="font-mono text-[11px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>
            <div className="w-full max-w-[560px] aspect-square bg-white relative overflow-hidden">
              <ObiagePreviewStage
                layers={renderLayers}
                groups={groups}
                shadingOpacity={shadingOpacity}
                backDesatPct={backDesatPct}
                isolateGroupId={null}
                maxWidthClass="max-w-full"
                onImageError={markImageFailed}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

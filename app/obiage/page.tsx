'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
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
type QuadCornerKey = 'tl' | 'tr' | 'br' | 'bl';
type ObiagePatternType =
  | 'plain'
  | 'stripe'
  | 'dot'
  | 'grid'
  | 'gingham'
  | 'checker';
type ShadingMode = 'none' | 'weak' | 'strong';

interface Point2D {
  x: number;
  y: number;
}

interface HomographyMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  g: number;
  h: number;
  valid: boolean;
}

interface ObiageQuadCorners {
  tl: [number, number];
  tr: [number, number];
  br: [number, number];
  bl: [number, number];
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

// page.tsx のため export は付けず、調整後にこのブロックを上書きして確定する
const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = [
  {
    id: 'back',
    shortLabel: '01 裏面',
    label: '折り返し裏（中央の裏）',
    filesLabel: 'obiage01.png',
    quad: {
      tl: [68.0, 17.0],
      tr: [82.0, 19.0],
      br: [75.0, 32.0],
      bl: [64.0, 29.0],
    },
    widthMm: 120,
    lengthMm: 120,
    scale: 100,
    texRot: 0,
    shiftX: 0,
    shiftY: 0,
    segments: 8,
    flatRot: 40,
  },
  {
    id: 'right',
    shortLabel: '02・04 右面',
    label: '右面・本体（02 中央＋04 端A）',
    filesLabel: 'obiage02.png / obiage04.png',
    quad: {
      tl: [70.0, 15.0],
      tr: [102.0, 19.0],
      br: [55.0, 92.0],
      bl: [-3.0, 78.0],
    },
    widthMm: 160,
    lengthMm: 420,
    scale: 100,
    texRot: 0,
    shiftX: 0,
    shiftY: 0,
    segments: 14,
    flatRot: 40,
  },
  {
    id: 'left',
    shortLabel: '03・05 左面',
    label: '左羽根（03 中央＋05 端B）',
    filesLabel: 'obiage03.png / obiage05.png',
    quad: {
      tl: [73.0, 17.0],
      tr: [76.0, 26.0],
      br: [-3.0, 62.0],
      bl: [-3.0, 38.0],
    },
    widthMm: 150,
    lengthMm: 440,
    scale: 100,
    texRot: 0,
    shiftX: 0,
    shiftY: 0,
    segments: 14,
    flatRot: 52,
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

const ALL_OBIAGE_SRCS: string[] = [
  OBIAGE_IMAGES.back,
  OBIAGE_IMAGES.rightBase,
  OBIAGE_IMAGES.leftBase,
  OBIAGE_IMAGES.rightOverlay,
  OBIAGE_IMAGES.leftOverlay,
];

const GROUP_BADGE_NUMBERS: Record<ObiageLayerGroupId, string> = {
  back: '1',
  right: '2',
  left: '3',
};

const CORNER_META: Array<{ key: QuadCornerKey; label: string; short: string }> =
  [
    { key: 'tl', label: 'TL 奥・左（上端）', short: 'TL' },
    { key: 'tr', label: 'TR 奥・右（上端）', short: 'TR' },
    { key: 'br', label: 'BR 手前・右（下端）', short: 'BR' },
    { key: 'bl', label: 'BL 手前・左（下端）', short: 'BL' },
  ];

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
  patternType: 'stripe',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#f6f5ec', // 生成
  patternColor: '#163b5c', // 藍色
  primaryMm: 6,
  secondaryMm: 8,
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
    label: '鴇×青磁×生成',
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
    label: '縦縞（白練×漆黒）',
    suggestedTitle: '漆黒縦縞の帯揚げ',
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
    quad: {
      tl: [g.quad.tl[0], g.quad.tl[1]],
      tr: [g.quad.tr[0], g.quad.tr[1]],
      br: [g.quad.br[0], g.quad.br[1]],
      bl: [g.quad.bl[0], g.quad.bl[1]],
    },
    widthMm: g.widthMm,
    lengthMm: g.lengthMm,
    scale: g.scale,
    texRot: g.texRot,
    shiftX: g.shiftX,
    shiftY: g.shiftY,
    segments: g.segments,
    flatRot: g.flatRot,
  }));
}

function getQuadCorner(
  quad: ObiageQuadCorners,
  key: QuadCornerKey
): [number, number] {
  if (key === 'tl') return quad.tl;
  if (key === 'tr') return quad.tr;
  if (key === 'br') return quad.br;
  return quad.bl;
}

function withQuadCorner(
  quad: ObiageQuadCorners,
  key: QuadCornerKey,
  nextPt: [number, number]
): ObiageQuadCorners {
  const rx = Math.round(Math.max(-25, Math.min(125, nextPt[0])) * 10) / 10;
  const ry = Math.round(Math.max(-25, Math.min(125, nextPt[1])) * 10) / 10;
  const updated: [number, number] = [rx, ry];
  if (key === 'tl') return { ...quad, tl: updated };
  if (key === 'tr') return { ...quad, tr: updated };
  if (key === 'br') return { ...quad, br: updated };
  return { ...quad, bl: updated };
}

function formatTuple(pt: [number, number]): string {
  return '[' + pt[0].toFixed(1) + ', ' + pt[1].toFixed(1) + ']';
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
    lines.push('    quad: {');
    lines.push('      tl: ' + formatTuple(g.quad.tl) + ',');
    lines.push('      tr: ' + formatTuple(g.quad.tr) + ',');
    lines.push('      br: ' + formatTuple(g.quad.br) + ',');
    lines.push('      bl: ' + formatTuple(g.quad.bl) + ',');
    lines.push('    },');
    lines.push('    widthMm: ' + String(Math.round(g.widthMm)) + ',');
    lines.push('    lengthMm: ' + String(Math.round(g.lengthMm)) + ',');
    lines.push('    scale: ' + String(Math.round(g.scale)) + ',');
    lines.push('    texRot: ' + String(Math.round(g.texRot * 10) / 10) + ',');
    lines.push('    shiftX: ' + String(Math.round(g.shiftX * 10) / 10) + ',');
    lines.push('    shiftY: ' + String(Math.round(g.shiftY * 10) / 10) + ',');
    lines.push('    segments: ' + String(Math.round(g.segments)) + ',');
    lines.push('    flatRot: ' + String(Math.round(g.flatRot * 10) / 10) + ',');
    lines.push('  },');
  }
  lines.push('];');
  lines.push(
    'const INITIAL_BACK_DESAT_PCT = ' + String(Math.round(backDesatPct)) + ';'
  );
  return lines.join('\n');
}

// 単位正方形 [0,1]^2 を任意の4角形へ写す射影変換（3×3ホモグラフィ）
function computeUnitSquareToQuadHomography(
  quad: ObiageQuadCorners,
  width: number,
  height: number
): HomographyMatrix {
  const x0 = (quad.tl[0] / 100) * width;
  const y0 = (quad.tl[1] / 100) * height;
  const x1 = (quad.tr[0] / 100) * width;
  const y1 = (quad.tr[1] / 100) * height;
  const x2 = (quad.br[0] / 100) * width;
  const y2 = (quad.br[1] / 100) * height;
  const x3 = (quad.bl[0] / 100) * width;
  const y3 = (quad.bl[1] / 100) * height;

  const dx1 = x1 - x2;
  const dy1 = y1 - y2;
  const dx2 = x3 - x2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;

  if (Math.abs(sx) < 1e-5 && Math.abs(sy) < 1e-5) {
    return {
      a: x1 - x0,
      b: x2 - x1,
      c: x0,
      d: y1 - y0,
      e: y2 - y1,
      f: y0,
      g: 0,
      h: 0,
      valid: true,
    };
  }

  const denom = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denom) < 1e-5) {
    return { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, valid: false };
  }

  const g = (sx * dy2 - dx2 * sy) / denom;
  const h = (dx1 * sy - sx * dy1) / denom;
  if (!Number.isFinite(g) || !Number.isFinite(h)) {
    return { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, valid: false };
  }

  return {
    a: x1 - x0 + g * x1,
    b: x3 - x0 + h * x3,
    c: x0,
    d: y1 - y0 + g * y1,
    e: y3 - y0 + h * y3,
    f: y0,
    g,
    h,
    valid: true,
  };
}

function projectUnitToQuad(
  h: HomographyMatrix,
  quad: ObiageQuadCorners,
  u: number,
  v: number,
  width: number,
  height: number
): Point2D {
  if (h.valid) {
    const w = h.g * u + h.h * v + 1;
    if (Number.isFinite(w) && w > 0.05) {
      const x = (h.a * u + h.b * v + h.c) / w;
      const y = (h.d * u + h.e * v + h.f) / w;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        return { x, y };
      }
    }
  }

  // 角が交差した場合などのフォールバック（双線形補間）
  const mu = 1 - u;
  const mv = 1 - v;
  const x =
    (mu * mv * quad.tl[0] +
      u * mv * quad.tr[0] +
      u * v * quad.br[0] +
      mu * v * quad.bl[0]) *
    (width / 100);
  const y =
    (mu * mv * quad.tl[1] +
      u * mv * quad.tr[1] +
      u * v * quad.br[1] +
      mu * v * quad.bl[1]) *
    (height / 100);
  return { x, y };
}

function expandTriangleVertex(
  pt: Point2D,
  cx: number,
  cy: number,
  expandPx: number
): Point2D {
  const vx = pt.x - cx;
  const vy = pt.y - cy;
  const len = Math.hypot(vx, vy);
  if (len < 1e-4) return pt;
  return {
    x: pt.x + (vx / len) * expandPx,
    y: pt.y + (vy / len) * expandPx,
  };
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
  expandPx: number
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
  const destDet = dd1x * dd2y - dd2x * dd1y;
  if (Math.abs(destDet) < 0.05) return;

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
  const pad = Math.max(
    14,
    Math.abs(maxU - minU) * 0.35,
    Math.abs(maxV - minV) * 0.35
  );

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(e0.x, e0.y);
  ctx.lineTo(e1.x, e1.y);
  ctx.lineTo(e2.x, e2.y);
  ctx.closePath();
  ctx.clip();

  ctx.transform(a, b, c, d, e, f);
  ctx.fillStyle = pattern;
  ctx.fillRect(
    minU - pad,
    minV - pad,
    maxU - minU + pad * 2,
    maxV - minV + pad * 2
  );
  ctx.restore();
}

function mapFabricSourcePoint(
  u: number,
  v: number,
  group: ObiageLayerGroupSpec,
  tileSizeMm: number,
  tilePx: number
): Point2D {
  const xmm = (u - 0.5) * group.widthMm;
  const ymm = (v - 0.5) * group.lengthMm;
  const rad = (-group.texRot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = xmm * cos - ymm * sin;
  const ry = xmm * sin + ymm * cos;
  const effTileMm = Math.max(1, tileSizeMm * (group.scale / 100));
  return {
    x: (rx / effTileMm - group.shiftX / 100) * tilePx,
    y: (ry / effTileMm - group.shiftY / 100) * tilePx,
  };
}

function drawPerspectiveObiageLayer(params: {
  targetCtx: CanvasRenderingContext2D;
  width: number;
  height: number;
  maskImg: HTMLImageElement;
  tileCanvas: HTMLCanvasElement | null;
  patternType: ObiagePatternType;
  output: ObiagePatternOutput;
  group: ObiageLayerGroupSpec;
  fillMissingBg: boolean;
  perspEnabled: boolean;
  isBack: boolean;
  backDesatPct: number;
  applyDesatInCanvas: boolean;
  shadingOpacity: number;
  applyShadingInCanvas: boolean;
}) {
  const {
    targetCtx,
    width,
    height,
    maskImg,
    tileCanvas,
    patternType,
    output,
    group,
    fillMissingBg,
    perspEnabled,
    isBack,
    backDesatPct,
    applyDesatInCanvas,
    shadingOpacity,
    applyShadingInCanvas,
  } = params;

  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = width;
  layerCanvas.height = height;
  const lCtx = layerCanvas.getContext('2d');
  if (!lCtx) return;

  if (fillMissingBg || !perspEnabled) {
    lCtx.fillStyle = output.bgColor;
    lCtx.fillRect(0, 0, width, height);
  }

  if (perspEnabled) {
    if (patternType === 'plain') {
      if (!fillMissingBg) {
        lCtx.fillStyle = output.bgColor;
        lCtx.beginPath();
        lCtx.moveTo(
          (group.quad.tl[0] / 100) * width,
          (group.quad.tl[1] / 100) * height
        );
        lCtx.lineTo(
          (group.quad.tr[0] / 100) * width,
          (group.quad.tr[1] / 100) * height
        );
        lCtx.lineTo(
          (group.quad.br[0] / 100) * width,
          (group.quad.br[1] / 100) * height
        );
        lCtx.lineTo(
          (group.quad.bl[0] / 100) * width,
          (group.quad.bl[1] / 100) * height
        );
        lCtx.closePath();
        lCtx.fill();
      }
    } else if (tileCanvas) {
      const pattern = lCtx.createPattern(tileCanvas, 'repeat');
      if (pattern) {
        const h = computeUnitSquareToQuadHomography(group.quad, width, height);
        const vSegs = Math.max(4, Math.min(24, Math.round(group.segments)));
        const uSegs = Math.max(4, Math.min(16, Math.round(vSegs * 0.65)));
        const expandPx = Math.max(0.65, Math.min(width, height) * 0.0008);

        for (let j = 0; j < vSegs; j += 1) {
          const v0 = j / vSegs;
          const v1 = (j + 1) / vSegs;

          for (let i = 0; i < uSegs; i += 1) {
            const u0 = i / uSegs;
            const u1 = (i + 1) / uSegs;

            const d00 = projectUnitToQuad(h, group.quad, u0, v0, width, height);
            const d10 = projectUnitToQuad(h, group.quad, u1, v0, width, height);
            const d11 = projectUnitToQuad(h, group.quad, u1, v1, width, height);
            const d01 = projectUnitToQuad(h, group.quad, u0, v1, width, height);

            const s00 = mapFabricSourcePoint(
              u0,
              v0,
              group,
              output.tileSizeMm,
              tileCanvas.width
            );
            const s10 = mapFabricSourcePoint(
              u1,
              v0,
              group,
              output.tileSizeMm,
              tileCanvas.width
            );
            const s11 = mapFabricSourcePoint(
              u1,
              v1,
              group,
              output.tileSizeMm,
              tileCanvas.width
            );
            const s01 = mapFabricSourcePoint(
              u0,
              v1,
              group,
              output.tileSizeMm,
              tileCanvas.width
            );

            drawTexturedTriangle(
              lCtx,
              pattern,
              d00,
              d10,
              d11,
              s00,
              s10,
              s11,
              expandPx
            );
            drawTexturedTriangle(
              lCtx,
              pattern,
              d00,
              d11,
              d01,
              s00,
              s11,
              s01,
              expandPx
            );
          }
        }
      }
    }
  } else if (patternType !== 'plain' && tileCanvas) {
    const pattern = lCtx.createPattern(tileCanvas, 'repeat');
    if (pattern) {
      const tilePx = Math.max(
        4,
        width *
          (output.tileSizeMm / OBIAGE_LOGICAL_WIDTH_MM) *
          (group.scale / 100)
      );
      const k = tilePx / tileCanvas.width;
      const span = Math.ceil(Math.hypot(width, height));
      const drawSpan = span / k + tileCanvas.width;

      lCtx.save();
      lCtx.translate(width / 2, height / 2);
      lCtx.rotate(((group.flatRot + group.texRot) * Math.PI) / 180);
      lCtx.translate(
        (group.shiftX / 100) * width * 0.25,
        (group.shiftY / 100) * height * 0.25
      );
      lCtx.scale(k, k);
      lCtx.translate(-tileCanvas.width / 2, -tileCanvas.height / 2);
      lCtx.fillStyle = pattern;
      lCtx.fillRect(-drawSpan, -drawSpan, drawSpan * 2, drawSpan * 2);
      lCtx.restore();
    }
  }

  if (applyDesatInCanvas && isBack && backDesatPct > 0) {
    applyBacksideDesaturation(lCtx, width, height, backDesatPct);
  }

  if (applyShadingInCanvas && shadingOpacity > 0) {
    lCtx.save();
    lCtx.globalCompositeOperation = 'multiply';
    lCtx.globalAlpha = shadingOpacity;
    lCtx.drawImage(maskImg, 0, 0, width, height);
    lCtx.restore();
  }

  lCtx.globalCompositeOperation = 'destination-in';
  lCtx.drawImage(maskImg, 0, 0, width, height);

  targetCtx.drawImage(layerCanvas, 0, 0);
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
  perspEnabled: boolean;
}): Promise<string> {
  const { layers, groups, shadingOpacity, backDesatPct, perspEnabled } = params;
  const ordered = [...layers].sort((a, b) => a.z - b.z);
  const loadedImgs = await Promise.all(
    ordered.map((layer) => loadImage(layer.src))
  );

  const natW = loadedImgs[0]?.naturalWidth || 1000;
  const natH = loadedImgs[0]?.naturalHeight || 1000;
  const scaleExport = natW > 1600 ? 1600 / natW : 1;
  const width = Math.max(1, Math.round(natW * scaleExport));
  const height = Math.max(1, Math.round(natH * scaleExport));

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
    const group = groups.find((g) => g.id === layer.groupId) ?? groups[0];

    let tileCanvas: HTMLCanvasElement | null = null;
    if (layer.patternType !== 'plain') {
      const cacheKey = layer.output.svgDataUrl + '|' + layer.output.bgColor;
      tileCanvas = tileCache.get(cacheKey) ?? null;
      if (!tileCanvas) {
        tileCanvas = await createPatternTileCanvas(
          layer.output,
          TILE_CANVAS_SIZE
        );
        tileCache.set(cacheKey, tileCanvas);
      }
    }

    drawPerspectiveObiageLayer({
      targetCtx: ctx,
      width,
      height,
      maskImg,
      tileCanvas,
      patternType: layer.patternType,
      output: layer.output,
      group,
      fillMissingBg: true,
      perspEnabled,
      isBack: layer.isBack,
      backDesatPct,
      applyDesatInCanvas: true,
      shadingOpacity,
      applyShadingInCanvas: true,
    });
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

function ObiageWarpedCanvas({
  maskImg,
  tileCanvas,
  layer,
  group,
  fillMissingBg,
  perspEnabled,
  maxRenderSize,
}: {
  maskImg: HTMLImageElement;
  tileCanvas: HTMLCanvasElement | null;
  layer: ObiageRenderLayer;
  group: ObiageLayerGroupSpec;
  fillMissingBg: boolean;
  perspEnabled: boolean;
  maxRenderSize: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const natW = maskImg.naturalWidth || 1000;
    const natH = maskImg.naturalHeight || 1000;
    const targetW = Math.min(natW, maxRenderSize);
    const targetH = Math.max(1, Math.round(targetW * (natH / natW)));

    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frameId = window.requestAnimationFrame(() => {
      ctx.clearRect(0, 0, targetW, targetH);
      drawPerspectiveObiageLayer({
        targetCtx: ctx,
        width: targetW,
        height: targetH,
        maskImg,
        tileCanvas,
        patternType: layer.patternType,
        output: layer.output,
        group,
        fillMissingBg,
        perspEnabled,
        isBack: false,
        backDesatPct: 0,
        applyDesatInCanvas: false,
        shadingOpacity: 0,
        applyShadingInCanvas: false,
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [
    maskImg,
    tileCanvas,
    layer.patternType,
    layer.output,
    group,
    fillMissingBg,
    perspEnabled,
    maxRenderSize,
  ]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
    />
  );
}

function ObiageQuadOverlay({
  groups,
  activeGroupId,
  onSelectGroup,
  onUpdateCorner,
}: {
  groups: ObiageLayerGroupSpec[];
  activeGroupId: ObiageLayerGroupId;
  onSelectGroup: (id: ObiageLayerGroupId) => void;
  onUpdateCorner: (
    groupId: ObiageLayerGroupId,
    key: QuadCornerKey,
    nextPt: [number, number]
  ) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{
    groupId: ObiageLayerGroupId;
    key: QuadCornerKey;
  } | null>(null);
  const [draggingKey, setDraggingKey] = useState<QuadCornerKey | null>(null);

  const clientToPercent = (
    clientX: number,
    clientY: number
  ): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return [Math.max(-25, Math.min(125, x)), Math.max(-25, Math.min(125, y))];
  };

  const handleCornerPointerDown = (
    e: ReactPointerEvent<SVGCircleElement>,
    groupId: ObiageLayerGroupId,
    key: QuadCornerKey
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectGroup(groupId);
    dragRef.current = { groupId, key };
    setDraggingKey(key);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 合成イベント等で非対応の場合はスキップ
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = clientToPercent(e.clientX, e.clientY);
    if (!pt) return;
    onUpdateCorner(drag.groupId, drag.key, pt);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDraggingKey(null);
  };

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? groups[0];
  const activeH = computeUnitSquareToQuadHomography(
    activeGroup.quad,
    100,
    100
  );

  const gridLines: Array<{
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }> = [];
  const uLines = 4;
  const vLines = 6;
  for (let i = 1; i < uLines; i += 1) {
    const u = i / uLines;
    const a = projectUnitToQuad(activeH, activeGroup.quad, u, 0, 100, 100);
    const b = projectUnitToQuad(activeH, activeGroup.quad, u, 1, 100, 100);
    gridLines.push({ key: 'u-' + String(i), x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  for (let j = 1; j < vLines; j += 1) {
    const v = j / vLines;
    const a = projectUnitToQuad(activeH, activeGroup.quad, 0, v, 100, 100);
    const b = projectUnitToQuad(activeH, activeGroup.quad, 1, v, 100, 100);
    gridLines.push({ key: 'v-' + String(j), x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }

  const quadToPoints = (q: ObiageQuadCorners): string =>
    q.tl[0].toFixed(2) +
    ',' +
    q.tl[1].toFixed(2) +
    ' ' +
    q.tr[0].toFixed(2) +
    ',' +
    q.tr[1].toFixed(2) +
    ' ' +
    q.br[0].toFixed(2) +
    ',' +
    q.br[1].toFixed(2) +
    ' ' +
    q.bl[0].toFixed(2) +
    ',' +
    q.bl[1].toFixed(2);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="absolute inset-0 z-50 h-full w-full touch-none select-none overflow-visible"
    >
      {/* 非選択グループの枠 */}
      {groups.map((group) => {
        if (group.id === activeGroup.id) return null;
        const h = computeUnitSquareToQuadHomography(group.quad, 100, 100);
        const center = projectUnitToQuad(h, group.quad, 0.5, 0.5, 100, 100);
        return (
          <g
            key={group.id}
            onClick={() => onSelectGroup(group.id)}
            className="cursor-pointer"
          >
            <polygon
              points={quadToPoints(group.quad)}
              fill="rgba(115, 115, 115, 0.04)"
              stroke="#a3a3a3"
              strokeWidth="0.25"
              strokeDasharray="0.9 0.7"
            />
            <circle
              cx={center.x}
              cy={center.y}
              r="2.1"
              fill="#ffffff"
              stroke="#525252"
              strokeWidth="0.3"
            />
            <text
              x={center.x}
              y={center.y + 0.7}
              textAnchor="middle"
              fontSize="1.95"
              fontFamily="monospace"
              fill="#262626"
            >
              {GROUP_BADGE_NUMBERS[group.id]}
            </text>
          </g>
        );
      })}

      {/* 選択中グループの4点台形＆パースグリッド */}
      <g>
        <polygon
          points={quadToPoints(activeGroup.quad)}
          fill="rgba(10, 10, 10, 0.04)"
          stroke="#0a0a0a"
          strokeWidth="0.35"
        />
        {gridLines.map((line) => (
          <line
            key={line.key}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke="#0a0a0a"
            strokeOpacity="0.38"
            strokeWidth="0.2"
            strokeDasharray="0.8 0.6"
          />
        ))}

        {CORNER_META.map((item) => {
          const pt = getQuadCorner(activeGroup.quad, item.key);
          const isDragging = draggingKey === item.key;
          const half = isDragging ? 1.45 : 1.15;
          const labelY =
            item.key === 'tl' || item.key === 'tr' ? pt[1] - 2.3 : pt[1] + 3.8;

          return (
            <g key={item.key}>
              <rect
                x={pt[0] - half}
                y={pt[1] - half}
                width={half * 2}
                height={half * 2}
                fill={isDragging ? '#0a0a0a' : '#ffffff'}
                stroke="#0a0a0a"
                strokeWidth="0.4"
              />
              <text
                x={pt[0]}
                y={labelY}
                textAnchor="middle"
                fontSize="2.1"
                fontFamily="monospace"
                fill="#0a0a0a"
                stroke="#ffffff"
                strokeWidth="0.45"
                paintOrder="stroke fill"
              >
                {item.short}
              </text>
              <circle
                cx={pt[0]}
                cy={pt[1]}
                r="3.6"
                fill="transparent"
                onPointerDown={(e) =>
                  handleCornerPointerDown(e, activeGroup.id, item.key)
                }
                className="cursor-grab active:cursor-grabbing"
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function ObiagePreviewStage({
  layers,
  groups,
  maskImages,
  tileCanvases,
  shadingOpacity,
  backDesatPct,
  perspEnabled,
  isolateGroupId,
  showMeshOverlay,
  activeGroupId,
  onSelectGroup,
  onUpdateCorner,
  maxWidthClass,
  maxRenderSize,
  onImageError,
}: {
  layers: ObiageRenderLayer[];
  groups: ObiageLayerGroupSpec[];
  maskImages: Record<string, HTMLImageElement>;
  tileCanvases: Record<string, HTMLCanvasElement>;
  shadingOpacity: number;
  backDesatPct: number;
  perspEnabled: boolean;
  isolateGroupId: ObiageLayerGroupId | null;
  showMeshOverlay: boolean;
  activeGroupId: ObiageLayerGroupId;
  onSelectGroup: (id: ObiageLayerGroupId) => void;
  onUpdateCorner: (
    groupId: ObiageLayerGroupId,
    key: QuadCornerKey,
    nextPt: [number, number]
  ) => void;
  maxWidthClass: string;
  maxRenderSize: number;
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
        'relative aspect-square w-full mx-auto bg-white ' +
        (showMeshOverlay ? 'overflow-visible ' : 'overflow-hidden ') +
        maxWidthClass
      }
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {ordered.map((layer) => {
          const group =
            groups.find((g) => g.id === layer.groupId) ?? groups[0];
          const maskImg = maskImages[layer.src];
          const tileKey = layer.output.svgDataUrl + '|' + layer.output.bgColor;
          const tileCanvas = tileCanvases[tileKey] ?? null;
          const canDrawCanvas =
            Boolean(maskImg) &&
            (layer.patternType === 'plain' || Boolean(tileCanvas));

          const layerOpacity =
            isolateGroupId && isolateGroupId !== layer.groupId ? 0.15 : 1;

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

          const tilePct =
            ((layer.output.tileSizeMm * (group.scale / 100)) /
              (OBIAGE_LOGICAL_WIDTH_MM * 2.5)) *
            100;

          const cssFallbackFill: CSSProperties =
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
                    String(group.flatRot + group.texRot) +
                    'deg) translate(' +
                    String(group.shiftX * 0.4) +
                    '%, ' +
                    String(group.shiftY * 0.4) +
                    '%)',
                  transformOrigin: 'center center',
                };

          return (
            <div
              key={layer.id}
              className="pointer-events-none absolute inset-0 h-full w-full transition-opacity"
              style={{ zIndex: layer.z, opacity: layerOpacity }}
            >
              {showMeshOverlay && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                  style={{ ...maskStyle, backgroundColor: '#737373' }}
                />
              )}

              {canDrawCanvas && maskImg ? (
                <div
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  style={backFilterStyle}
                >
                  <ObiageWarpedCanvas
                    maskImg={maskImg}
                    tileCanvas={tileCanvas}
                    layer={layer}
                    group={group}
                    fillMissingBg={!showMeshOverlay}
                    perspEnabled={perspEnabled}
                    maxRenderSize={maxRenderSize}
                  />
                  {layer.isBack && backVeilOpacity > 0 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      style={{
                        ...maskStyle,
                        backgroundColor: '#f8f8f8',
                        opacity: backVeilOpacity,
                      }}
                    />
                  )}
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
                  style={{ ...maskStyle, ...backFilterStyle }}
                >
                  {layer.patternType === 'plain' ? (
                    <div className="h-full w-full" style={cssFallbackFill} />
                  ) : (
                    <div style={cssFallbackFill} />
                  )}
                </div>
              )}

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

      {showMeshOverlay && (
        <ObiageQuadOverlay
          groups={groups}
          activeGroupId={activeGroupId}
          onSelectGroup={onSelectGroup}
          onUpdateCorner={onUpdateCorner}
        />
      )}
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

      <div className="border-t border-neutral-200 pt-3.5 space-y-2.5">
        <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
          3-WAY STYLING / 結び方による表情の変化（正面イメージ）
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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

function ObiageMeshAdjustPanel({
  groups,
  backDesatPct,
  activeGroupId,
  isolateActive,
  copyGroupFeedback,
  onSelectGroup,
  onToggleIsolate,
  onApplyTestStripe,
  onUpdateCorner,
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
  onUpdateCorner: (
    groupId: ObiageLayerGroupId,
    key: QuadCornerKey,
    nextPt: [number, number]
  ) => void;
  onUpdateField: (
    id: ObiageLayerGroupId,
    field:
      | 'widthMm'
      | 'lengthMm'
      | 'scale'
      | 'texRot'
      | 'shiftX'
      | 'shiftY'
      | 'segments'
      | 'flatRot',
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
            帯揚げ 4点パース（台形メッシュ）調整
          </h4>
          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
            プレビュー上の四角ハンドル（TL/TR/BR/BL）をドラッグして布の4隅とパース線に合わせます。02・04 と 03・05 は同じ4点を共有するため、切り替え線の柄がズレずに連動します。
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

        {/* 4隅の座標スライダー */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {CORNER_META.map((item) => {
            const pt = getQuadCorner(activeGroup.quad, item.key);
            return (
              <div
                key={item.key}
                className="bg-white border border-neutral-200 p-2.5 space-y-2"
              >
                <div className="flex justify-between items-baseline text-[10px] tabular-nums">
                  <span className="font-medium text-neutral-800">
                    {item.label}
                  </span>
                  <span className="font-mono text-neutral-400">
                    {pt[0].toFixed(1)}, {pt[1].toFixed(1)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[9px] text-neutral-400 mb-1">
                      <span>X</span>
                      <span className="font-mono text-neutral-700">
                        {pt[0].toFixed(1)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-20"
                      max="120"
                      step="0.2"
                      value={pt[0]}
                      onChange={(e) =>
                        onUpdateCorner(activeGroup.id, item.key, [
                          Number(e.target.value),
                          pt[1],
                        ])
                      }
                      className="lab-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] text-neutral-400 mb-1">
                      <span>Y</span>
                      <span className="font-mono text-neutral-700">
                        {pt[1].toFixed(1)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-20"
                      max="120"
                      step="0.2"
                      value={pt[1]}
                      onChange={(e) =>
                        onUpdateCorner(activeGroup.id, item.key, [
                          pt[0],
                          Number(e.target.value),
                        ])
                      }
                      className="lab-slider"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 物理寸法・柄送り・回転 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5 pt-2 border-t border-neutral-200">
          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>WIDTH MM / 幅基準</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeGroup.widthMm))}mm
              </span>
            </div>
            <input
              type="range"
              min="60"
              max="400"
              step="5"
              value={activeGroup.widthMm}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'widthMm', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>LENGTH MM / 長さ基準</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeGroup.lengthMm))}mm
              </span>
            </div>
            <input
              type="range"
              min="60"
              max="800"
              step="5"
              value={activeGroup.lengthMm}
              onChange={(e) =>
                onUpdateField(
                  activeGroup.id,
                  'lengthMm',
                  Number(e.target.value)
                )
              }
              className="lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>SCALE / 柄倍率</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeGroup.scale))}%
              </span>
            </div>
            <input
              type="range"
              min="40"
              max="200"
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
              <span>SEGMENTS / 分割数</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeGroup.segments))}
              </span>
            </div>
            <input
              type="range"
              min="4"
              max="24"
              step="1"
              value={activeGroup.segments}
              onChange={(e) =>
                onUpdateField(
                  activeGroup.id,
                  'segments',
                  Number(e.target.value)
                )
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
              min="-50"
              max="50"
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
              min="-50"
              max="50"
              step="0.5"
              value={activeGroup.shiftY}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'shiftY', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>TEX ROT / 柄の追加回転</span>
              <span className="font-mono text-neutral-900">
                {formatSignedDeg(activeGroup.texRot)}
              </span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              step="0.5"
              value={activeGroup.texRot}
              onChange={(e) =>
                onUpdateField(activeGroup.id, 'texRot', Number(e.target.value))
              }
              className="lab-slider"
            />
            <div className="mt-2 flex gap-1">
              {QUICK_ROT_DEGREES.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onUpdateField(activeGroup.id, 'texRot', deg)}
                  className={
                    'flex-1 py-0.5 font-mono text-[9.5px] border transition-colors ' +
                    (Math.abs(activeGroup.texRot - deg) < 0.01
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-950')
                  }
                >
                  {formatSignedDeg(deg)}
                </button>
              ))}
            </div>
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
  const colorStep =
    state.patternType === 'plain' ? sectionOffset + 1 : sectionOffset + 2;

  return (
    <React.Fragment>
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
                  { value: 'vertical', label: '縦縞（長手）' },
                  { value: 'horizontal', label: '横縞（幅）' },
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
                    'flex-1 py-1 text-[10.5px] tracking-[0.02em] transition-colors ' +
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
  const [perspEnabled, setPerspEnabled] = useState<boolean>(true);
  const [backDesatPct, setBackDesatPct] = useState<number>(
    INITIAL_BACK_DESAT_PCT
  );
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [activeGroupId, setActiveGroupId] =
    useState<ObiageLayerGroupId>('right');
  const [isolateActive, setIsolateActive] = useState<boolean>(false);

  const [maskImages, setMaskImages] = useState<
    Record<string, HTMLImageElement>
  >({});
  const [tileCanvases, setTileCanvases] = useState<
    Record<string, HTMLCanvasElement>
  >({});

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

  const markImageFailed = useCallback((src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);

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

  // マスクPNG 5枚を初回に一括プリロード
  useEffect(() => {
    let cancelled = false;
    ALL_OBIAGE_SRCS.forEach((src) => {
      loadImage(src)
        .then((img) => {
          if (!cancelled) {
            setMaskImages((prev) => ({ ...prev, [src]: img }));
          }
        })
        .catch(() => {
          if (!cancelled) markImageFailed(src);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [markImageFailed]);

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
  }, [
    mode,
    singleOutput,
    singlePattern.patternType,
    tricolorOutputs,
    tricolorBlocks,
  ]);

  // 表示中の各柄のタイルCanvasをキャッシュ生成
  useEffect(() => {
    let cancelled = false;
    const needed = new Map<string, ObiagePatternOutput>();
    for (let i = 0; i < renderLayers.length; i += 1) {
      const layer = renderLayers[i];
      if (layer.patternType === 'plain') continue;
      const key = layer.output.svgDataUrl + '|' + layer.output.bgColor;
      if (!tileCanvases[key]) {
        needed.set(key, layer.output);
      }
    }

    if (needed.size === 0) return;

    needed.forEach((output, key) => {
      createPatternTileCanvas(output, TILE_CANVAS_SIZE)
        .then((canvas) => {
          if (!cancelled) {
            setTileCanvases((prev) =>
              prev[key] ? prev : { ...prev, [key]: canvas }
            );
          }
        })
        .catch(() => {
          // 読み込み失敗時はCSSフォールバック維持
        });
    });

    return () => {
      cancelled = true;
    };
  }, [renderLayers, tileCanvases]);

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

  const handleUpdateCorner = useCallback(
    (
      groupId: ObiageLayerGroupId,
      key: QuadCornerKey,
      nextPt: [number, number]
    ) => {
      setGroups((prev) =>
        prev.map((group) =>
          group.id === groupId
            ? { ...group, quad: withQuadCorner(group.quad, key, nextPt) }
            : group
        )
      );
    },
    []
  );

  const handleUpdateGroupField = useCallback(
    (
      id: ObiageLayerGroupId,
      field:
        | 'widthMm'
        | 'lengthMm'
        | 'scale'
        | 'texRot'
        | 'shiftX'
        | 'shiftY'
        | 'segments'
        | 'flatRot',
      value: number
    ) => {
      setGroups((prev) =>
        prev.map((group) => {
          if (group.id !== id) return group;
          if (field === 'widthMm') return { ...group, widthMm: value };
          if (field === 'lengthMm') return { ...group, lengthMm: value };
          if (field === 'scale') return { ...group, scale: value };
          if (field === 'texRot') return { ...group, texRot: value };
          if (field === 'shiftX') return { ...group, shiftX: value };
          if (field === 'shiftY') return { ...group, shiftY: value };
          if (field === 'segments') return { ...group, segments: value };
          return { ...group, flatRot: value };
        })
      );
    },
    []
  );

  const handleApplyTestStripe = () => {
    setPerspEnabled(true);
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
        perspEnabled,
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
        perspEnabled,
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

            <div className="px-4 py-2 border-b border-neutral-200 bg-neutral-50/60 flex flex-wrap items-center justify-between gap-2">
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

              <div className="flex items-center gap-3">
                <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setPerspEnabled(true)}
                    className={
                      'px-2 py-0.5 text-[10px] transition-colors ' +
                      (perspEnabled
                        ? 'bg-neutral-950 text-white font-medium'
                        : 'text-neutral-600 hover:text-neutral-950')
                    }
                  >
                    4点パース
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerspEnabled(false)}
                    className={
                      'px-2 py-0.5 text-[10px] transition-colors ' +
                      (!perspEnabled
                        ? 'bg-neutral-950 text-white font-medium'
                        : 'text-neutral-600 hover:text-neutral-950')
                    }
                  >
                    平面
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
            </div>

            <div className="bg-white relative flex flex-col items-center justify-center px-5 py-8 sm:px-12 sm:py-11 min-h-[360px] sm:min-h-[460px]">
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
                  maskImages={maskImages}
                  tileCanvases={tileCanvases}
                  shadingOpacity={shadingOpacity}
                  backDesatPct={backDesatPct}
                  perspEnabled={perspEnabled}
                  isolateGroupId={activeIsolateGroupId}
                  showMeshOverlay={showAdjustPanel && perspEnabled}
                  activeGroupId={activeGroupId}
                  onSelectGroup={setActiveGroupId}
                  onUpdateCorner={handleUpdateCorner}
                  maxWidthClass="max-w-[460px]"
                  maxRenderSize={900}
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

            {/* 3グループ選択ストリップ */}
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
                            ? 'RIGHT QUAD'
                            : 'LEFT QUAD'}
                      </div>
                      <div className="truncate text-[11px] font-medium text-neutral-900 mt-0.5">
                        {group.shortLabel}
                      </div>
                    </div>
                    <span className="font-mono text-[9.5px] text-neutral-500 tabular-nums shrink-0">
                      {String(Math.round(group.widthMm))}×
                      {String(Math.round(group.lengthMm))}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-neutral-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 tabular-nums">
                {mode === 'tricolor'
                  ? '5 LAYERS / 35:102:35 cm'
                  : '3 LAYERS / ' +
                    (perspEnabled ? 'PERSP MESH' : 'FLAT MASK')}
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
                {perspEnabled ? 'HOMOGRAPHY / 3 QUADS' : 'FLAT MODE'}
              </span>
              <button
                type="button"
                onClick={handleToggleAdjust}
                className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950 transition-colors underline underline-offset-2"
              >
                {showAdjustPanel ? 'CLOSE ADJUST ×' : 'MESH ADJUST'}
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
            <ObiageMeshAdjustPanel
              groups={groups}
              backDesatPct={backDesatPct}
              activeGroupId={activeGroupId}
              isolateActive={isolateActive}
              copyGroupFeedback={copyGroupFeedback}
              onSelectGroup={setActiveGroupId}
              onToggleIsolate={() => setIsolateActive((prev) => !prev)}
              onApplyTestStripe={handleApplyTestStripe}
              onUpdateCorner={handleUpdateCorner}
              onUpdateField={handleUpdateGroupField}
              onUpdateBackDesat={setBackDesatPct}
              onCopyCode={handleCopyGroupCode}
              onReset={handleResetGroups}
            />
          )}
        </div>

        {/* 右側：フラット操作パネル */}
        <div className="w-full lg:w-[44%] flex flex-col gap-3 mt-5 lg:mt-0">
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
                    className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.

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
type ObiagePatternType = 'plain' | 'stripe' | 'dot' | 'grid' | 'gingham' | 'checker';
type ShadingMode = 'none' | 'weak' | 'strong';
type GroupFieldKey = 'widthMm' | 'lengthMm' | 'scale' | 'texRot' | 'shiftX' | 'shiftY' | 'segments' | 'flatRot';

interface Point2D { x: number; y: number; }
interface HomographyMatrix { a: number; b: number; c: number; d: number; e: number; f: number; g: number; h: number; valid: boolean; }
interface ObiageQuadCorners { tl: [number, number]; tr: [number, number]; br: [number, number]; bl: [number, number]; }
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
interface TricolorBlocks { sideA: ObiagePatternState; center: ObiagePatternState; sideB: ObiagePatternState; }
interface TricolorPreset { id: string; label: string; suggestedTitle: string; blocks: TricolorBlocks; }
interface SinglePreset { id: string; label: string; suggestedTitle: string; pattern: ObiagePatternState; }
interface ObiageRenderLayer {
  id: string;
  src: string;
  z: number;
  groupId: ObiageLayerGroupId;
  output: ObiagePatternOutput;
  patternType: ObiagePatternType;
  isBack: boolean;
}

const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = [
  {
    id: 'back',
    shortLabel: '01 裏面',
    label: '折り返し裏（中央の裏）',
    filesLabel: 'obiage01.png',
    quad: { tl: [68.0, 17.0], tr: [82.0, 19.0], br: [75.0, 32.0], bl: [64.0, 29.0] },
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
    quad: { tl: [70.0, 15.0], tr: [102.0, 19.0], br: [55.0, 92.0], bl: [-3.0, 78.0] },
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
    quad: { tl: [73.0, 17.0], tr: [76.0, 26.0], br: [-3.0, 62.0], bl: [-3.0, 38.0] },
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
const GROUP_BADGE_NUMBERS: Record<ObiageLayerGroupId, string> = { back: '1', right: '2', left: '3' };
const CORNER_META: Array<{ key: QuadCornerKey; label: string; short: string }> = [
  { key: 'tl', label: 'TL 奥・左', short: 'TL' },
  { key: 'tr', label: 'TR 奥・右', short: 'TR' },
  { key: 'br', label: 'BR 手前・右', short: 'BR' },
  { key: 'bl', label: 'BL 手前・左', short: 'BL' },
];

const OBIAGE_TOTAL_LENGTH_CM = 172;
const OBIAGE_WIDTH_CM = 28.5;
const OBIAGE_ZONE_CM: Record<ObiageZoneId, number> = { sideA: 35, center: 102, sideB: 35 };
const OBIAGE_LOGICAL_WIDTH_MM = 420;
const TILE_CANVAS_SIZE = 384;
const QUICK_ROT_DEGREES: number[] = [-90, 0, 90, 180];
const SHADING_OPACITY: Record<ShadingMode, number> = { none: 0, weak: 0.55, strong: 0.95 };

const PATTERN_OPTIONS: Array<{ value: ObiagePatternType; label: string }> = [
  { value: 'plain', label: '無地' },
  { value: 'stripe', label: '縞' },
  { value: 'dot', label: '水玉' },
  { value: 'grid', label: '格子' },
  { value: 'gingham', label: 'ギンガム' },
  { value: 'checker', label: '市松' },
];
const PATTERN_LABELS: Record<ObiagePatternType, string> = {
  plain: '無地', stripe: '縞', dot: '水玉', grid: '格子', gingham: 'ギンガム', checker: '市松',
};
const ZONE_META: Array<{ id: ObiageZoneId; shortLabel: string; label: string; partNote: string }> = [
  { id: 'sideA', shortLabel: '端A', label: '端A（35cm）', partNote: '04 手前' },
  { id: 'center', shortLabel: '中央', label: '中央（102cm）', partNote: '02・03・01裏' },
  { id: 'sideB', shortLabel: '端B', label: '端B（35cm）', partNote: '05 左端' },
];

const mkPat = (
  patternType: ObiagePatternType,
  bgColor: string,
  patternColor: string,
  primaryMm: number,
  secondaryMm: number,
  stripeDir: StripeDirection = 'vertical',
  dotLayout: DotLayout = 'staggered'
): ObiagePatternState => ({ patternType, stripeDir, dotLayout, bgColor, patternColor, primaryMm, secondaryMm });

const DEFAULT_TRICOLOR_BLOCKS: TricolorBlocks = {
  sideA: mkPat('dot', '#7ebea5', '#f3f3f2', 4, 9),
  center: mkPat('plain', '#f6f5ec', '#163b5c', 10, 10),
  sideB: mkPat('stripe', '#f3f3f2', '#b94047', 4, 6, 'horizontal'),
};
const DEFAULT_SINGLE_PATTERN: ObiagePatternState = mkPat('stripe', '#f6f5ec', '#163b5c', 6, 8);

const TRICOLOR_PRESETS: TricolorPreset[] = [
  { id: 'mix-dot-stripe', label: '水玉×無地×縞', suggestedTitle: '青磁水玉と臙脂縞のトリコロール', blocks: { sideA: { ...DEFAULT_TRICOLOR_BLOCKS.sideA }, center: { ...DEFAULT_TRICOLOR_BLOCKS.center }, sideB: { ...DEFAULT_TRICOLOR_BLOCKS.sideB } } },
  { id: 'classic-no3', label: '山吹×紅×漆黒', suggestedTitle: '山吹と紅のトリコロール', blocks: { sideA: mkPat('plain', '#e6b422', '#17161a', 8, 8), center: mkPat('plain', '#a22041', '#f3f3f2', 8, 8), sideB: mkPat('plain', '#17161a', '#f3f3f2', 8, 8) } },
  { id: 'pastel-toki', label: '鴇×青磁×生成', suggestedTitle: '鴇と青磁のトリコロール', blocks: { sideA: mkPat('plain', '#f4b3c2', '#f3f3f2', 6, 8), center: mkPat('plain', '#7ebea5', '#f3f3f2', 6, 8), sideB: mkPat('plain', '#f2eada', '#b94047', 6, 8) } },
  { id: 'modern-ichimatsu', label: '紺×白練×市松', suggestedTitle: '紺と市松のトリコロール', blocks: { sideA: mkPat('plain', '#223a70', '#f3f3f2', 10, 10), center: mkPat('plain', '#f3f3f2', '#17161a', 10, 10), sideB: mkPat('checker', '#f6f5ec', '#17161a', 10, 10) } },
  { id: 'grid-enji', label: '臙脂×生成×紺格子', suggestedTitle: '臙脂と紺格子のトリコロール', blocks: { sideA: mkPat('plain', '#b94047', '#f3f3f2', 3, 10), center: mkPat('plain', '#f6f5ec', '#223a70', 3, 10), sideB: mkPat('grid', '#f3f3f2', '#223a70', 2, 10) } },
];
const SINGLE_PRESETS: SinglePreset[] = [
  { id: 's-plain', label: '生成 無地', suggestedTitle: '生成の無地帯揚げ', pattern: mkPat('plain', '#f6f5ec', '#163b5c', 10, 10) },
  { id: 's-checker', label: '市松（生成×藍）', suggestedTitle: '藍色の市松帯揚げ', pattern: mkPat('checker', '#f6f5ec', '#163b5c', 10, 10) },
  { id: 's-stripe', label: '縦縞（白練×漆黒）', suggestedTitle: '漆黒縦縞の帯揚げ', pattern: mkPat('stripe', '#f3f3f2', '#17161a', 4, 6) },
  { id: 's-dot', label: '水玉（青磁×白練）', suggestedTitle: '青磁水玉の帯揚げ', pattern: mkPat('dot', '#7ebea5', '#f3f3f2', 4, 9) },
  { id: 's-grid', label: '格子（白練×紺）', suggestedTitle: '紺格子の帯揚げ', pattern: mkPat('grid', '#f3f3f2', '#223a70', 2, 12) },
];

const cloneGroups = (groups: ObiageLayerGroupSpec[]): ObiageLayerGroupSpec[] =>
  groups.map((g) => ({
    ...g,
    quad: { tl: [g.quad.tl[0], g.quad.tl[1]], tr: [g.quad.tr[0], g.quad.tr[1]], br: [g.quad.br[0], g.quad.br[1]], bl: [g.quad.bl[0], g.quad.bl[1]] },
  }));

const getQuadCorner = (quad: ObiageQuadCorners, key: QuadCornerKey): [number, number] => quad[key];
const withQuadCorner = (quad: ObiageQuadCorners, key: QuadCornerKey, nextPt: [number, number]): ObiageQuadCorners => ({
  ...quad,
  [key]: [Math.round(Math.max(-25, Math.min(125, nextPt[0])) * 10) / 10, Math.round(Math.max(-25, Math.min(125, nextPt[1])) * 10) / 10],
});
const fmtTuple = (pt: [number, number]): string => '[' + pt[0].toFixed(1) + ', ' + pt[1].toFixed(1) + ']';
const fmtSignedDeg = (deg: number): string => {
  const r = Math.round(deg * 10) / 10;
  return (r > 0 ? '+' : '') + String(r) + '°';
};

function formatGroupsAsCode(groups: ObiageLayerGroupSpec[], backDesatPct: number): string {
  const lines = ['const INITIAL_OBIAGE_GROUPS: ObiageLayerGroupSpec[] = ['];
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

function computeHomography(quad: ObiageQuadCorners, width: number, height: number): HomographyMatrix {
  const x0 = (quad.tl[0] / 100) * width, y0 = (quad.tl[1] / 100) * height;
  const x1 = (quad.tr[0] / 100) * width, y1 = (quad.tr[1] / 100) * height;
  const x2 = (quad.br[0] / 100) * width, y2 = (quad.br[1] / 100) * height;
  const x3 = (quad.bl[0] / 100) * width, y3 = (quad.bl[1] / 100) * height;
  const dx1 = x1 - x2, dy1 = y1 - y2, dx2 = x3 - x2, dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  if (Math.abs(sx) < 1e-5 && Math.abs(sy) < 1e-5) {
    return { a: x1 - x0, b: x2 - x1, c: x0, d: y1 - y0, e: y2 - y1, f: y0, g: 0, h: 0, valid: true };
  }
  const denom = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denom) < 1e-5) return { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, valid: false };
  const g = (sx * dy2 - dx2 * sy) / denom;
  const h = (dx1 * sy - sx * dy1) / denom;
  if (!Number.isFinite(g) || !Number.isFinite(h)) return { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, valid: false };
  return { a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0, d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0, g, h, valid: true };
}

function projectQuad(h: HomographyMatrix, q: ObiageQuadCorners, u: number, v: number, width: number, height: number): Point2D {
  if (h.valid) {
    const w = h.g * u + h.h * v + 1;
    if (Number.isFinite(w) && w > 0.05) {
      const x = (h.a * u + h.b * v + h.c) / w;
      const y = (h.d * u + h.e * v + h.f) / w;
      if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
    }
  }
  const mu = 1 - u, mv = 1 - v;
  return {
    x: (mu * mv * q.tl[0] + u * mv * q.tr[0] + u * v * q.br[0] + mu * v * q.bl[0]) * (width / 100),
    y: (mu * mv * q.tl[1] + u * mv * q.tr[1] + u * v * q.br[1] + mu * v * q.bl[1]) * (height / 100),
  };
}

function expandPt(pt: Point2D, cx: number, cy: number, px: number): Point2D {
  const vx = pt.x - cx, vy = pt.y - cy, len = Math.hypot(vx, vy);
  return len < 1e-4 ? pt : { x: pt.x + (vx / len) * px, y: pt.y + (vy / len) * px };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  pattern: CanvasPattern,
  d0: Point2D, d1: Point2D, d2: Point2D,
  s0: Point2D, s1: Point2D, s2: Point2D,
  expandPx: number
) {
  const ds1x = s1.x - s0.x, ds1y = s1.y - s0.y, ds2x = s2.x - s0.x, ds2y = s2.y - s0.y;
  const det = ds1x * ds2y - ds2x * ds1y;
  if (Math.abs(det) < 1e-5) return;
  const dd1x = d1.x - d0.x, dd1y = d1.y - d0.y, dd2x = d2.x - d0.x, dd2y = d2.y - d0.y;
  if (Math.abs(dd1x * dd2y - dd2x * dd1y) < 0.05) return;

  const a = (dd1x * ds2y - dd2x * ds1y) / det;
  const b = (dd1y * ds2y - dd2y * ds1y) / det;
  const c = (dd2x * ds1x - dd1x * ds2x) / det;
  const d = (dd2y * ds1x - dd1y * ds2x) / det;
  const e = d0.x - a * s0.x - c * s0.y;
  const f = d0.y - b * s0.x - d * s0.y;

  const cx = (d0.x + d1.x + d2.x) / 3, cy = (d0.y + d1.y + d2.y) / 3;
  const e0 = expandPt(d0, cx, cy, expandPx), e1 = expandPt(d1, cx, cy, expandPx), e2 = expandPt(d2, cx, cy, expandPx);
  const minU = Math.min(s0.x, s1.x, s2.x), maxU = Math.max(s0.x, s1.x, s2.x);
  const minV = Math.min(s0.y, s1.y, s2.y), maxV = Math.max(s0.y, s1.y, s2.y);
  const pad = Math.max(14, (maxU - minU) * 0.35, (maxV - minV) * 0.35);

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

function mapFabricPt(u: number, v: number, g: ObiageLayerGroupSpec, tileSizeMm: number, tilePx: number): Point2D {
  const xmm = (u - 0.5) * g.widthMm, ymm = (v - 0.5) * g.lengthMm;
  const rad = (-g.texRot * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const rx = xmm * cos - ymm * sin, ry = xmm * sin + ymm * cos;
  const effMm = Math.max(1, tileSizeMm * (g.scale / 100));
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
      const nr = luma + (r - luma) * sat;
      const ng = luma + (g - luma) * sat;
      const nb = luma + (b - luma) * sat;
      data[i] = Math.round(nr + (248 - nr) * veil);
      data[i + 1] = Math.round(ng + (248 - ng) * veil);
      data[i + 2] = Math.round(nb + (248 - nb) * veil);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    ctx.save();
    ctx.fillStyle = 'rgba(245,245,245,' + (ratio * 0.38).toFixed(2) + ')';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawPerspectiveLayer(p: {
  targetCtx: CanvasRenderingContext2D;
  scratch: HTMLCanvasElement;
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
  applyDesat: boolean;
  shadingOpacity: number;
  applyShading: boolean;
}) {
  const { targetCtx, scratch, width, height, maskImg, tileCanvas, patternType, output, group, fillMissingBg, perspEnabled, isBack, backDesatPct, applyDesat, shadingOpacity, applyShading } = p;
  if (scratch.width !== width) scratch.width = width;
  if (scratch.height !== height) scratch.height = height;
  const lCtx = scratch.getContext('2d');
  if (!lCtx) return;

  lCtx.setTransform(1, 0, 0, 1, 0, 0);
  lCtx.globalCompositeOperation = 'source-over';
  lCtx.globalAlpha = 1;
  lCtx.clearRect(0, 0, width, height);

  if (fillMissingBg || !perspEnabled) {
    lCtx.fillStyle = output.bgColor;
    lCtx.fillRect(0, 0, width, height);
  }

  if (perspEnabled) {
    if (patternType === 'plain') {
      if (!fillMissingBg) {
        lCtx.fillStyle = output.bgColor;
        lCtx.beginPath();
        lCtx.moveTo((group.quad.tl[0] / 100) * width, (group.quad.tl[1] / 100) * height);
        lCtx.lineTo((group.quad.tr[0] / 100) * width, (group.quad.tr[1] / 100) * height);
        lCtx.lineTo((group.quad.br[0] / 100) * width, (group.quad.br[1] / 100) * height);
        lCtx.lineTo((group.quad.bl[0] / 100) * width, (group.quad.bl[1] / 100) * height);
        lCtx.closePath();
        lCtx.fill();
      }
    } else if (tileCanvas) {
      const pattern = lCtx.createPattern(tileCanvas, 'repeat');
      if (pattern) {
        const h = computeHomography(group.quad, width, height);
        const vSegs = Math.max(4, Math.min(24, Math.round(group.segments)));
        const uSegs = Math.max(4, Math.min(16, Math.round(vSegs * 0.65)));
        const expandPx = Math.max(0.65, Math.min(width, height) * 0.0008);
        for (let j = 0; j < vSegs; j += 1) {
          const v0 = j / vSegs, v1 = (j + 1) / vSegs;
          for (let i = 0; i < uSegs; i += 1) {
            const u0 = i / uSegs, u1 = (i + 1) / uSegs;
            const d00 = projectQuad(h, group.quad, u0, v0, width, height);
            const d10 = projectQuad(h, group.quad, u1, v0, width, height);
            const d11 = projectQuad(h, group.quad, u1, v1, width, height);
            const d01 = projectQuad(h, group.quad, u0, v1, width, height);
            const s00 = mapFabricPt(u0, v0, group, output.tileSizeMm, tileCanvas.width);
            const s10 = mapFabricPt(u1, v0, group, output.tileSizeMm, tileCanvas.width);
            const s11 = mapFabricPt(u1, v1, group, output.tileSizeMm, tileCanvas.width);
            const s01 = mapFabricPt(u0, v1, group, output.tileSizeMm, tileCanvas.width);
            drawTexturedTriangle(lCtx, pattern, d00, d10, d11, s00, s10, s11, expandPx);
            drawTexturedTriangle(lCtx, pattern, d00, d11, d01, s00, s11, s01, expandPx);
          }
        }
      }
    }
  } else if (patternType !== 'plain' && tileCanvas) {
    const pattern = lCtx.createPattern(tileCanvas, 'repeat');
    if (pattern) {
      const tilePx = Math.max(4, width * (output.tileSizeMm / OBIAGE_LOGICAL_WIDTH_MM) * (group.scale / 100));
      const k = tilePx / tileCanvas.width;
      const drawSpan = Math.ceil(Math.hypot(width, height)) / k + tileCanvas.width;
      lCtx.save();
      lCtx.translate(width / 2, height / 2);
      lCtx.rotate(((group.flatRot + group.texRot) * Math.PI) / 180);
      lCtx.translate((group.shiftX / 100) * width * 0.25, (group.shiftY / 100) * height * 0.25);
      lCtx.scale(k, k);
      lCtx.translate(-tileCanvas.width / 2, -tileCanvas.height / 2);
      lCtx.fillStyle = pattern;
      lCtx.fillRect(-drawSpan, -drawSpan, drawSpan * 2, drawSpan * 2);
      lCtx.restore();
    }
  }

  if (applyDesat && isBack && backDesatPct > 0) applyBacksideDesaturation(lCtx, width, height, backDesatPct);
  if (applyShading && shadingOpacity > 0) {
    lCtx.save();
    lCtx.globalCompositeOperation = 'multiply';
    lCtx.globalAlpha = shadingOpacity;
    lCtx.drawImage(maskImg, 0, 0, width, height);
    lCtx.restore();
  }
  lCtx.globalCompositeOperation = 'destination-in';
  lCtx.drawImage(maskImg, 0, 0, width, height);
  targetCtx.drawImage(scratch, 0, 0);
}

const createSerialId = (): string => 'IRO-OBG-' + String(Math.floor(1000 + Math.random() * 9000));
const getMasterColorName = (hex: string): string | undefined => {
  const f = TRADITIONAL_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  return f ? f.name.split(' ')[0] : undefined;
};
const getColorReading = (hex: string): string => {
  const f = TRADITIONAL_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  if (!f) return '';
  const s = f.name.indexOf('('), e = f.name.indexOf(')');
  return s >= 0 && e > s ? f.name.slice(s + 1, e) : '';
};
const formatColorShort = (hex: string): string => getColorByHex(hex)?.name ?? getMasterColorName(hex) ?? hex.toUpperCase();
const formatColorSpec = (hex: string): string => {
  const meta = getColorByHex(hex);
  if (meta) return meta.name + ' (#' + meta.code + ') ' + hex.toUpperCase();
  const m = getMasterColorName(hex);
  return m ? m + ' ' + hex.toUpperCase() : hex.toUpperCase();
};
const randomInt = (min: number, max: number): number => Math.floor(min + Math.random() * (max - min + 1));

function pickRandomDistinctHexes(count: number): string[] {
  const copy = TRADITIONAL_COLORS.map((c) => c.hex);
  if (copy.length === 0) return ['#f6f5ec', '#163b5c', '#b94047'];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
  }
  return Array.from({ length: count }, (_, k) => copy[k % copy.length]);
}

function buildObiagePatternOutput(state: ObiagePatternState): ObiagePatternOutput {
  const { patternType, stripeDir, dotLayout, bgColor, patternColor, primaryMm, secondaryMm } = state;
  const period = primaryMm + secondaryMm;
  let svgString = '';
  let tileSizeMm = 20;
  let sizeDetail = '';

  if (patternType === 'plain') {
    svgString = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="' + bgColor + '"/></svg>';
    tileSizeMm = 100;
  } else if (patternType === 'stripe') {
    svgString = generateStripeSvg({ direction: stripeDir, lineWidth: primaryMm, gap: secondaryMm, bgColor, stripeColor: patternColor });
    tileSizeMm = stripeDir === 'diagonal' ? period * 2 : period;
    sizeDetail = (stripeDir === 'vertical' ? '縦縞' : stripeDir === 'horizontal' ? '横縞' : '斜め縞') + ' / 線幅 ' + primaryMm + 'mm・間隔 ' + secondaryMm + 'mm';
  } else if (patternType === 'dot') {
    svgString = generateDotSvg({ layout: dotLayout, radius: primaryMm, gap: secondaryMm, bgColor, dotColor: patternColor });
    tileSizeMm = primaryMm * 2 + secondaryMm;
    sizeDetail = (dotLayout === 'staggered' ? '千鳥' : '正方格子') + ' / 直径 ' + (primaryMm * 2) + 'mm・間隔 ' + secondaryMm + 'mm';
  } else if (patternType === 'grid') {
    svgString = generateGridSvg({ lineWidth: primaryMm, gap: secondaryMm, bgColor, gridColor: patternColor });
    tileSizeMm = period;
    sizeDetail = '線幅 ' + primaryMm + 'mm・間隔 ' + secondaryMm + 'mm';
  } else if (patternType === 'gingham') {
    svgString = generateGinghamSvg({ lineWidth: primaryMm, gap: secondaryMm, bgColor, checkColor: patternColor });
    tileSizeMm = period;
    sizeDetail = '線幅 ' + primaryMm + 'mm・間隔 ' + secondaryMm + 'mm';
  } else {
    svgString = generateCheckerSvg({ blockSize: primaryMm, bgColor, checkColor: patternColor });
    tileSizeMm = primaryMm * 2;
    sizeDetail = '1マス ' + primaryMm + 'mm角';
  }

  const svgDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
  const patternLabel = PATTERN_LABELS[patternType];
  const specSummary =
    patternType === 'plain'
      ? '柄種: 無地 / 色: ' + formatColorSpec(bgColor)
      : '柄種: ' + patternLabel + '（' + sizeDetail + ' / 1リピート ' + tileSizeMm + 'mm角）\n地色: ' + formatColorSpec(bgColor) + '\n柄色: ' + formatColorSpec(patternColor);
  return { svgDataUrl, tileSizeMm, bgColor, patternLabel, specSummary };
}

function buildMiniStripStyle(patternType: ObiagePatternType, output: ObiagePatternOutput, scale = 0.8): CSSProperties {
  if (patternType === 'plain') return { backgroundColor: output.bgColor };
  const px = Math.max(8, Math.min(30, Math.round(output.tileSizeMm * scale)));
  return { backgroundColor: output.bgColor, backgroundImage: 'url("' + output.svgDataUrl + '")', backgroundRepeat: 'repeat', backgroundPosition: 'center', backgroundSize: px + 'px ' + px + 'px' };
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

async function createPatternTileCanvas(output: ObiagePatternOutput, size: number): Promise<HTMLCanvasElement> {
  const img = await loadImage(output.svgDataUrl);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = output.bgColor;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
  }
  return c;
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
  const loadedImgs = await Promise.all(ordered.map((l) => loadImage(l.src)));
  const natW = loadedImgs[0]?.naturalWidth || 1000;
  const natH = loadedImgs[0]?.naturalHeight || 1000;
  const k = natW > 1600 ? 1600 / natW : 1;
  const width = Math.max(1, Math.round(natW * k));
  const height = Math.max(1, Math.round(natH * k));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('合成用キャンバスの初期化に失敗しました。');
  const scratch = document.createElement('canvas');
  const tileCache = new Map<string, HTMLCanvasElement>();

  for (let i = 0; i < ordered.length; i += 1) {
    const layer = ordered[i];
    const group = groups.find((g) => g.id === layer.groupId) ?? groups[0];
    let tileCanvas: HTMLCanvasElement | null = null;
    if (layer.patternType !== 'plain') {
      const key = layer.output.svgDataUrl + '|' + layer.output.bgColor;
      tileCanvas = tileCache.get(key) ?? null;
      if (!tileCanvas) {
        tileCanvas = await createPatternTileCanvas(layer.output, TILE_CANVAS_SIZE);
        tileCache.set(key, tileCanvas);
      }
    }
    drawPerspectiveLayer({
      targetCtx: ctx, scratch, width, height, maskImg: loadedImgs[i], tileCanvas,
      patternType: layer.patternType, output: layer.output, group,
      fillMissingBg: true, perspEnabled, isBack: layer.isBack, backDesatPct,
      applyDesat: true, shadingOpacity, applyShading: true,
    });
  }
  return canvas.toDataURL('image/png');
}

function PatternGlyph({ type }: { type: ObiagePatternType }) {
  if (type === 'plain') return <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><rect x="2" y="2" width="12" height="12" /></svg>;
  if (type === 'stripe') return <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="2" height="12" /><rect x="7" y="2" width="2" height="12" /><rect x="12" y="2" width="2" height="12" /></svg>;
  if (type === 'dot') return <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><circle cx="4" cy="4" r="1.5" /><circle cx="12" cy="4" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="4" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /></svg>;
  if (type === 'grid') return <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true"><rect x="2" y="2" width="12" height="12" /><line x1="6" y1="2" x2="6" y2="14" /><line x1="10" y1="2" x2="10" y2="14" /><line x1="2" y1="6" x2="14" y2="6" /><line x1="2" y1="10" x2="14" y2="10" /></svg>;
  if (type === 'gingham') return <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="0.8" /><rect x="2" y="2" width="4" height="12" fillOpacity="0.35" /><rect x="10" y="2" width="4" height="12" fillOpacity="0.35" /><rect x="2" y="2" width="12" height="4" fillOpacity="0.35" /><rect x="2" y="10" width="12" height="4" fillOpacity="0.35" /></svg>;
  return <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="2" y="2" width="4" height="4" /><rect x="10" y="2" width="4" height="4" /><rect x="6" y="6" width="4" height="4" /><rect x="2" y="10" width="4" height="4" /><rect x="10" y="10" width="4" height="4" /></svg>;
}

function ObiageWarpedCanvas({
  maskImg, tileCanvas, layer, group, fillMissingBg, perspEnabled, maxRenderSize,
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
  const scratchRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!scratchRef.current) scratchRef.current = document.createElement('canvas');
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
      drawPerspectiveLayer({
        targetCtx: ctx, scratch: scratchRef.current as HTMLCanvasElement,
        width: targetW, height: targetH, maskImg, tileCanvas,
        patternType: layer.patternType, output: layer.output, group,
        fillMissingBg, perspEnabled, isBack: false, backDesatPct: 0,
        applyDesat: false, shadingOpacity: 0, applyShading: false,
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [maskImg, tileCanvas, layer.patternType, layer.output, group, fillMissingBg, perspEnabled, maxRenderSize]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />;
}

function ObiageQuadOverlay({
  groups, activeGroupId, onSelectGroup, onUpdateCorner,
}: {
  groups: ObiageLayerGroupSpec[];
  activeGroupId: ObiageLayerGroupId;
  onSelectGroup: (id: ObiageLayerGroupId) => void;
  onUpdateCorner: (id: ObiageLayerGroupId, key: QuadCornerKey, nextPt: [number, number]) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ groupId: ObiageLayerGroupId; key: QuadCornerKey } | null>(null);
  const [draggingKey, setDraggingKey] = useState<QuadCornerKey | null>(null);

  const handleDown = (e: ReactPointerEvent<SVGCircleElement>, groupId: ObiageLayerGroupId, key: QuadCornerKey) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectGroup(groupId);
    dragRef.current = { groupId, key };
    setDraggingKey(key);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const handleMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = svgRef.current;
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
    const a = projectQuad(activeH, activeGroup.quad, i / 4, 0, 100, 100);
    const b = projectQuad(activeH, activeGroup.quad, i / 4, 1, 100, 100);
    gridLines.push({ key: 'u' + i, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  for (let j = 1; j < 6; j += 1) {
    const a = projectQuad(activeH, activeGroup.quad, 0, j / 6, 100, 100);
    const b = projectQuad(activeH, activeGroup.quad, 1, j / 6, 100, 100);
    gridLines.push({ key: 'v' + j, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  const poly = (q: ObiageQuadCorners) => q.tl.join(',') + ' ' + q.tr.join(',') + ' ' + q.br.join(',') + ' ' + q.bl.join(',');

  return (
    <svg ref={svgRef} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" onPointerMove={handleMove} onPointerUp={endDrag} onPointerCancel={endDrag} className="absolute inset-0 z-50 h-full w-full touch-none select-none overflow-visible">
      {groups.map((g) => {
        if (g.id === activeGroup.id) return null;
        const c = projectQuad(computeHomography(g.quad, 100, 100), g.quad, 0.5, 0.5, 100, 100);
        return (
          <g key={g.id} onClick={() => onSelectGroup(g.id)} className="cursor-pointer">
            <polygon points={poly(g.quad)} fill="rgba(115,115,115,0.04)" stroke="#a3a3a3" strokeWidth="0.25" strokeDasharray="0.9 0.7" />
            <circle cx={c.x} cy={c.y} r="2.1" fill="#fff" stroke="#525252" strokeWidth="0.3" />
            <text x={c.x} y={c.y + 0.7} textAnchor="middle" fontSize="1.95" fontFamily="monospace" fill="#262626">{GROUP_BADGE_NUMBERS[g.id]}</text>
          </g>
        );
      })}
      <polygon points={poly(activeGroup.quad)} fill="rgba(10,10,10,0.04)" stroke="#0a0a0a" strokeWidth="0.35" />
      {gridLines.map((l) => (
        <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#0a0a0a" strokeOpacity="0.38" strokeWidth="0.2" strokeDasharray="0.8 0.6" />
      ))}
      {CORNER_META.map((item) => {
        const pt = getQuadCorner(activeGroup.quad, item.key);
        const drag = draggingKey === item.key;
        const half = drag ? 1.45 : 1.15;
        return (
          <g key={item.key}>
            <rect x={pt[0] - half} y={pt[1] - half} width={half * 2} height={half * 2} fill={drag ? '#0a0a0a' : '#fff'} stroke="#0a0a0a" strokeWidth="0.4" />
            <text x={pt[0]} y={item.key === 'tl' || item.key === 'tr' ? pt[1] - 2.3 : pt[1] + 3.8} textAnchor="middle" fontSize="2.1" fontFamily="monospace" fill="#0a0a0a" stroke="#fff" strokeWidth="0.45" paintOrder="stroke fill">{item.short}</text>
            <circle cx={pt[0]} cy={pt[1]} r="3.8" fill="transparent" onPointerDown={(e) => handleDown(e, activeGroup.id, item.key)} className="cursor-grab active:cursor-grabbing" />
          </g>
        );
      })}
    </svg>
  );
}

function ObiagePreviewStage({
  layers, groups, maskImages, tileCanvases, shadingOpacity, backDesatPct, perspEnabled,
  isolateGroupId, showMeshOverlay, activeGroupId, onSelectGroup, onUpdateCorner,
  maxWidthClass, maxRenderSize, onImageError,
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
  onUpdateCorner: (id: ObiageLayerGroupId, key: QuadCornerKey, nextPt: [number, number]) => void;
  maxWidthClass: string;
  maxRenderSize: number;
  onImageError: (src: string) => void;
}) {
  const ordered = useMemo(() => [...layers].sort((a, b) => a.z - b.z), [layers]);
  const satFactor = Math.max(0, 1 - backDesatPct / 100);
  const backVeilOpacity = (backDesatPct / 100) * 0.14;

  return (
    <div className={'relative aspect-square w-full mx-auto bg-white ' + (showMeshOverlay ? 'overflow-visible ' : 'overflow-hidden ') + maxWidthClass}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {ordered.map((layer) => {
          const group = groups.find((g) => g.id === layer.groupId) ?? groups[0];
          const maskImg = maskImages[layer.src];
          const tileCanvas = tileCanvases[layer.output.svgDataUrl + '|' + layer.output.bgColor] ?? null;
          const canDrawCanvas = Boolean(maskImg) && (layer.patternType === 'plain' || Boolean(tileCanvas));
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
                  <ObiageWarpedCanvas maskImg={maskImg} tileCanvas={tileCanvas} layer={layer} group={group} fillMissingBg={!showMeshOverlay} perspEnabled={perspEnabled} maxRenderSize={maxRenderSize} />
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
      {showMeshOverlay && <ObiageQuadOverlay groups={groups} activeGroupId={activeGroupId} onSelectGroup={onSelectGroup} onUpdateCorner={onUpdateCorner} />}
    </div>
  );
}

function TricolorDiagramCard({
  blocks, outputs, activeZone, onSelectZone, onRotate,
}: {
  blocks: TricolorBlocks;
  outputs: Record<ObiageZoneId, ObiagePatternOutput>;
  activeZone: ObiageZoneId;
  onSelectZone: (zone: ObiageZoneId) => void;
  onRotate: () => void;
}) {
  const flatGrid: CSSProperties = { gridTemplateColumns: '35fr 102fr 35fr' };
  return (
    <div className="bg-white border border-neutral-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-medium tracking-[0.08em] text-neutral-900">展開図と結び方の見え方</span>
          <span className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-400 tabular-nums">35 : 102 : 35 cm</span>
        </div>
        <button type="button" onClick={onRotate} className="font-mono text-[9.5px] tracking-[0.1em] border border-neutral-200 bg-neutral-50 hover:border-neutral-950 px-2.5 py-1 text-neutral-600 transition-colors">⇄ ROTATE</button>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between font-mono text-[9px] tracking-[0.12em] text-neutral-400">
          <span>FLAT LAYOUT / 約{OBIAGE_TOTAL_LENGTH_CM} × {OBIAGE_WIDTH_CM} cm</span>
          <span>クリックで編集切替</span>
        </div>
        <div className="grid w-full h-11 border border-neutral-300 overflow-hidden bg-white" style={flatGrid}>
          {ZONE_META.map((z, i) => (
            <button key={z.id} type="button" onClick={() => onSelectZone(z.id)} title={z.label + ' を編集'} style={buildMiniStripStyle(blocks[z.id].patternType, outputs[z.id], 0.78)} className={'relative h-full w-full' + (i > 0 ? ' border-l border-neutral-900/20' : '') + (activeZone === z.id ? ' ring-2 ring-inset ring-neutral-950 z-10' : ' opacity-90 hover:opacity-100')}>
              <span className="sr-only">{z.label}</span>
            </button>
          ))}
        </div>
        <div className="grid w-full text-center" style={flatGrid}>
          {ZONE_META.map((z) => (
            <button key={z.id} type="button" onClick={() => onSelectZone(z.id)} className={'pt-0.5 text-[10px] ' + (activeZone === z.id ? 'font-semibold text-neutral-950' : 'text-neutral-500 hover:text-neutral-900')}>
              {z.shortLabel}<span className="ml-1 font-mono text-[9px] text-neutral-400 tabular-nums">{OBIAGE_ZONE_CM[z.id]}cm</span>
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-neutral-200 pt-3.5 space-y-2.5">
        <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">3-WAY STYLING / 結び方による表情の変化</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <div className="grid h-6 border border-neutral-200 overflow-hidden" style={{ gridTemplateColumns: '42fr 16fr 42fr' }}>
              <div style={buildMiniStripStyle(blocks.center.patternType, outputs.center, 0.65)} />
              <div className="border-x border-black/15" style={buildMiniStripStyle(blocks.sideA.patternType, outputs.sideA, 0.65)} />
              <div style={buildMiniStripStyle(blocks.center.patternType, outputs.center, 0.65)} />
            </div>
            <div className="text-[10px] text-neutral-600">① 端Aを上に一結び</div>
          </div>
          <div className="space-y-1">
            <div className="grid h-6 border border-neutral-200 overflow-hidden" style={{ gridTemplateColumns: '42fr 16fr 42fr' }}>
              <div style={buildMiniStripStyle(blocks.center.patternType, outputs.center, 0.65)} />
              <div className="border-x border-black/15" style={buildMiniStripStyle(blocks.sideB.patternType, outputs.sideB, 0.65)} />
              <div style={buildMiniStripStyle(blocks.center.patternType, outputs.center, 0.65)} />
            </div>
            <div className="text-[10px] text-neutral-600">② 端Bを上に一結び</div>
          </div>
          <div className="space-y-1">
            <div className="grid h-6 border border-neutral-200 overflow-hidden" style={{ gridTemplateColumns: '34fr 16fr 16fr 34fr' }}>
              <div style={buildMiniStripStyle(blocks.center.patternType, outputs.center, 0.65)} />
              <div className="border-l border-black/15" style={buildMiniStripStyle(blocks.sideA.patternType, outputs.sideA, 0.65)} />
              <div className="border-x border-black/15" style={buildMiniStripStyle(blocks.sideB.patternType, outputs.sideB, 0.65)} />
              <div style={buildMiniStripStyle(blocks.center.patternType, outputs.center, 0.65)} />
            </div>
            <div className="text-[10px] text-neutral-600">③ 中央をつまんで3色見せ</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ObiageMeshAdjustPanel({
  groups, backDesatPct, activeGroupId, isolateActive, copyGroupFeedback,
  onSelectGroup, onToggleIsolate, onApplyTestStripe, onUpdateCorner,
  onUpdateField, onUpdateBackDesat, onCopyCode, onReset,
}: {
  groups: ObiageLayerGroupSpec[];
  backDesatPct: number;
  activeGroupId: ObiageLayerGroupId;
  isolateActive: boolean;
  copyGroupFeedback: 'idle' | 'copied' | 'error';
  onSelectGroup: (id: ObiageLayerGroupId) => void;
  onToggleIsolate: () => void;
  onApplyTestStripe: () => void;
  onUpdateCorner: (id: ObiageLayerGroupId, key: QuadCornerKey, nextPt: [number, number]) => void;
  onUpdateField: (id: ObiageLayerGroupId, field: GroupFieldKey, value: number) => void;
  onUpdateBackDesat: (v: number) => void;
  onCopyCode: () => void;
  onReset: () => void;
}) {
  const g = groups.find((item) => item.id === activeGroupId) ?? groups[0];
  const sliders: Array<{ field: GroupFieldKey; label: string; min: number; max: number; step: number; fmt: (v: number) => string }> = [
    { field: 'widthMm', label: 'WIDTH MM / 幅基準', min: 60, max: 400, step: 5, fmt: (v) => Math.round(v) + 'mm' },
    { field: 'lengthMm', label: 'LENGTH MM / 長さ基準', min: 60, max: 800, step: 5, fmt: (v) => Math.round(v) + 'mm' },
    { field: 'scale', label: 'SCALE / 柄倍率', min: 40, max: 200, step: 1, fmt: (v) => Math.round(v) + '%' },
    { field: 'segments', label: 'SEGMENTS / 分割数', min: 4, max: 24, step: 1, fmt: (v) => String(Math.round(v)) },
    { field: 'shiftX', label: 'SHIFT X / 横送り', min: -50, max: 50, step: 0.5, fmt: (v) => v.toFixed(1) + '%' },
    { field: 'shiftY', label: 'SHIFT Y / 縦送り', min: -50, max: 50, step: 0.5, fmt: (v) => v.toFixed(1) + '%' },
  ];

  return (
    <div className="bg-white border border-neutral-300 p-4 sm:p-5 text-left space-y-4 animate-fade-in">
      <div className="pb-3 border-b border-neutral-200 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-[11.5px] font-semibold tracking-[0.06em] text-neutral-950">帯揚げ 4点パース（台形メッシュ）調整</h4>
          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">四角ハンドル（TL/TR/BR/BL）をドラッグして布の4隅に合わせてください。02・04 と 03・05 は同じ4点を共有します。</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={onToggleIsolate} className={'px-2.5 py-1 text-[10px] border transition-colors ' + (isolateActive ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950')}>選択グループを強調</button>
          <button type="button" onClick={onApplyTestStripe} className="px-2.5 py-1 text-[10px] border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 transition-colors">確認用の細縞を適用</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
        {groups.map((item) => (
          <button key={item.id} type="button" onClick={() => onSelectGroup(item.id)} className={'py-1.5 px-1 text-[10.5px] truncate ' + (item.id === g.id ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600 hover:text-neutral-950')}>{item.shortLabel}</button>
        ))}
      </div>

      <div className="space-y-4 border border-neutral-200 bg-neutral-50/50 p-3.5">
        <div className="flex flex-wrap justify-between items-baseline gap-2">
          <span className="text-[11px] font-medium text-neutral-900">{g.label}</span>
          <span className="font-mono text-[9.5px] text-neutral-400">{g.filesLabel}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {CORNER_META.map((item) => {
            const pt = getQuadCorner(g.quad, item.key);
            return (
              <div key={item.key} className="bg-white border border-neutral-200 p-2.5 space-y-2">
                <div className="flex justify-between text-[10px] tabular-nums">
                  <span className="font-medium text-neutral-800">{item.label}</span>
                  <span className="font-mono text-neutral-400">{pt[0].toFixed(1)}, {pt[1].toFixed(1)}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[9px] text-neutral-400 mb-1"><span>X</span><span className="font-mono text-neutral-700">{pt[0].toFixed(1)}%</span></div>
                    <input type="range" min="-20" max="120" step="0.2" value={pt[0]} onChange={(e) => onUpdateCorner(g.id, item.key, [Number(e.target.value), pt[1]])} className="lab-slider" />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] text-neutral-400 mb-1"><span>Y</span><span className="font-mono text-neutral-700">{pt[1].toFixed(1)}%</span></div>
                    <input type="range" min="-20" max="120" step="0.2" value={pt[1]} onChange={(e) => onUpdateCorner(g.id, item.key, [pt[0], Number(e.target.value)])} className="lab-slider" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3 pt-2 border-t border-neutral-200">
          {sliders.map((s) => (
            <div key={s.field}>
              <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
                <span>{s.label}</span>
                <span className="font-mono text-neutral-900">{s.fmt(g[s.field])}</span>
              </div>
              <input type="range" min={s.min} max={s.max} step={s.step} value={g[s.field]} onChange={(e) => onUpdateField(g.id, s.field, Number(e.target.value))} className="lab-slider" />
            </div>
          ))}
          <div className="sm:col-span-2">
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>TEX ROT / 柄の追加回転</span>
              <span className="font-mono text-neutral-900">{fmtSignedDeg(g.texRot)}</span>
            </div>
            <input type="range" min="-180" max="180" step="0.5" value={g.texRot} onChange={(e) => onUpdateField(g.id, 'texRot', Number(e.target.value))} className="lab-slider" />
            <div className="mt-2 flex gap-1">
              {QUICK_ROT_DEGREES.map((deg) => (
                <button key={deg} type="button" onClick={() => onUpdateField(g.id, 'texRot', deg)} className={'flex-1 py-0.5 font-mono text-[9.5px] border ' + (Math.abs(g.texRot - deg) < 0.01 ? 'bg-neutral-950 text-white border-neutral-950' : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-950')}>{fmtSignedDeg(deg)}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="border border-neutral-200 bg-white p-3 space-y-2">
        <div className="flex justify-between text-[10px] tabular-nums">
          <span className="font-medium text-neutral-800">01 裏面 彩度ダウン</span>
          <span className="font-mono text-neutral-900">-{Math.round(backDesatPct)}%</span>
        </div>
        <input type="range" min="0" max="85" step="5" value={backDesatPct} onChange={(e) => onUpdateBackDesat(Number(e.target.value))} className="lab-slider" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <button type="button" onClick={onCopyCode} className="py-2 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] tracking-[0.06em]">
          {copyGroupFeedback === 'copied' ? 'INITIAL_OBIAGE_GROUPS をコピーしました' : copyGroupFeedback === 'error' ? 'コピーに失敗しました' : 'INITIAL_OBIAGE_GROUPS をコピー'}
        </button>
        <button type="button" onClick={onReset} className="py-2 px-4 border border-neutral-300 bg-white hover:border-neutral-950 text-neutral-700 text-[11px]">初期値に戻す</button>
      </div>
    </div>
  );
}

function SpecimenColorGrid({ selectedHex, onSelect, query, onQueryChange }: { selectedHex: string; onSelect: (hex: string) => void; query: string; onQueryChange: (v: string) => void; }) {
  const t = query.trim().toLowerCase();
  const filtered = useMemo(
    () => (t ? TRADITIONAL_COLORS.filter((c) => c.name.toLowerCase().includes(t) || c.text.toLowerCase().includes(t) || c.hex.toLowerCase().includes(t)) : TRADITIONAL_COLORS),
    [t]
  );
  return (
    <div className="space-y-3">
      <div className="relative">
        <input type="text" value={query} onChange={(e) => onQueryChange(e.target.value)} placeholder="色名・よみ・HEX で検索" className="w-full border border-neutral-200 bg-white px-2.5 py-2 pr-7 text-[11px] focus:border-neutral-950 focus:outline-none" />
        {query && <button type="button" onClick={() => onQueryChange('')} aria-label="検索クリア" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-neutral-900">×</button>}
      </div>
      <div className="max-h-[248px] overflow-y-auto pr-1 scrollbar-thin">
        {filtered.length > 0 ? (
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
            {filtered.map((col) => {
              const sel = col.hex.toLowerCase() === selectedHex.toLowerCase();
              return (
                <button key={col.name} type="button" title={col.name + ' ' + col.hex.toUpperCase()} onClick={() => onSelect(col.hex)} className={'flex flex-col bg-white border text-left overflow-hidden ' + (sel ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-500')}>
                  <div className="h-7 w-full border-b border-neutral-200/70" style={{ backgroundColor: col.hex }} />
                  <div className="px-1.5 py-1 flex items-center justify-between gap-0.5">
                    <span className="text-[8.5px] leading-none text-neutral-700 truncate">{col.name.split(' ')[0]}</span>
                    {sel && <span className="h-1.5 w-1.5 rounded-full bg-neutral-950 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        ) : <p className="py-6 text-center text-[11px] text-neutral-400">一致する色が見つかりませんでした。</p>}
      </div>
    </div>
  );
}

function ObiagePatternEditor({
  state, output, sectionOffset, headingPrefix, openPaletteFor, colorQuery,
  onSetOpenPaletteFor, onColorQueryChange, onUpdateState,
}: {
  state: ObiagePatternState;
  output: ObiagePatternOutput;
  sectionOffset: number;
  headingPrefix: string;
  openPaletteFor: 'bg' | 'pattern' | null;
  colorQuery: string;
  onSetOpenPaletteFor: (t: 'bg' | 'pattern' | null) => void;
  onColorQueryChange: (v: string) => void;
  onUpdateState: (u: (p: ObiagePatternState) => ObiagePatternState) => void;
}) {
  const colorStep = state.patternType === 'plain' ? sectionOffset + 1 : sectionOffset + 2;
  const swatchCard = (target: 'bg' | 'pattern', hex: string, sub: string) => (
    <button
      type="button"
      onClick={() => { onSetOpenPaletteFor(openPaletteFor === target ? null : target); onColorQueryChange(''); }}
      className={'flex flex-col border text-left overflow-hidden ' + (openPaletteFor === target ? 'border-neutral-950' : 'border-neutral-200 hover:border-neutral-400')}
    >
      <div className={'h-10 w-full border-b ' + (isLightColor(hex) ? 'border-neutral-200' : 'border-neutral-200/80')} style={{ backgroundColor: hex }} />
      <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">{sub}</div>
          <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
            {formatColorShort(hex)}
            {getColorReading(hex) && <span className="ml-1 text-[10px] font-normal text-neutral-400">{getColorReading(hex)}</span>}
          </div>
        </div>
        <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">{hex.toUpperCase()}</span>
      </div>
    </button>
  );

  return (
    <React.Fragment>
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">{String(sectionOffset).padStart(2, '0')}</span>
            <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">{headingPrefix}柄を選ぶ（無地＋幾何学5種）</h2>
          </div>
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">PATTERN</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {PATTERN_OPTIONS.map((opt) => (
            <button
              key={opt.value} type="button" aria-pressed={state.patternType === opt.value}
              onClick={() => { onUpdateState((p) => ({ ...p, patternType: opt.value })); if (opt.value === 'plain' && openPaletteFor === 'pattern') { onSetOpenPaletteFor(null); onColorQueryChange(''); } }}
              className={'flex items-center gap-2 px-3 py-2.5 text-[11.5px] border transition-colors ' + (state.patternType === opt.value ? 'bg-neutral-950 text-white border-neutral-950 font-medium' : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')}
            >
              <PatternGlyph type={opt.value} /><span>{opt.label}</span>
            </button>
          ))}
        </div>
        {state.patternType === 'stripe' && (
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[10.5px] text-neutral-500 shrink-0">向き</span>
            <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
              {([{ value: 'vertical', label: '縦縞（長手）' }, { value: 'horizontal', label: '横縞（幅）' }, { value: 'diagonal', label: '斜め' }] as const).map((d) => (
                <button key={d.value} type="button" onClick={() => onUpdateState((p) => ({ ...p, stripeDir: d.value }))} className={'flex-1 py-1 text-[10.5px] ' + (state.stripeDir === d.value ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500 hover:text-neutral-900')}>{d.label}</button>
              ))}
            </div>
          </div>
        )}
        {state.patternType === 'dot' && (
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[10.5px] text-neutral-500 shrink-0">配置</span>
            <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
              {([{ value: 'staggered', label: '千鳥' }, { value: 'grid', label: '正方格子' }] as const).map((l) => (
                <button key={l.value} type="button" onClick={() => onUpdateState((p) => ({ ...p, dotLayout: l.value }))} className={'flex-1 py-1 text-[11px] ' + (state.dotLayout === l.value ? 'bg-white text-neutral-950 font-medium border border-neutral-200' : 'text-neutral-500 hover:text-neutral-900')}>{l.label}</button>
              ))}
            </div>
          </div>
        )}
      </section>

      {state.patternType !== 'plain' && (
        <section className="p-5 sm:p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">{String(sectionOffset + 1).padStart(2, '0')}</span>
              <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">寸法を調整（mm目安）</h2>
            </div>
            <span className="font-mono text-[10px] text-neutral-500 tabular-nums">REPEAT {output.tileSizeMm}mm</span>
          </div>
          <div>
            <div className="flex justify-between mb-2">
              <span className="text-[11px] text-neutral-600">{state.patternType === 'dot' ? '水玉の直径' : state.patternType === 'checker' ? '1マスの大きさ' : '線の太さ'}</span>
              <span className="font-mono text-[12px] font-medium tabular-nums">{state.patternType === 'dot' ? state.primaryMm * 2 : state.primaryMm}mm</span>
            </div>
            <input type="range" min={state.patternType === 'checker' ? 2 : 1} max={state.patternType === 'dot' ? 30 : state.patternType === 'checker' ? 60 : 40} value={state.primaryMm} onChange={(e) => onUpdateState((p) => ({ ...p, primaryMm: Number(e.target.value) }))} className="lab-slider" />
          </div>
          {state.patternType !== 'checker' && (
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-[11px] text-neutral-600">間隔（余白）</span>
                <span className="font-mono text-[12px] font-medium tabular-nums">{state.secondaryMm}mm</span>
              </div>
              <input type="range" min="0" max="60" value={state.secondaryMm} onChange={(e) => onUpdateState((p) => ({ ...p, secondaryMm: Number(e.target.value) }))} className="lab-slider" />
            </div>
          )}
        </section>
      )}

      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">{String(colorStep).padStart(2, '0')}</span>
            <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">色を選ぶ（伝統色 {TRADITIONAL_COLORS.length}色）</h2>
          </div>
          {state.patternType !== 'plain' ? (
            <button type="button" onClick={() => onUpdateState((p) => ({ ...p, bgColor: p.patternColor, patternColor: p.bgColor }))} className="font-mono text-[10px] text-neutral-500 hover:text-neutral-950">⇄ SWAP</button>
          ) : <span className="font-mono text-[9.5px] text-neutral-400">SPECIMEN</span>}
        </div>
        <div className={'grid gap-2.5 ' + (state.patternType === 'plain' ? 'grid-cols-1' : 'grid-cols-2')}>
          {swatchCard('bg', state.bgColor, state.patternType === 'plain' ? 'BASE / 無地' : 'GROUND / 地色')}
          {state.patternType !== 'plain' && swatchCard('pattern', state.patternColor, 'MOTIF / 柄色')}
        </div>
        {openPaletteFor && (
          <div className="bg-neutral-50 border border-neutral-200 p-3 space-y-3 animate-fade-in">
            <div className="flex justify-between">
              <span className="text-[10.5px] font-medium text-neutral-700">{openPaletteFor === 'bg' ? (state.patternType === 'plain' ? '無地の色を選択' : '地色を選択') : '柄色を選択'}</span>
              <button type="button" onClick={() => { onSetOpenPaletteFor(null); onColorQueryChange(''); }} className="font-mono text-[10px] text-neutral-400 hover:text-neutral-950">CLOSE ×</button>
            </div>
            <SpecimenColorGrid
              selectedHex={openPaletteFor === 'bg' ? state.bgColor : state.patternColor}
              onSelect={(hex) => { onUpdateState((p) => (openPaletteFor === 'bg' ? { ...p, bgColor: hex } : { ...p, patternColor: hex })); onSetOpenPaletteFor(null); onColorQueryChange(''); }}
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
  const [tricolorBlocks, setTricolorBlocks] = useState<TricolorBlocks>({ sideA: { ...DEFAULT_TRICOLOR_BLOCKS.sideA }, center: { ...DEFAULT_TRICOLOR_BLOCKS.center }, sideB: { ...DEFAULT_TRICOLOR_BLOCKS.sideB } });
  const [singlePattern, setSinglePattern] = useState<ObiagePatternState>({ ...DEFAULT_SINGLE_PATTERN });
  const [groups, setGroups] = useState<ObiageLayerGroupSpec[]>(() => cloneGroups(INITIAL_OBIAGE_GROUPS));
  const [perspEnabled, setPerspEnabled] = useState<boolean>(true);
  const [backDesatPct, setBackDesatPct] = useState<number>(INITIAL_BACK_DESAT_PCT);
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [activeGroupId, setActiveGroupId] = useState<ObiageLayerGroupId>('right');
  const [isolateActive, setIsolateActive] = useState<boolean>(false);
  const [maskImages, setMaskImages] = useState<Record<string, HTMLImageElement>>({});
  const [tileCanvases, setTileCanvases] = useState<Record<string, HTMLCanvasElement>>({});
  const [openPaletteFor, setOpenPaletteFor] = useState<'bg' | 'pattern' | null>(null);
  const [colorQuery, setColorQuery] = useState<string>('');
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);
  const [title, setTitle] = useState<string>(TRICOLOR_PRESETS[0].suggestedTitle);
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyGroupFeedback, setCopyGroupFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{ message: string; redirectUrl?: string } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const groupCopyTimerRef = useRef<number | null>(null);

  const markImageFailed = useCallback((src: string) => setFailedSrcs((p) => (p[src] ? p : { ...p, [src]: true })), []);

  useEffect(() => {
    setSerialNumber(createSerialId());
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (groupCopyTimerRef.current !== null) window.clearTimeout(groupCopyTimerRef.current);
    };
  }, []);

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
      if (!tileCanvases[key]) needed.set(key, l.output);
    });
    needed.forEach((output, key) => {
      createPatternTileCanvas(output, TILE_CANVAS_SIZE).then((canvas) => {
        if (!cancelled) {
          setTileCanvases((prev) => {
            if (prev[key]) return prev;
            const keys = Object.keys(prev);
            const next = keys.length > 36 ? {} : { ...prev };
            next[key] = canvas;
            return next;
          });
        }
      }).catch(() => {});
    });
    return () => { cancelled = true; };
  }, [renderLayers, tileCanvases]);

  const missingImages = useMemo(() => renderLayers.map((l) => l.src).filter((s) => Boolean(failedSrcs[s])), [renderLayers, failedSrcs]);
  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle = title.trim() || (mode === 'tricolor' ? 'トリコロール帯揚げ' : 'カスタム帯揚げ');

  const fullSpecSummary = useMemo(() => {
    const sizeLine = 'サイズ目安: 全長 約' + OBIAGE_TOTAL_LENGTH_CM + 'cm × 幅 約' + OBIAGE_WIDTH_CM + 'cm';
    const lines = mode === 'tricolor'
      ? [
          'アイテム: 帯揚げ（トリコロール / 比率 35 : 102 : 35 cm）', sizeLine,
          '【端A（約35cm）】\n' + tricolorOutputs.sideA.specSummary,
          '【中央（約102cm）】\n' + tricolorOutputs.center.specSummary,
          '【端B（約35cm）】\n' + tricolorOutputs.sideB.specSummary,
          '裏面（01）: 中央柄の裏面表現（彩度 -' + Math.round(backDesatPct) + '%）',
        ]
      : ['アイテム: 帯揚げ（単体）', sizeLine, singleOutput.specSummary];
    if (memo.trim()) lines.push('メモ: ' + memo.trim());
    return lines.join('\n');
  }, [mode, tricolorOutputs, singleOutput, backDesatPct, memo]);

  const handleUpdateEditorState = (u: (p: ObiagePatternState) => ObiagePatternState) => {
    if (mode === 'single') setSinglePattern(u);
    else setTricolorBlocks((p) => ({ ...p, [activeZone]: u(p[activeZone]) }));
    setSubmitResult(null);
  };
  const handleRotateBlocks = () => {
    setTricolorBlocks((p) => ({ sideA: p.sideB, center: p.sideA, sideB: p.sideA === p.center ? p.center : p.center }));
    setSubmitResult(null);
  };
  const handleShuffleColors = () => {
    const h = pickRandomDistinctHexes(6);
    setTricolorBlocks((p) => ({
      sideA: { ...p.sideA, bgColor: h[0], patternColor: h[1] },
      center: { ...p.center, bgColor: h[2], patternColor: h[3] },
      sideB: { ...p.sideB, bgColor: h[4], patternColor: h[5] },
    }));
    setOpenPaletteFor(null); setSubmitResult(null);
  };
  const handleShuffleAll = () => {
    const pool: ObiagePatternType[] = ['plain', 'plain', 'stripe', 'dot', 'grid', 'gingham', 'checker'];
    const dirs: StripeDirection[] = ['vertical', 'horizontal', 'diagonal'];
    const h = pickRandomDistinctHexes(6);
    const mk = (bg: string, pat: string): ObiagePatternState => {
      const pt = pool[randomInt(0, pool.length - 1)];
      return mkPat(pt, bg, pat, pt === 'dot' ? randomInt(3, 7) : randomInt(3, 12), randomInt(4, 14), dirs[randomInt(0, 2)], randomInt(0, 1) === 0 ? 'staggered' : 'grid');
    };
    setTricolorBlocks({ sideA: mk(h[0], h[1]), center: mk(h[2], h[3]), sideB: mk(h[4], h[5]) });
    setOpenPaletteFor(null); setSubmitResult(null);
  };
  const handleUpdateCorner = useCallback((id: ObiageLayerGroupId, key: QuadCornerKey, pt: [number, number]) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, quad: withQuadCorner(g.quad, key, pt) } : g)));
  }, []);
  const handleUpdateGroupField = useCallback((id: ObiageLayerGroupId, field: GroupFieldKey, value: number) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, [field]: value } : g)));
  }, []);
  const handleApplyTestStripe = () => {
    setPerspEnabled(true);
    const s = mkPat('stripe', '#f3f3f2', '#17161a', 3, 5, 'vertical');
    if (mode === 'single') setSinglePattern(s);
    else setTricolorBlocks({ sideA: { ...s, patternColor: '#b94047' }, center: s, sideB: { ...s, patternColor: '#223a70' } });
    setOpenPaletteFor(null);
  };
  const handleCopyGroupCode = async () => {
    try { await navigator.clipboard.writeText(formatGroupsAsCode(groups, backDesatPct)); setCopyGroupFeedback('copied'); }
    catch { setCopyGroupFeedback('error'); }
    if (groupCopyTimerRef.current !== null) window.clearTimeout(groupCopyTimerRef.current);
    groupCopyTimerRef.current = window.setTimeout(() => setCopyGroupFeedback('idle'), 2500);
  };
  const handleCopySpec = async () => {
    try { await navigator.clipboard.writeText('ID: ' + (serialNumber || 'IRO-OBG') + '\n品名: ' + trimmedTitle + '\n' + fullSpecSummary); setCopyFeedback('copied'); }
    catch { setCopyFeedback('error'); }
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyFeedback('idle'), 2500);
  };
  const handleDownloadPng = async () => {
    setIsExporting(true); setSubmitError(null);
    try {
      const url = await renderObiageCompositePngDataUrl({ layers: renderLayers, groups, shadingOpacity, backDesatPct, perspEnabled });
      const a = document.createElement('a');
      a.href = url; a.download = (serialNumber || 'IRO-OBG') + '_' + (mode === 'tricolor' ? 'tricolor' : 'obiage') + '.png';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e: unknown) { setSubmitError(e instanceof Error ? e.message : '画像の保存に失敗しました。'); }
    finally { setIsExporting(false); }
  };
  const handleSubmitOrder = async () => {
    setIsSubmitting(true); setSubmitError(null); setSubmitResult(null);
    try {
      const id = serialNumber || createSerialId();
      if (!serialNumber) setSerialNumber(id);
      const imageUrl = await renderObiageCompositePngDataUrl({ layers: renderLayers, groups, shadingOpacity, backDesatPct, perspEnabled });
      const res = await processMakeshopOrder({ title: trimmedTitle, serialNumber: id, imageUrl, itemType: 'obiage', creationMode: 'geometric', specSummary: fullSpecSummary });
      if (!res.success) throw new Error(res.message || 'データ送信に失敗しました。');
      setSubmitResult({ message: res.message || '工房へのデータ送信が完了しました。仕様テキストはクリップボードにもコピーされています。', redirectUrl: res.redirectUrl });
    } catch (e: unknown) { setSubmitError(e instanceof Error ? e.message : 'データ送信処理に失敗しました。'); }
    finally { setIsSubmitting(false); }
  };

  const activeEditorState = mode === 'single' ? singlePattern : tricolorBlocks[activeZone];
  const activeEditorOutput = mode === 'single' ? singleOutput : tricolorOutputs[activeZone];
  const activeZoneInfo = ZONE_META.find((z) => z.id === activeZone) ?? ZONE_META[0];
  const editorSectionOffset = mode === 'tricolor' ? 2 : 1;
  const orderSectionNum = activeEditorState.patternType === 'plain' ? editorSectionOffset + 2 : editorSectionOffset + 3;

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader subtitle="帯揚げ（単体・トリコロール）× 伝統色114色 × 幾何学6柄" />

      <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 flex flex-col lg:flex-row lg:gap-8 xl:gap-10 items-start">
        <div className="w-full lg:w-[56%] shrink-0 lg:sticky lg:top-20 z-30 flex flex-col gap-2.5">
          <div className="bg-white border border-neutral-200 overflow-hidden animate-fade-in">
            <div className="px-4 py-2.5 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2.5">
                <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.08em] bg-neutral-950 text-white">{mode === 'tricolor' ? 'トリコロール帯揚げ' : '帯揚げ'}</span>
                <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">{mode === 'tricolor' ? '3-WAY / 35 : 102 : 35' : 'SINGLE / ' + singleOutput.patternLabel}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline font-mono text-[9.5px] tracking-[0.12em] text-neutral-400">SHADING</span>
                <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                  {([{ id: 'none', label: 'なし' }, { id: 'weak', label: '弱' }, { id: 'strong', label: '強' }] as const).map((o) => (
                    <button key={o.id} type="button" onClick={() => setShadingMode(o.id)} className={'px-2.5 py-0.5 text-[10.5px] ' + (shadingMode === o.id ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600 hover:text-neutral-950')}>{o.label}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-2 border-b border-neutral-200 bg-neutral-50/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[10px] tracking-[0.12em] text-neutral-500 tabular-nums">{serialNumber || 'SPECIMEN'}</span>
                <button type="button" onClick={() => { setSerialNumber(createSerialId()); setSubmitResult(null); setSubmitError(null); }} className="font-mono text-[9.5px] text-neutral-400 hover:text-neutral-950 underline underline-offset-2">REISSUE</button>
              </div>
              <div className="flex items-center gap-3">
                <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
                  <button type="button" onClick={() => setPerspEnabled(true)} className={'px-2 py-0.5 text-[10px] ' + (perspEnabled ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600')}>4点パース</button>
                  <button type="button" onClick={() => setPerspEnabled(false)} className={'px-2 py-0.5 text-[10px] ' + (!perspEnabled ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-600')}>平面</button>
                </div>
                <button type="button" onClick={() => setIsZoomModalOpen(true)} className="font-mono text-[10px] tracking-[0.14em] text-neutral-500 hover:text-neutral-950">ZOOM</button>
              </div>
            </div>

            <div className="bg-white relative flex flex-col items-center justify-center px-5 py-8 sm:px-12 sm:py-11 min-h-[360px] sm:min-h-[460px]">
              <ObiagePreviewStage
                layers={renderLayers} groups={groups} maskImages={maskImages} tileCanvases={tileCanvases}
                shadingOpacity={shadingOpacity} backDesatPct={backDesatPct} perspEnabled={perspEnabled}
                isolateGroupId={showAdjustPanel && isolateActive ? activeGroupId : null}
                showMeshOverlay={showAdjustPanel && perspEnabled}
                activeGroupId={activeGroupId} onSelectGroup={setActiveGroupId} onUpdateCorner={handleUpdateCorner}
                maxWidthClass="max-w-[460px]" maxRenderSize={900} onImageError={markImageFailed}
              />
              {missingImages.length > 0 && (
                <div className="mt-4 w-full max-w-[460px] border border-red-200 bg-white px-3 py-2 text-[11px] text-red-700">
                  次の画像ファイルが読み込めませんでした：{missingImages.join(', ')}（public/ 直下・小文字 .png を確認）
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 divide-x divide-neutral-200 border-t border-neutral-200 bg-neutral-50/40">
              {groups.map((g) => (
                <button key={g.id} type="button" onClick={() => { setActiveGroupId(g.id); setShowAdjustPanel(true); }} className={'px-3.5 py-2.5 flex items-center justify-between gap-2 text-left ' + (showAdjustPanel && activeGroupId === g.id ? 'bg-white' : 'hover:bg-white/70')}>
                  <div className="min-w-0 leading-tight">
                    <div className="font-mono text-[8.5px] text-neutral-400">{g.id === 'back' ? 'BACK -' + Math.round(backDesatPct) + '%' : g.id === 'right' ? 'RIGHT QUAD' : 'LEFT QUAD'}</div>
                    <div className="truncate text-[11px] font-medium text-neutral-900 mt-0.5">{g.shortLabel}</div>
                  </div>
                  <span className="font-mono text-[9.5px] text-neutral-500 tabular-nums shrink-0">{Math.round(g.widthMm)}×{Math.round(g.lengthMm)}</span>
                </button>
              ))}
            </div>

            <div className="border-t border-neutral-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums">{mode === 'tricolor' ? '5 LAYERS / 35:102:35 cm' : '3 LAYERS / ' + (perspEnabled ? 'PERSP MESH' : 'FLAT MASK')}</span>
              <button type="button" onClick={handleDownloadPng} disabled={isExporting || missingImages.length > 0} className="px-2.5 py-1 text-[10.5px] border border-neutral-300 bg-white hover:border-neutral-950 disabled:opacity-40">{isExporting ? '作成中...' : 'PNG保存'}</button>
            </div>
          </div>

          {mode === 'tricolor' && <TricolorDiagramCard blocks={tricolorBlocks} outputs={tricolorOutputs} activeZone={activeZone} onSelectZone={(z) => { setActiveZone(z); setOpenPaletteFor(null); setColorQuery(''); }} onRotate={handleRotateBlocks} />}

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">{perspEnabled ? 'HOMOGRAPHY / 3 QUADS' : 'FLAT MODE'}</span>
              <button type="button" onClick={() => setShowAdjustPanel((p) => { if (p) setIsolateActive(false); return !p; })} className="font-mono text-[9.5px] text-neutral-500 hover:text-neutral-950 underline underline-offset-2">
                {showAdjustPanel ? 'CLOSE ADJUST ×' : 'MESH ADJUST'}
              </button>
            </div>
            <div className="flex items-center gap-3 text-[10.5px] text-neutral-500">
              <Link href="/" className="hover:text-neutral-950 underline underline-offset-2">帯 →</Link>
              <Link href="/kimono" className="hover:text-neutral-950 underline underline-offset-2">着物 →</Link>
              <Link href="/zori" className="hover:text-neutral-950 underline underline-offset-2">草履 →</Link>
              <Link href="/haneri" className="hover:text-neutral-950 underline underline-offset-2">半襟 →</Link>
            </div>
          </div>

          {showAdjustPanel && (
            <ObiageMeshAdjustPanel
              groups={groups} backDesatPct={backDesatPct} activeGroupId={activeGroupId}
              isolateActive={isolateActive} copyGroupFeedback={copyGroupFeedback}
              onSelectGroup={setActiveGroupId} onToggleIsolate={() => setIsolateActive((p) => !p)}
              onApplyTestStripe={handleApplyTestStripe} onUpdateCorner={handleUpdateCorner}
              onUpdateField={handleUpdateGroupField} onUpdateBackDesat={setBackDesatPct}
              onCopyCode={handleCopyGroupCode}
              onReset={() => { setGroups(cloneGroups(INITIAL_OBIAGE_GROUPS)); setBackDesatPct(INITIAL_BACK_DESAT_PCT); }}
            />
          )}
        </div>

        <div className="w-full lg:w-[44%] flex flex-col gap-3 mt-5 lg:mt-0">
          <div className="bg-white border border-neutral-200 p-0.5 flex">
            <button type="button" onClick={() => { setMode('tricolor'); setOpenPaletteFor(null); setColorQuery(''); }} className={'flex-1 py-2.5 text-[11.5px] ' + (mode === 'tricolor' ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-500 hover:text-neutral-950')}>A トリコロール（3面）</button>
            <button type="button" onClick={() => { setMode('single'); setOpenPaletteFor(null); setColorQuery(''); }} className={'flex-1 py-2.5 text-[11.5px] ' + (mode === 'single' ? 'bg-neutral-950 text-white font-medium' : 'text-neutral-500 hover:text-neutral-950')}>B 単体（無地・柄）</button>
          </div>

          <div className="bg-white border border-neutral-200 px-4 py-3.5 space-y-2.5">
            <div className="flex justify-between items-baseline">
              <span className="text-[10.5px] font-medium text-neutral-700">おすすめ{mode === 'tricolor' ? 'トリコロール' : '配色'}</span>
              <span className="font-mono text-[9px] text-neutral-400">PRESETS</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mode === 'tricolor' ? TRICOLOR_PRESETS.map((pr) => (
                <button key={pr.id} type="button" onClick={() => { setMode('tricolor'); setTricolorBlocks({ sideA: { ...pr.blocks.sideA }, center: { ...pr.blocks.center }, sideB: { ...pr.blocks.sideB } }); setTitle(pr.suggestedTitle); setOpenPaletteFor(null); setSubmitResult(null); }} className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 hover:border-neutral-950">
                  <span className="flex shrink-0 border border-black/15">
                    <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.blocks.sideA.bgColor }} />
                    <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.blocks.center.bgColor }} />
                    <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.blocks.sideB.bgColor }} />
                  </span>
                  <span>{pr.label}</span>
                </button>
              )) : SINGLE_PRESETS.map((pr) => (
                <button key={pr.id} type="button" onClick={() => { setMode('single'); setSinglePattern({ ...pr.pattern }); setTitle(pr.suggestedTitle); setOpenPaletteFor(null); setSubmitResult(null); }} className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 hover:border-neutral-950">
                  <span className="flex shrink-0 border border-black/15">
                    <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.pattern.bgColor }} />
                    {pr.pattern.patternType !== 'plain' && <span className="h-2.5 w-2.5" style={{ backgroundColor: pr.pattern.patternColor }} />}
                  </span>
                  <span>{pr.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            {mode === 'tricolor' && (
              <section className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap justify-between items-baseline gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-neutral-400">01</span>
                    <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">編集する面を選ぶ</h2>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={handleRotateBlocks} className="font-mono text-[9.5px] border border-neutral-200 px-2 py-0.5 text-neutral-600 hover:border-neutral-950">⇄ ROTATE</button>
                    <button type="button" onClick={handleShuffleColors} className="font-mono text-[9.5px] border border-neutral-200 px-2 py-0.5 text-neutral-600 hover:border-neutral-950">色シャッフル</button>
                    <button type="button" onClick={handleShuffleAll} className="font-mono text-[9.5px] border border-neutral-950 bg-neutral-950 px-2 py-0.5 text-white hover:bg-neutral-800">SHUFFLE</button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {ZONE_META.map((z) => {
                    const st = tricolorBlocks[z.id];
                    const out = tricolorOutputs[z.id];
                    return (
                      <button key={z.id} type="button" onClick={() => { setActiveZone(z.id); setOpenPaletteFor(null); setColorQuery(''); }} className={'flex flex-col border text-left overflow-hidden ' + (activeZone === z.id ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-400')}>
                        <div className="h-9 w-full border-b border-neutral-200/80" style={buildMiniStripStyle(st.patternType, out, 0.55)} />
                        <div className="px-2 py-2 bg-white space-y-0.5">
                          <div className="flex justify-between items-baseline"><span className="text-[11px] font-medium">{z.shortLabel}</span><span className="font-mono text-[8.5px] text-neutral-400">{OBIAGE_ZONE_CM[z.id]}cm</span></div>
                          <div className="text-[9.5px] text-neutral-500 truncate">{out.patternLabel}・{formatColorShort(st.bgColor)}</div>
                          <div className="font-mono text-[8px] text-neutral-400 truncate">{z.partNote}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <ObiagePatternEditor
              state={activeEditorState} output={activeEditorOutput} sectionOffset={editorSectionOffset}
              headingPrefix={mode === 'tricolor' ? '【' + activeZoneInfo.shortLabel + '】' : ''}
              openPaletteFor={openPaletteFor} colorQuery={colorQuery}
              onSetOpenPaletteFor={setOpenPaletteFor} onColorQueryChange={setColorQuery}
              onUpdateState={handleUpdateEditorState}
            />

            <section className="p-5 sm:p-6 space-y-4 bg-neutral-50/40">
              <div className="flex justify-between items-baseline">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-neutral-400">{String(orderSectionNum).padStart(2, '0')}</span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">名づける・お仕立て</h2>
                </div>
                {serialNumber && <span className="font-mono text-[10px] text-neutral-400 tabular-nums">{serialNumber}</span>}
              </div>
              <div>
                <label htmlFor="obiage-title" className="block font-mono text-[9.5px] text-neutral-400 mb-1.5">NAME / この配色の名前</label>
                <input id="obiage-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：夕暮れソーダ" className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium focus:border-neutral-950 focus:outline-none" />
              </div>
              <div>
                <label htmlFor="obiage-memo" className="block font-mono text-[9.5px] text-neutral-400 mb-1.5">NOTE / ご希望メモ（任意）</label>
                <textarea id="obiage-memo" rows={2} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="切り替え比率や柄出しのご要望があればご記入ください" className="w-full border border-neutral-200 bg-white px-3 py-2 text-[12px] focus:border-neutral-950 focus:outline-none" />
              </div>
              {submitError && <div className="border border-red-200 bg-white px-3 py-2 text-[11px] text-red-700">{submitError}</div>}
              {submitResult && (
                <div className="border border-neutral-300 bg-white p-3.5 text-[11.5px] space-y-2.5">
                  <p>{submitResult.message}</p>
                  {submitResult.redirectUrl && <a href={submitResult.redirectUrl} className="inline-block bg-neutral-950 px-3.5 py-1.5 text-[11px] text-white hover:bg-neutral-800">注文画面へ進む →</a>}
                </div>
              )}
              <div className="space-y-2.5 pt-1">
                <button type="button" onClick={handleSubmitOrder} disabled={isSubmitting || missingImages.length > 0} className="w-full bg-neutral-950 py-3.5 px-4 text-center text-white hover:bg-neutral-800 disabled:opacity-50">
                  <span className="block text-[13px] font-medium tracking-[0.1em]">{isSubmitting ? 'デザインデータを送信中...' : 'この帯揚げで注文へ進む →'}</span>
                  <span className="mt-0.5 block text-[10px] text-neutral-400">工房へデータを送信して確認・注文画面へ</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={handleCopySpec} className="border border-neutral-300 bg-white py-2.5 text-[11px] hover:border-neutral-950">{copyFeedback === 'copied' ? 'コピー完了' : copyFeedback === 'error' ? 'コピー失敗' : '仕様をコピー'}</button>
                  <button type="button" onClick={handleDownloadPng} disabled={isExporting || missingImages.length > 0} className="border border-neutral-300 bg-white py-2.5 text-[11px] hover:border-neutral-950 disabled:opacity-40">{isExporting ? '作成中...' : 'PNG画像を保存'}</button>
                </div>
              </div>
              <p className="text-[10px] text-neutral-400">※画面上の色味はモニター環境により実物と異なって見える場合があります。</p>
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-200 bg-white">
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-3.5 flex justify-between font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
          <span>IRO-LAB / 色の実験室</span><span>OBIAGE SPECIFICATION</span>
        </div>
      </footer>

      {isZoomModalOpen && (
        <div style={{ zIndex: 99999 }} className="fixed inset-0 bg-white/95 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8" onClick={() => setIsZoomModalOpen(false)}>
          <div className="relative w-full max-w-[680px] bg-white border border-neutral-200 p-5 sm:p-8 flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-full flex justify-between items-center mb-4 pb-3 border-b border-neutral-200">
              <span className="text-xs font-medium text-neutral-950">ZOOM VIEW / {trimmedTitle}</span>
              <button type="button" onClick={() => setIsZoomModalOpen(false)} className="font-mono text-[11px] text-neutral-500 hover:text-neutral-950">CLOSE ×</button>
            </div>
            <div className="w-full max-w-[560px] aspect-square bg-white relative overflow-hidden">
              <ObiagePreviewStage
                layers={renderLayers} groups={groups} maskImages={maskImages} tileCanvases={tileCanvases}
                shadingOpacity={shadingOpacity} backDesatPct={backDesatPct} perspEnabled={perspEnabled}
                isolateGroupId={null} showMeshOverlay={false} activeGroupId={activeGroupId}
                onSelectGroup={setActiveGroupId} onUpdateCorner={handleUpdateCorner}
                maxWidthClass="max-w-full" maxRenderSize={1100} onImageError={markImageFailed}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

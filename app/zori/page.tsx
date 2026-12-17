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
  generateCheckerSvg,
  generateDotSvg,
  generateGinghamSvg,
  generateGridSvg,
  generateStripeSvg,
} from '../utils/geometricPatterns';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';

type ZoriPartTab = 'hanao' | 'ura' | 'tsubo';
type HanaoMode = 'solid' | 'pattern';
type HanaoPatternType = 'stripe' | 'dot' | 'grid' | 'gingham' | 'checker';
type ShadingMode = 'none' | 'weak' | 'strong';
type HanaoCurveId = 'back_far' | 'back_near' | 'front_far' | 'front_near';
type HanaoPointKey = 'p0' | 'p1' | 'p2' | 'p3';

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

interface HanaoPatternState {
  patternType: HanaoPatternType;
  stripeDir: StripeDirection;
  dotLayout: DotLayout;
  bgColor: string;
  patternColor: string;
  primaryMm: number;
  secondaryMm: number;
}

interface HanaoPatternOutput {
  svgDataUrl: string;
  tileSizeMm: number;
  bgColor: string;
  patternLabel: string;
  specSummary: string;
}

interface ZoriColorPreset {
  id: string;
  label: string;
  hanaoMode: HanaoMode;
  hanaoColor: string;
  hanaoPattern?: HanaoPatternState;
  uraColor: string;
  tsuboColor: string;
}

interface TileCanvasCache {
  key: string;
  canvas: HTMLCanvasElement;
}

// page.tsx のため export は付けず、調整後にこの配列を上書きして確定する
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

const SHADING_OPACITY: Record<ShadingMode, number> = {
  none: 0,
  weak: 0.32,
  strong: 0.68,
};

const PATTERN_OPTIONS: Array<{ value: HanaoPatternType; label: string }> = [
  { value: 'checker', label: '市松' },
  { value: 'stripe', label: '縞' },
  { value: 'dot', label: '水玉' },
  { value: 'grid', label: '格子' },
  { value: 'gingham', label: 'ギンガム' },
];

const PATTERN_LABELS: Record<HanaoPatternType, string> = {
  stripe: '縞',
  dot: '水玉',
  grid: '格子',
  gingham: 'ギンガム',
  checker: '市松',
};

const HANAO_LOGICAL_WIDTH_MM = 320;
const TILE_CANVAS_SIZE = 384;

const DEFAULT_HANAO_PATTERN: HanaoPatternState = {
  patternType: 'checker',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#f2eada',
  patternColor: '#223a70',
  primaryMm: 10,
  secondaryMm: 10,
};

const ZORI_COLOR_PRESETS: ZoriColorPreset[] = [
  {
    id: 'classic-enji',
    label: '臙脂 × 生成り × 漆黒',
    hanaoMode: 'solid',
    hanaoColor: '#b94047',
    uraColor: '#f2eada',
    tsuboColor: '#17161a',
  },
  {
    id: 'modern-kon',
    label: '紺 × 白練 × 紅色',
    hanaoMode: 'solid',
    hanaoColor: '#223a70',
    uraColor: '#f3f3f2',
    tsuboColor: '#d7003a',
  },
  {
    id: 'chic-sumi',
    label: '漆黒 × 海老茶 × 金',
    hanaoMode: 'solid',
    hanaoColor: '#17161a',
    uraColor: '#773c30',
    tsuboColor: '#e6b422',
  },
  {
    id: 'pattern-ichimatsu',
    label: '市松（生成り×紺）× 紅',
    hanaoMode: 'pattern',
    hanaoColor: '#223a70',
    hanaoPattern: {
      patternType: 'checker',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#f2eada',
      patternColor: '#223a70',
      primaryMm: 10,
      secondaryMm: 10,
    },
    uraColor: '#17161a',
    tsuboColor: '#a22041',
  },
  {
    id: 'pattern-dot',
    label: '水玉（青磁×白練）× 鴇',
    hanaoMode: 'pattern',
    hanaoColor: '#7ebea5',
    hanaoPattern: {
      patternType: 'dot',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: '#7ebea5',
      patternColor: '#f3f3f2',
      primaryMm: 4,
      secondaryMm: 10,
    },
    uraColor: '#f2eada',
    tsuboColor: '#f4b3c2',
  },
];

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
  }));
}

function getCurvePoint(curve: HanaoCurveSpec, key: HanaoPointKey): [number, number] {
  if (key === 'p0') return curve.p0;
  if (key === 'p1') return curve.p1;
  if (key === 'p2') return curve.p2;
  return curve.p3;
}

function withCurvePoint(
  curve: HanaoCurveSpec,
  key: HanaoPointKey,
  nextPt: [number, number]
): HanaoCurveSpec {
  const rx = Math.round(Math.max(0, Math.min(100, nextPt[0])) * 10) / 10;
  const ry = Math.round(Math.max(0, Math.min(100, nextPt[1])) * 10) / 10;
  const updated: [number, number] = [rx, ry];
  if (key === 'p0') return { ...curve, p0: updated };
  if (key === 'p1') return { ...curve, p1: updated };
  if (key === 'p2') return { ...curve, p2: updated };
  return { ...curve, p3: updated };
}

function formatCurveTuple(pt: [number, number]): string {
  return '[' + pt[0].toFixed(1) + ', ' + pt[1].toFixed(1) + ']';
}

function formatCurvesAsCode(curves: HanaoCurveSpec[]): string {
  const lines: string[] = ['const INITIAL_HANAO_CURVES: HanaoCurveSpec[] = ['];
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
    lines.push('  },');
  }
  lines.push('];');
  return lines.join('\n');
}

function evalCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number
): Point2D {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const w0 = mt2 * mt;
  const w1 = 3 * mt2 * t;
  const w2 = 3 * mt * t2;
  const w3 = t2 * t;
  return {
    x: w0 * p0.x + w1 * p1.x + w2 * p2.x + w3 * p3.x,
    y: w0 * p0.y + w1 * p1.y + w2 * p2.y + w3 * p3.y,
  };
}

function evalCubicBezierTangent(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number
): Point2D {
  const mt = 1 - t;
  const tx =
    3 * mt * mt * (p1.x - p0.x) +
    6 * mt * t * (p2.x - p1.x) +
    3 * t * t * (p3.x - p2.x);
  const ty =
    3 * mt * mt * (p1.y - p0.y) +
    6 * mt * t * (p2.y - p1.y) +
    3 * t * t * (p3.y - p2.y);
  const len = Math.hypot(tx, ty);
  if (len > 1e-5) {
    return { x: tx / len, y: ty / len };
  }
  const fx = p3.x - p0.x;
  const fy = p3.y - p0.y;
  const flen = Math.hypot(fx, fy);
  if (flen > 1e-5) {
    return { x: fx / flen, y: fy / flen };
  }
  return { x: 1, y: 0 };
}

function sampleHanaoCurve(
  curve: HanaoCurveSpec,
  width: number,
  height: number
): CurveSample[] {
  const p0: Point2D = {
    x: (curve.p0[0] / 100) * width,
    y: (curve.p0[1] / 100) * height,
  };
  const p1: Point2D = {
    x: (curve.p1[0] / 100) * width,
    y: (curve.p1[1] / 100) * height,
  };
  const p2: Point2D = {
    x: (curve.p2[0] / 100) * width,
    y: (curve.p2[1] / 100) * height,
  };
  const p3: Point2D = {
    x: (curve.p3[0] / 100) * width,
    y: (curve.p3[1] / 100) * height,
  };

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
    samples.push({
      x: pt.x,
      y: pt.y,
      nx: -tan.y,
      ny: tan.x,
      s: arcLen,
    });
  }

  return samples;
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
  ctx.fillRect(
    minU - pad,
    minV - pad,
    maxU - minU + pad * 2,
    maxV - minV + pad * 2
  );
  ctx.restore();
}

function mapCurveSourcePoint(
  u: number,
  v: number,
  srcScale: number,
  rotate90: boolean
): Point2D {
  if (rotate90) {
    return { x: v * srcScale, y: -u * srcScale };
  }
  return { x: u * srcScale, y: v * srcScale };
}

function drawWarpedHanaoLayer(params: {
  targetCtx: CanvasRenderingContext2D;
  width: number;
  height: number;
  hanaoMaskImg: HTMLImageElement;
  tileCanvas: HTMLCanvasElement;
  bgColor: string;
  tileSizeMm: number;
  curves: HanaoCurveSpec[];
  rotate90: boolean;
  fillMissingBg: boolean;
}) {
  const {
    targetCtx,
    width,
    height,
    hanaoMaskImg,
    tileCanvas,
    bgColor,
    tileSizeMm,
    curves,
    rotate90,
    fillMissingBg,
  } = params;

  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = width;
  layerCanvas.height = height;
  const lCtx = layerCanvas.getContext('2d');
  if (!lCtx) return;

  if (fillMissingBg) {
    lCtx.fillStyle = bgColor;
    lCtx.fillRect(0, 0, width, height);
  }

  const pattern = lCtx.createPattern(tileCanvas, 'repeat');
  if (!pattern) {
    lCtx.fillStyle = bgColor;
    lCtx.fillRect(0, 0, width, height);
  } else {
    const minDim = Math.min(width, height);
    const baseTilePx = Math.max(
      8,
      width * (tileSizeMm / HANAO_LOGICAL_WIDTH_MM)
    );
    const expandPx = Math.max(0.65, minDim * 0.00075);
    const vSegments = 2;

    for (let o = 0; o < CURVE_DRAW_ORDER.length; o += 1) {
      const targetId = CURVE_DRAW_ORDER[o];
      const curve = curves.find((item) => item.id === targetId);
      if (!curve) continue;

      const samples = sampleHanaoCurve(curve, width, height);
      const halfW = (curve.widthPct / 100) * minDim * 0.5;
      const curveScale = Math.max(0.2, curve.scale);
      const curveTilePx = Math.max(6, baseTilePx * curveScale);
      const srcScale = tileCanvas.width / curveTilePx;
      const srcPad = Math.max(12, srcScale * expandPx * 4);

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

          const s00 = mapCurveSourcePoint(a.s, v0, srcScale, rotate90);
          const s01 = mapCurveSourcePoint(a.s, v1, srcScale, rotate90);
          const s10 = mapCurveSourcePoint(b.s, v0, srcScale, rotate90);
          const s11 = mapCurveSourcePoint(b.s, v1, srcScale, rotate90);

          drawTexturedTriangle(
            lCtx,
            pattern,
            d00,
            d10,
            d11,
            s00,
            s10,
            s11,
            expandPx,
            srcPad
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
            expandPx,
            srcPad
          );
        }
      }
    }
  }

  lCtx.globalCompositeOperation = 'destination-in';
  lCtx.drawImage(hanaoMaskImg, 0, 0, width, height);

  targetCtx.drawImage(layerCanvas, 0, 0);
}

function buildCurveRibbonPath(curve: HanaoCurveSpec): string {
  const samples = sampleHanaoCurve(curve, 100, 100);
  if (samples.length === 0) return '';
  const halfW = curve.widthPct * 0.5;
  const parts: string[] = [];

  for (let i = 0; i < samples.length; i += 1) {
    const p = samples[i];
    const x = p.x + p.nx * halfW;
    const y = p.y + p.ny * halfW;
    parts.push((i === 0 ? 'M ' : 'L ') + x.toFixed(2) + ' ' + y.toFixed(2));
  }
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const p = samples[i];
    const x = p.x - p.nx * halfW;
    const y = p.y - p.ny * halfW;
    parts.push('L ' + x.toFixed(2) + ' ' + y.toFixed(2));
  }
  parts.push('Z');
  return parts.join(' ');
}

function buildCurveCenterPath(curve: HanaoCurveSpec): string {
  return (
    'M ' +
    curve.p0[0].toFixed(2) +
    ' ' +
    curve.p0[1].toFixed(2) +
    ' C ' +
    curve.p1[0].toFixed(2) +
    ' ' +
    curve.p1[1].toFixed(2) +
    ' ' +
    curve.p2[0].toFixed(2) +
    ' ' +
    curve.p2[1].toFixed(2) +
    ' ' +
    curve.p3[0].toFixed(2) +
    ' ' +
    curve.p3[1].toFixed(2)
  );
}

function createSerialId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return 'IRO-ZRI-' + String(num);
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

function formatYen(amount: number): string {
  return '¥' + amount.toLocaleString('ja-JP');
}

function buildHanaoPatternOutput(state: HanaoPatternState): HanaoPatternOutput {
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

  if (patternType === 'stripe') {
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
    '柄種: ' +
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
  patternOutput: HanaoPatternOutput,
  tileCanvasSize: number
): Promise<HTMLCanvasElement> {
  const tileImg = await loadImage(patternOutput.svgDataUrl);
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = tileCanvasSize;
  tileCanvas.height = tileCanvasSize;
  const tCtx = tileCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = patternOutput.bgColor;
    tCtx.fillRect(0, 0, tileCanvasSize, tileCanvasSize);
    tCtx.drawImage(tileImg, 0, 0, tileCanvasSize, tileCanvasSize);
  }
  return tileCanvas;
}

async function renderZoriCompositePngDataUrl(params: {
  daiSrc: string;
  hanaoMode: HanaoMode;
  hanaoColor: string;
  hanaoPatternOutput: HanaoPatternOutput;
  hanaoCurves: HanaoCurveSpec[];
  warpEnabled: boolean;
  hanaoRotate90: boolean;
  uraColor: string;
  tsuboColor: string;
  shadingOpacity: number;
}): Promise<string> {
  const {
    daiSrc,
    hanaoMode,
    hanaoColor,
    hanaoPatternOutput,
    hanaoCurves,
    warpEnabled,
    hanaoRotate90,
    uraColor,
    tsuboColor,
    shadingOpacity,
  } = params;

  const [daiImg, uraImg, hanaoImg, tsuboImg] = await Promise.all([
    loadImage(daiSrc),
    loadImage(ZORI_BASE_IMAGES.ura),
    loadImage(ZORI_BASE_IMAGES.hanao),
    loadImage(ZORI_BASE_IMAGES.tsubo),
  ]);

  const width = daiImg.naturalWidth || 1000;
  const height = daiImg.naturalHeight || 1000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('合成用キャンバスの初期化に失敗しました。');
  }

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(daiImg, 0, 0, width, height);

  const drawMaskedSolidLayer = (maskImg: HTMLImageElement, color: string) => {
    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const lCtx = layer.getContext('2d');
    if (!lCtx) return;

    lCtx.fillStyle = color;
    lCtx.fillRect(0, 0, width, height);

    if (shadingOpacity > 0) {
      lCtx.save();
      lCtx.globalCompositeOperation = 'multiply';
      lCtx.globalAlpha = shadingOpacity;
      lCtx.drawImage(maskImg, 0, 0, width, height);
      lCtx.restore();
    }

    lCtx.globalCompositeOperation = 'destination-in';
    lCtx.drawImage(maskImg, 0, 0, width, height);
    ctx.drawImage(layer, 0, 0);
  };

  drawMaskedSolidLayer(uraImg, uraColor);

  if (hanaoMode === 'pattern') {
    const hanaoLayer = document.createElement('canvas');
    hanaoLayer.width = width;
    hanaoLayer.height = height;
    const hCtx = hanaoLayer.getContext('2d');

    if (hCtx) {
      const tileCanvas = await createPatternTileCanvas(
        hanaoPatternOutput,
        TILE_CANVAS_SIZE
      );

      if (warpEnabled) {
        drawWarpedHanaoLayer({
          targetCtx: hCtx,
          width,
          height,
          hanaoMaskImg: hanaoImg,
          tileCanvas,
          bgColor: hanaoPatternOutput.bgColor,
          tileSizeMm: hanaoPatternOutput.tileSizeMm,
          curves: hanaoCurves,
          rotate90: hanaoRotate90,
          fillMissingBg: true,
        });
      } else {
        const flatTilePx = Math.max(
          10,
          Math.round(
            width * (hanaoPatternOutput.tileSizeMm / HANAO_LOGICAL_WIDTH_MM)
          )
        );
        const flatCanvas = document.createElement('canvas');
        flatCanvas.width = flatTilePx;
        flatCanvas.height = flatTilePx;
        const fCtx = flatCanvas.getContext('2d');
        if (fCtx) {
          fCtx.drawImage(tileCanvas, 0, 0, flatTilePx, flatTilePx);
          const pattern = hCtx.createPattern(flatCanvas, 'repeat');
          hCtx.fillStyle = pattern || hanaoPatternOutput.bgColor;
        } else {
          hCtx.fillStyle = hanaoPatternOutput.bgColor;
        }
        hCtx.fillRect(0, 0, width, height);
        hCtx.globalCompositeOperation = 'destination-in';
        hCtx.drawImage(hanaoImg, 0, 0, width, height);
      }

      if (shadingOpacity > 0) {
        hCtx.save();
        hCtx.globalCompositeOperation = 'multiply';
        hCtx.globalAlpha = shadingOpacity;
        hCtx.drawImage(hanaoImg, 0, 0, width, height);
        hCtx.restore();
      }

      hCtx.globalCompositeOperation = 'destination-in';
      hCtx.drawImage(hanaoImg, 0, 0, width, height);
      ctx.drawImage(hanaoLayer, 0, 0);
    }
  } else {
    drawMaskedSolidLayer(hanaoImg, hanaoColor);
  }

  drawMaskedSolidLayer(tsuboImg, tsuboColor);

  return canvas.toDataURL('image/png');
}

function PatternGlyph({ type }: { type: HanaoPatternType }) {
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

function MaskedZoriLayer({
  src,
  fillStyle,
  shadingOpacity,
  layerOpacity = 1,
  onError,
}: {
  src: string;
  fillStyle: CSSProperties;
  shadingOpacity: number;
  layerOpacity?: number;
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
    <div
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity: layerOpacity }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ ...fillStyle, ...maskStyle }}
      />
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
  tileCanvas,
  bgColor,
  tileSizeMm,
  curves,
  rotate90,
  fillMissingBg,
  maxRenderSize,
}: {
  hanaoMaskImg: HTMLImageElement;
  tileCanvas: HTMLCanvasElement;
  bgColor: string;
  tileSizeMm: number;
  curves: HanaoCurveSpec[];
  rotate90: boolean;
  fillMissingBg: boolean;
  maxRenderSize: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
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
        width: targetW,
        height: targetH,
        hanaoMaskImg,
        tileCanvas,
        bgColor,
        tileSizeMm,
        curves,
        rotate90,
        fillMissingBg,
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [
    hanaoMaskImg,
    tileCanvas,
    bgColor,
    tileSizeMm,
    curves,
    rotate90,
    fillMissingBg,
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

function HanaoMeshOverlay({
  curves,
  activeCurveId,
  onSelectCurve,
  onUpdatePoint,
}: {
  curves: HanaoCurveSpec[];
  activeCurveId: HanaoCurveId;
  onSelectCurve: (id: HanaoCurveId) => void;
  onUpdatePoint: (
    curveId: HanaoCurveId,
    key: HanaoPointKey,
    nextPt: [number, number]
  ) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ curveId: HanaoCurveId; key: HanaoPointKey } | null>(
    null
  );
  const [draggingKey, setDraggingKey] = useState<HanaoPointKey | null>(null);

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
    return [
      Math.max(0, Math.min(100, x)),
      Math.max(0, Math.min(100, y)),
    ];
  };

  const handlePointPointerDown = (
    e: ReactPointerEvent<SVGCircleElement>,
    curveId: HanaoCurveId,
    key: HanaoPointKey
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectCurve(curveId);
    dragRef.current = { curveId, key };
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
    onUpdatePoint(drag.curveId, drag.key, pt);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDraggingKey(null);
  };

  const activeCurve = curves.find((c) => c.id === activeCurveId) ?? curves[0];

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="absolute inset-0 z-20 h-full w-full touch-none select-none"
    >
      {curves.map((curve) => {
        if (curve.id === activeCurve.id) return null;
        const ribbonD = buildCurveRibbonPath(curve);
        const centerD = buildCurveCenterPath(curve);
        const midPt = evalCubicBezier(
          { x: curve.p0[0], y: curve.p0[1] },
          { x: curve.p1[0], y: curve.p1[1] },
          { x: curve.p2[0], y: curve.p2[1] },
          { x: curve.p3[0], y: curve.p3[1] },
          0.5
        );
        return (
          <g
            key={curve.id}
            onClick={() => onSelectCurve(curve.id)}
            className="cursor-pointer"
          >
            <path
              d={ribbonD}
              fill="rgba(115, 115, 115, 0.06)"
              stroke="#a3a3a3"
              strokeWidth="0.22"
            />
            <path
              d={centerD}
              fill="none"
              stroke="#737373"
              strokeWidth="0.24"
              strokeDasharray="0.9 0.7"
            />
            <circle
              cx={midPt.x}
              cy={midPt.y}
              r="1.9"
              fill="#ffffff"
              stroke="#525252"
              strokeWidth="0.28"
            />
            <text
              x={midPt.x}
              y={midPt.y + 0.65}
              textAnchor="middle"
              fontSize="1.85"
              fontFamily="monospace"
              fill="#262626"
            >
              {CURVE_BADGE_NUMBERS[curve.id]}
            </text>
          </g>
        );
      })}

      <g>
        <path
          d={buildCurveRibbonPath(activeCurve)}
          fill="rgba(10, 10, 10, 0.05)"
          stroke="#0a0a0a"
          strokeWidth="0.3"
        />
        <path
          d={buildCurveCenterPath(activeCurve)}
          fill="none"
          stroke="#0a0a0a"
          strokeWidth="0.24"
          strokeDasharray="1.0 0.7"
        />
        <line
          x1={activeCurve.p0[0]}
          y1={activeCurve.p0[1]}
          x2={activeCurve.p1[0]}
          y2={activeCurve.p1[1]}
          stroke="#525252"
          strokeWidth="0.22"
        />
        <line
          x1={activeCurve.p3[0]}
          y1={activeCurve.p3[1]}
          x2={activeCurve.p2[0]}
          y2={activeCurve.p2[1]}
          stroke="#525252"
          strokeWidth="0.22"
        />

        {POINT_KEYS.map((item) => {
          const pt = getCurvePoint(activeCurve, item.key);
          const isAnchor = item.key === 'p0' || item.key === 'p3';
          const isDragging = draggingKey === item.key;
          const labelY =
            item.key === 'p1' || item.key === 'p2' ? pt[1] - 2.1 : pt[1] + 3.2;

          return (
            <g key={item.key}>
              {isAnchor ? (
                <rect
                  x={pt[0] - (isDragging ? 1.15 : 0.95)}
                  y={pt[1] - (isDragging ? 1.15 : 0.95)}
                  width={isDragging ? 2.3 : 1.9}
                  height={isDragging ? 2.3 : 1.9}
                  fill="#ffffff"
                  stroke="#0a0a0a"
                  strokeWidth="0.38"
                />
              ) : (
                <circle
                  cx={pt[0]}
                  cy={pt[1]}
                  r={isDragging ? 1.25 : 0.98}
                  fill="#0a0a0a"
                  stroke="#ffffff"
                  strokeWidth="0.35"
                />
              )}
              <text
                x={pt[0]}
                y={labelY}
                textAnchor="middle"
                fontSize="1.9"
                fontFamily="monospace"
                fill="#0a0a0a"
                stroke="#ffffff"
                strokeWidth="0.4"
                paintOrder="stroke fill"
              >
                {item.key.toUpperCase()}
              </text>
              <circle
                cx={pt[0]}
                cy={pt[1]}
                r="3.2"
                fill="transparent"
                onPointerDown={(e) =>
                  handlePointPointerDown(e, activeCurve.id, item.key)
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

function ZoriCompositeStage({
  selectedDai,
  hanaoMode,
  hanaoColor,
  hanaoFillStyle,
  hanaoMaskImg,
  tileCanvas,
  hanaoPatternOutput,
  hanaoCurves,
  warpEnabled,
  hanaoRotate90,
  uraColor,
  tsuboColor,
  shadingOpacity,
  maxWidthClass,
  maxRenderSize,
  showMeshOverlay,
  isolateHanao,
  activeCurveId,
  onSelectCurve,
  onUpdateCurvePoint,
  onImageError,
}: {
  selectedDai: ZoriDaiOption | undefined;
  hanaoMode: HanaoMode;
  hanaoColor: string;
  hanaoFillStyle: CSSProperties;
  hanaoMaskImg: HTMLImageElement | null;
  tileCanvas: HTMLCanvasElement | null;
  hanaoPatternOutput: HanaoPatternOutput;
  hanaoCurves: HanaoCurveSpec[];
  warpEnabled: boolean;
  hanaoRotate90: boolean;
  uraColor: string;
  tsuboColor: string;
  shadingOpacity: number;
  maxWidthClass: string;
  maxRenderSize: number;
  showMeshOverlay: boolean;
  isolateHanao: boolean;
  activeCurveId: HanaoCurveId;
  onSelectCurve: (id: HanaoCurveId) => void;
  onUpdateCurvePoint: (
    curveId: HanaoCurveId,
    key: HanaoPointKey,
    nextPt: [number, number]
  ) => void;
  onImageError: (src: string) => void;
}) {
  const dimOpacity = isolateHanao ? 0.16 : 1;
  const useWarpedCanvas =
    hanaoMode === 'pattern' && warpEnabled && hanaoMaskImg && tileCanvas;

  const hanaoMaskUrl = 'url("' + ZORI_BASE_IMAGES.hanao + '")';
  const hanaoFallbackMaskStyle: CSSProperties = {
    backgroundColor: hanaoMode === 'pattern' ? hanaoPatternOutput.bgColor : hanaoColor,
    WebkitMaskImage: hanaoMaskUrl,
    maskImage: hanaoMaskUrl,
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
  };

  return (
    <div
      className={'relative aspect-square w-full mx-auto bg-white ' + maxWidthClass}
    >
      {selectedDai && (
        <React.Fragment>
          <img
            src={selectedDai.image}
            alt={selectedDai.name + ' プレビュー'}
            onError={() => onImageError(selectedDai.image)}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity"
            style={{ opacity: dimOpacity }}
          />
          <MaskedZoriLayer
            src={ZORI_BASE_IMAGES.ura}
            fillStyle={{ backgroundColor: uraColor }}
            shadingOpacity={shadingOpacity}
            layerOpacity={dimOpacity}
            onError={onImageError}
          />
          {useWarpedCanvas ? (
            <div className="pointer-events-none absolute inset-0 h-full w-full">
              <HanaoWarpedCanvas
                hanaoMaskImg={hanaoMaskImg}
                tileCanvas={tileCanvas}
                bgColor={hanaoPatternOutput.bgColor}
                tileSizeMm={hanaoPatternOutput.tileSizeMm}
                curves={hanaoCurves}
                rotate90={hanaoRotate90}
                fillMissingBg={!showMeshOverlay}
                maxRenderSize={maxRenderSize}
              />
              {showMeshOverlay && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
                  style={hanaoFallbackMaskStyle}
                />
              )}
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
              fillStyle={hanaoFillStyle}
              shadingOpacity={shadingOpacity}
              onError={onImageError}
            />
          )}
          <MaskedZoriLayer
            src={ZORI_BASE_IMAGES.tsubo}
            fillStyle={{ backgroundColor: tsuboColor }}
            shadingOpacity={shadingOpacity}
            layerOpacity={dimOpacity}
            onError={onImageError}
          />
          {showMeshOverlay && (
            <HanaoMeshOverlay
              curves={hanaoCurves}
              activeCurveId={activeCurveId}
              onSelectCurve={onSelectCurve}
              onUpdatePoint={onUpdatePoint}
            />
          )}
        </React.Fragment>
      )}
    </div>
  );
}

function HanaoMeshAdjustPanel({
  curves,
  activeCurveId,
  isolateHanao,
  copyCurveFeedback,
  onSelectCurve,
  onToggleIsolateHanao,
  onApplyTestStripe,
  onUpdatePoint,
  onUpdateField,
  onCopyCode,
  onReset,
}: {
  curves: HanaoCurveSpec[];
  activeCurveId: HanaoCurveId;
  isolateHanao: boolean;
  copyCurveFeedback: 'idle' | 'copied' | 'error';
  onSelectCurve: (id: HanaoCurveId) => void;
  onToggleIsolateHanao: () => void;
  onApplyTestStripe: () => void;
  onUpdatePoint: (
    curveId: HanaoCurveId,
    key: HanaoPointKey,
    nextPt: [number, number]
  ) => void;
  onUpdateField: (
    curveId: HanaoCurveId,
    field: 'widthPct' | 'scale' | 'segments',
    value: number
  ) => void;
  onCopyCode: () => void;
  onReset: () => void;
}) {
  const activeCurve = curves.find((c) => c.id === activeCurveId) ?? curves[0];

  return (
    <div className="bg-white border border-neutral-300 p-4 sm:p-5 text-left space-y-4 animate-fade-in">
      <div className="pb-3 border-b border-neutral-200 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-[11.5px] font-semibold tracking-[0.06em] text-neutral-950">
            鼻緒ベジェ曲線メッシュ調整（4本）
          </h4>
          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
            プレビュー上の四角（P0/P3）・丸（P1/P2）をドラッグするか、下のスライダーで合わせ込みます。確定後にコードをコピーして INITIAL_HANAO_CURVES を更新してください。
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={onToggleIsolateHanao}
            className={
              'px-2.5 py-1 text-[10px] border transition-colors ' +
              (isolateHanao
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950')
            }
          >
            鼻緒のみ強調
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

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-neutral-100 p-0.5 border border-neutral-200">
        {curves.map((curve) => {
          const active = curve.id === activeCurve.id;
          return (
            <button
              key={curve.id}
              type="button"
              onClick={() => onSelectCurve(curve.id)}
              className={
                'py-1.5 px-1 text-[10.5px] transition-colors truncate ' +
                (active
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-600 hover:text-neutral-950')
              }
            >
              {CURVE_SHORT_LABELS[curve.id]}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 border border-neutral-200 bg-neutral-50/50 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-neutral-900">
            {activeCurve.label}
          </span>
          <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400">
            {activeCurve.id}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-3">
          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>WIDTH / 太さ</span>
              <span className="font-mono text-neutral-900">
                {activeCurve.widthPct.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min="1.0"
              max="15.0"
              step="0.1"
              value={activeCurve.widthPct}
              onChange={(e) =>
                onUpdateField(activeCurve.id, 'widthPct', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>SCALE / 遠近比</span>
              <span className="font-mono text-neutral-900">
                {activeCurve.scale.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0.30"
              max="1.80"
              step="0.01"
              value={activeCurve.scale}
              onChange={(e) =>
                onUpdateField(activeCurve.id, 'scale', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
              <span>SEGMENTS / 分割</span>
              <span className="font-mono text-neutral-900">
                {String(Math.round(activeCurve.segments))}
              </span>
            </div>
            <input
              type="range"
              min="8"
              max="48"
              step="1"
              value={activeCurve.segments}
              onChange={(e) =>
                onUpdateField(activeCurve.id, 'segments', Number(e.target.value))
              }
              className="lab-slider"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200">
          {POINT_KEYS.map((item) => {
            const pt = getCurvePoint(activeCurve, item.key);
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
                      min="0"
                      max="100"
                      step="0.1"
                      value={pt[0]}
                      onChange={(e) =>
                        onUpdatePoint(activeCurve.id, item.key, [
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
                      min="0"
                      max="100"
                      step="0.1"
                      value={pt[1]}
                      onChange={(e) =>
                        onUpdatePoint(activeCurve.id, item.key, [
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
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <button
          type="button"
          onClick={onCopyCode}
          className="py-2 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] tracking-[0.06em] transition-colors"
        >
          {copyCurveFeedback === 'copied'
            ? 'INITIAL_HANAO_CURVES をコピーしました'
            : copyCurveFeedback === 'error'
              ? 'コピーに失敗しました'
              : 'INITIAL_HANAO_CURVES をコピー'}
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

function SelectedColorSummary({ hex }: { hex: string }) {
  const reading = getColorReading(hex);
  return (
    <div className="flex items-center justify-between border border-neutral-200 bg-neutral-50/50 px-3 py-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className="h-5 w-5 shrink-0 border border-black/15"
          style={{ backgroundColor: hex }}
        />
        <div className="min-w-0">
          <span className="text-[12px] font-medium text-neutral-950">
            {formatColorShort(hex)}
          </span>
          {reading && (
            <span className="ml-1.5 text-[10px] text-neutral-400">
              {reading}
            </span>
          )}
        </div>
      </div>
      <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums shrink-0">
        {hex.toUpperCase()}
      </span>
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

export default function ZoriPage() {
  const defaultDaiId = ZORI_DAI_OPTIONS[0]?.id ?? 'dai_01';
  const defaultSizeId: ZoriSizeOption['id'] = 'M';

  const [selectedDaiId, setSelectedDaiId] = useState<string>(defaultDaiId);
  const [selectedSizeId, setSelectedSizeId] =
    useState<ZoriSizeOption['id']>(defaultSizeId);
  const [activePart, setActivePart] = useState<ZoriPartTab>('hanao');

  const [hanaoMode, setHanaoMode] = useState<HanaoMode>('solid');
  const [hanaoColor, setHanaoColor] = useState<string>('#b94047');
  const [hanaoPattern, setHanaoPattern] =
    useState<HanaoPatternState>(DEFAULT_HANAO_PATTERN);
  const [uraColor, setUraColor] = useState<string>('#f2eada');
  const [tsuboColor, setTsuboColor] = useState<string>('#17161a');

  const [hanaoCurves, setHanaoCurves] = useState<HanaoCurveSpec[]>(() =>
    cloneCurves(INITIAL_HANAO_CURVES)
  );
  const [warpEnabled, setWarpEnabled] = useState<boolean>(true);
  const [hanaoRotate90, setHanaoRotate90] = useState<boolean>(false);
  const [showMeshPanel, setShowMeshPanel] = useState<boolean>(false);
  const [isolateHanao, setIsolateHanao] = useState<boolean>(false);
  const [activeCurveId, setActiveCurveId] = useState<HanaoCurveId>('front_near');
  const [copyCurveFeedback, setCopyCurveFeedback] = useState<
    'idle' | 'copied' | 'error'
  >('idle');

  const [hanaoMaskImg, setHanaoMaskImg] = useState<HTMLImageElement | null>(
    null
  );
  const [tileCanvasCache, setTileCanvasCache] =
    useState<TileCanvasCache | null>(null);

  const [colorQuery, setColorQuery] = useState<string>('');
  const [openPatternPaletteFor, setOpenPatternPaletteFor] = useState<
    'bg' | 'pattern' | null
  >(null);

  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);

  const [title, setTitle] = useState<string>('カスタム草履');
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    message: string;
    redirectUrl?: string;
  } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const curveCopyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSerialNumber(createSerialId());
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (curveCopyTimerRef.current !== null) {
        window.clearTimeout(curveCopyTimerRef.current);
      }
    };
  }, []);

  const markImageFailed = useCallback((src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);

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

  const selectedDai = useMemo(
    () => getZoriDaiById(selectedDaiId) ?? ZORI_DAI_OPTIONS[0],
    [selectedDaiId]
  );

  const selectedSize = useMemo(
    () =>
      getZoriSizeById(selectedSizeId) ??
      ZORI_SIZE_OPTIONS[1] ??
      ZORI_SIZE_OPTIONS[0],
    [selectedSizeId]
  );

  const uraPresets = useMemo(
    () => resolveColorPresets(ZORI_URA_PRESET_IDS),
    []
  );
  const tsuboPresets = useMemo(
    () => resolveColorPresets(ZORI_TSUBO_PRESET_IDS),
    []
  );

  const hanaoPatternOutput = useMemo(
    () => buildHanaoPatternOutput(hanaoPattern),
    [hanaoPattern]
  );

  const tileCacheKey =
    hanaoPatternOutput.svgDataUrl + '|' + hanaoPatternOutput.bgColor;

  useEffect(() => {
    let cancelled = false;
    createPatternTileCanvas(hanaoPatternOutput, TILE_CANVAS_SIZE)
      .then((canvas) => {
        if (!cancelled) {
          setTileCanvasCache({ key: tileCacheKey, canvas });
        }
      })
      .catch(() => {
        // 次回の再描画にフォールバック
      });
    return () => {
      cancelled = true;
    };
  }, [hanaoPatternOutput, tileCacheKey]);

  const activeTileCanvas = tileCanvasCache ? tileCanvasCache.canvas : null;

  const hanaoFillStyle: CSSProperties = useMemo(() => {
    if (hanaoMode === 'pattern') {
      const tilePct =
        (hanaoPatternOutput.tileSizeMm / HANAO_LOGICAL_WIDTH_MM) * 100;
      const pctStr = tilePct.toFixed(3) + '% ' + tilePct.toFixed(3) + '%';
      return {
        backgroundColor: hanaoPatternOutput.bgColor,
        backgroundImage: 'url("' + hanaoPatternOutput.svgDataUrl + '")',
        backgroundRepeat: 'repeat',
        backgroundPosition: 'center center',
        backgroundSize: pctStr,
      };
    }
    return { backgroundColor: hanaoColor };
  }, [hanaoMode, hanaoColor, hanaoPatternOutput]);

  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle = title.trim() || 'カスタム草履';

  const calculatedPrice = useMemo(() => {
    if (ZORI_BASE_PRICE_YEN === null || !selectedSize) return null;
    return ZORI_BASE_PRICE_YEN + selectedSize.priceDiffYen;
  }, [selectedSize]);

  const fullSpecSummary = useMemo(() => {
    const lines = [
      'アイテム: 草履',
      '台: ' +
        (selectedDai
          ? selectedDai.name + ' (' + selectedDai.id + '.png)'
          : selectedDaiId),
      selectedSize
        ? 'サイズ: ' +
          selectedSize.label +
          '（' +
          selectedSize.footRangeCm +
          ' / 台長 ' +
          selectedSize.daiLengthCm +
          '）'
        : 'サイズ: ' + selectedSizeId,
      hanaoMode === 'pattern'
        ? '鼻緒（表）: 幾何学柄\n' +
          hanaoPatternOutput.specSummary +
          '\n鼻緒表現: ' +
          (warpEnabled ? '4本ベジェ曲線ワープ' : '平面マッピング') +
          (hanaoRotate90 ? ' / 柄90°回転' : '')
        : '鼻緒（表）: 無地 ' + formatColorSpec(hanaoColor),
      '鼻緒裏: ' + formatColorSpec(uraColor),
      'ツボ: ' + formatColorSpec(tsuboColor),
    ];
    if (calculatedPrice !== null) {
      lines.push('参考税込価格: ' + formatYen(calculatedPrice));
    }
    if (memo.trim()) {
      lines.push('メモ: ' + memo.trim());
    }
    return lines.join('\n');
  }, [
    selectedDai,
    selectedDaiId,
    selectedSize,
    selectedSizeId,
    hanaoMode,
    hanaoPatternOutput.specSummary,
    warpEnabled,
    hanaoRotate90,
    hanaoColor,
    uraColor,
    tsuboColor,
    calculatedPrice,
    memo,
  ]);

  const hasMissingImages = useMemo(() => {
    const activeSrcs = [
      selectedDai?.image,
      ZORI_BASE_IMAGES.hanao,
      ZORI_BASE_IMAGES.ura,
      ZORI_BASE_IMAGES.tsubo,
    ].filter((s): s is string => Boolean(s));
    return activeSrcs.filter((src) => Boolean(failedSrcs[src]));
  }, [selectedDai, failedSrcs]);

  const switchPartTab = (part: ZoriPartTab) => {
    setActivePart(part);
    setColorQuery('');
    setOpenPatternPaletteFor(null);
  };

  const handleApplyPreset = (preset: ZoriColorPreset) => {
    setHanaoMode(preset.hanaoMode);
    setHanaoColor(preset.hanaoColor);
    if (preset.hanaoPattern) {
      setHanaoPattern(preset.hanaoPattern);
    }
    setUraColor(preset.uraColor);
    setTsuboColor(preset.tsuboColor);
    setOpenPatternPaletteFor(null);
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleSwapPatternColors = () => {
    setHanaoPattern((prev) => ({
      ...prev,
      bgColor: prev.patternColor,
      patternColor: prev.bgColor,
    }));
    setSubmitResult(null);
  };

  const handleUpdateCurvePoint = useCallback(
    (curveId: HanaoCurveId, key: HanaoPointKey, nextPt: [number, number]) => {
      setHanaoCurves((prev) =>
        prev.map((curve) =>
          curve.id === curveId ? withCurvePoint(curve, key, nextPt) : curve
        )
      );
    },
    []
  );

  const handleUpdateCurveField = useCallback(
    (
      curveId: HanaoCurveId,
      field: 'widthPct' | 'scale' | 'segments',
      value: number
    ) => {
      setHanaoCurves((prev) =>
        prev.map((curve) => {
          if (curve.id !== curveId) return curve;
          if (field === 'widthPct') {
            return { ...curve, widthPct: Math.round(value * 10) / 10 };
          }
          if (field === 'scale') {
            return { ...curve, scale: Math.round(value * 100) / 100 };
          }
          return { ...curve, segments: Math.round(value) };
        })
      );
    },
    []
  );

  const handleApplyTestStripe = () => {
    setActivePart('hanao');
    setHanaoMode('pattern');
    setWarpEnabled(true);
    setHanaoRotate90(false);
    setHanaoPattern({
      patternType: 'stripe',
      stripeDir: 'horizontal',
      dotLayout: 'staggered',
      bgColor: '#f3f3f2',
      patternColor: '#17161a',
      primaryMm: 3,
      secondaryMm: 3,
    });
    setOpenPatternPaletteFor(null);
  };

  const handleCopyCurveCode = async () => {
    const code = formatCurvesAsCode(hanaoCurves);
    try {
      await navigator.clipboard.writeText(code);
      setCopyCurveFeedback('copied');
    } catch {
      setCopyCurveFeedback('error');
    }

    if (curveCopyTimerRef.current !== null) {
      window.clearTimeout(curveCopyTimerRef.current);
    }
    curveCopyTimerRef.current = window.setTimeout(() => {
      setCopyCurveFeedback('idle');
    }, 2500);
  };

  const handleResetCurves = () => {
    setHanaoCurves(cloneCurves(INITIAL_HANAO_CURVES));
  };

  const handleToggleMeshPanel = () => {
    setShowMeshPanel((prev) => {
      const next = !prev;
      if (!next) {
        setIsolateHanao(false);
      }
      return next;
    });
  };

  const handleCopySpec = async () => {
    const text = [
      'ID: ' + (serialNumber || 'IRO-ZRI'),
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

  const handleRegenerateId = () => {
    setSerialNumber(createSerialId());
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleDownloadPng = async () => {
    if (!selectedDai) return;
    setIsExporting(true);
    setSubmitError(null);
    try {
      const dataUrl = await renderZoriCompositePngDataUrl({
        daiSrc: selectedDai.image,
        hanaoMode,
        hanaoColor,
        hanaoPatternOutput,
        hanaoCurves,
        warpEnabled,
        hanaoRotate90,
        uraColor,
        tsuboColor,
        shadingOpacity,
      });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download =
        (serialNumber || 'IRO-ZRI') + '-' + selectedDai.id + '.png';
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
    if (!selectedDai) return;
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitResult(null);

    try {
      const currentId = serialNumber || createSerialId();
      if (!serialNumber) {
        setSerialNumber(currentId);
      }

      const imageUrl = await renderZoriCompositePngDataUrl({
        daiSrc: selectedDai.image,
        hanaoMode,
        hanaoColor,
        hanaoPatternOutput,
        hanaoCurves,
        warpEnabled,
        hanaoRotate90,
        uraColor,
        tsuboColor,
        shadingOpacity,
      });

      const result = await processMakeshopOrder({
        title: trimmedTitle,
        serialNumber: currentId,
        imageUrl,
        itemType: 'zori',
        creationMode: 'zori',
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

  const activeSubPartHex = activePart === 'ura' ? uraColor : tsuboColor;
  const activeSubPartPresets =
    activePart === 'ura' ? uraPresets : tsuboPresets;
  const hanaoSwatchStyle: CSSProperties =
    hanaoMode === 'pattern'
      ? {
          backgroundColor: hanaoPatternOutput.bgColor,
          backgroundImage: 'url("' + hanaoPatternOutput.svgDataUrl + '")',
          backgroundRepeat: 'repeat',
          backgroundSize: '16px 16px',
        }
      : { backgroundColor: hanaoColor };

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader
        subtitle={
          '台' + String(ZORI_DAI_OPTIONS.length) + '種 × 伝統色114色 × 幾何学5柄'
        }
      />

      <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 flex flex-col lg:flex-row lg:gap-8 xl:gap-10 items-start">
        {/* 左側：純白プレビュー標本ステージ */}
        <div className="w-full lg:w-[56%] shrink-0 lg:sticky lg:top-20 z-30 flex flex-col gap-2.5">
          <div className="bg-white border border-neutral-200 overflow-hidden animate-fade-in">
            <div className="px-4 py-2.5 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 bg-white">
              <div className="flex items-center gap-2.5">
                <span className="text-[12px] font-medium tracking-[0.06em] text-neutral-950">
                  {selectedDai?.name ?? selectedDaiId}
                </span>
                <span className="font-mono text-[10px] tracking-[0.1em] text-neutral-400 border-l border-neutral-200 pl-2.5 tabular-nums">
                  SIZE {selectedSize?.label} / {selectedSize?.daiLengthCm}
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
                  ).map((opt) => {
                    const shadeClass =
                      'px-2.5 py-0.5 text-[10.5px] tracking-[0.04em] transition-colors ' +
                      (shadingMode === opt.id
                        ? 'bg-neutral-950 text-white font-medium'
                        : 'text-neutral-600 hover:text-neutral-950');
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setShadingMode(opt.id)}
                        className={shadeClass}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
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

            <div className="bg-white relative flex flex-col items-center justify-center px-5 py-7 sm:px-10 sm:py-10 min-h-[360px] sm:min-h-[470px]">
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
                <ZoriCompositeStage
                  selectedDai={selectedDai}
                  hanaoMode={hanaoMode}
                  hanaoColor={hanaoColor}
                  hanaoFillStyle={hanaoFillStyle}
                  hanaoMaskImg={hanaoMaskImg}
                  tileCanvas={activeTileCanvas}
                  hanaoPatternOutput={hanaoPatternOutput}
                  hanaoCurves={hanaoCurves}
                  warpEnabled={warpEnabled}
                  hanaoRotate90={hanaoRotate90}
                  uraColor={uraColor}
                  tsuboColor={tsuboColor}
                  shadingOpacity={shadingOpacity}
                  maxWidthClass="max-w-[460px]"
                  maxRenderSize={900}
                  showMeshOverlay={showMeshPanel}
                  isolateHanao={showMeshPanel && isolateHanao}
                  activeCurveId={activeCurveId}
                  onSelectCurve={setActiveCurveId}
                  onUpdateCurvePoint={handleUpdateCurvePoint}
                  onImageError={markImageFailed}
                />
              </div>

              {hasMissingImages.length > 0 && (
                <div className="mt-4 w-full max-w-[460px] border border-red-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-red-700">
                  次の画像ファイルが読み込めませんでした：
                  {hasMissingImages.join(', ')}。public/ 直下に小文字 .png
                  で配置されているかご確認ください。
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 border-t border-neutral-200 bg-neutral-50/40">
              <div className="px-3.5 py-2.5 flex items-center gap-2.5">
                {selectedDai && (
                  <img
                    src={selectedDai.image}
                    alt=""
                    aria-hidden="true"
                    className="h-8 w-8 shrink-0 border border-neutral-200 bg-white object-contain"
                  />
                )}
                <div className="min-w-0 leading-tight">
                  <div className="font-mono text-[8.5px] tracking-[0.14em] text-neutral-400">
                    DAI / 台
                  </div>
                  <div className="truncate text-[11.5px] font-medium text-neutral-950 mt-0.5">
                    {selectedDai?.name ?? selectedDaiId}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => switchPartTab('hanao')}
                className={
                  'px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors ' +
                  (activePart === 'hanao' ? 'bg-white' : 'hover:bg-white/70')
                }
              >
                <span
                  aria-hidden="true"
                  className={
                    'h-8 w-8 shrink-0 border ' +
                    (hanaoMode === 'solid' && isLightColor(hanaoColor)
                      ? 'border-neutral-300'
                      : 'border-black/15')
                  }
                  style={hanaoSwatchStyle}
                />
                <div className="min-w-0 leading-tight">
                  <div className="font-mono text-[8.5px] tracking-[0.14em] text-neutral-400">
                    HANAO / 鼻緒
                  </div>
                  <div className="truncate text-[11.5px] font-medium text-neutral-950 mt-0.5">
                    {hanaoMode === 'pattern'
                      ? '柄：' + hanaoPatternOutput.patternLabel
                      : formatColorShort(hanaoColor)}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => switchPartTab('ura')}
                className={
                  'px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors ' +
                  (activePart === 'ura' ? 'bg-white' : 'hover:bg-white/70')
                }
              >
                <span
                  aria-hidden="true"
                  className={
                    'h-8 w-8 shrink-0 border ' +
                    (isLightColor(uraColor)
                      ? 'border-neutral-300'
                      : 'border-black/15')
                  }
                  style={{ backgroundColor: uraColor }}
                />
                <div className="min-w-0 leading-tight">
                  <div className="font-mono text-[8.5px] tracking-[0.14em] text-neutral-400">
                    URA / 裏
                  </div>
                  <div className="truncate text-[11.5px] font-medium text-neutral-950 mt-0.5">
                    {formatColorShort(uraColor)}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => switchPartTab('tsubo')}
                className={
                  'px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors ' +
                  (activePart === 'tsubo' ? 'bg-white' : 'hover:bg-white/70')
                }
              >
                <span
                  aria-hidden="true"
                  className={
                    'h-8 w-8 shrink-0 border ' +
                    (isLightColor(tsuboColor)
                      ? 'border-neutral-300'
                      : 'border-black/15')
                  }
                  style={{ backgroundColor: tsuboColor }}
                />
                <div className="min-w-0 leading-tight">
                  <div className="font-mono text-[8.5px] tracking-[0.14em] text-neutral-400">
                    TSUBO / ツボ
                  </div>
                  <div className="truncate text-[11.5px] font-medium text-neutral-950 mt-0.5">
                    {formatColorShort(tsuboColor)}
                  </div>
                </div>
              </button>
            </div>

            <div className="border-t border-neutral-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] text-neutral-500">
                {calculatedPrice !== null
                  ? '参考税込価格：' + formatYen(calculatedPrice)
                  : '価格・在庫は注文画面でご確認ください'}
              </span>
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isExporting || hasMissingImages.length > 0}
                className="px-2.5 py-1 text-[10.5px] border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950 hover:text-neutral-950 transition-colors disabled:opacity-40"
              >
                {isExporting ? '作成中...' : 'PNG保存'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 tabular-nums">
                4 CURVES / {warpEnabled ? 'WARP ON' : 'WARP OFF'}
              </span>
              <button
                type="button"
                onClick={handleToggleMeshPanel}
                className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950 transition-colors underline underline-offset-2"
              >
                {showMeshPanel ? 'CLOSE ADJUST ×' : 'MESH ADJUST'}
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
                href="/haneri"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                半襟 →
              </Link>
              <Link
                href="/obiage"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                帯揚げ →
              </Link>
            </div>
          </div>

          {showMeshPanel && (
            <HanaoMeshAdjustPanel
              curves={hanaoCurves}
              activeCurveId={activeCurveId}
              isolateHanao={isolateHanao}
              copyCurveFeedback={copyCurveFeedback}
              onSelectCurve={setActiveCurveId}
              onToggleIsolateHanao={() => setIsolateHanao((prev) => !prev)}
              onApplyTestStripe={handleApplyTestStripe}
              onUpdatePoint={handleUpdateCurvePoint}
              onUpdateField={handleUpdateCurveField}
              onCopyCode={handleCopyCurveCode}
              onReset={handleResetCurves}
            />
          )}
        </div>

        {/* 右側：フラット操作パネル */}
        <div className="w-full lg:w-[44%] flex flex-col gap-3 mt-5 lg:mt-0">
          <div className="bg-white border border-neutral-200 px-4 py-3.5 space-y-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] font-medium tracking-[0.08em] text-neutral-700">
                おすすめ配色
              </span>
              <span className="font-mono text-[9px] tracking-[0.16em] text-neutral-400">
                PRESETS
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ZORI_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="flex items-center gap-1.5 border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] text-neutral-700 transition-colors hover:border-neutral-950 hover:text-neutral-950"
                >
                  <span className="flex shrink-0 border border-black/15">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5"
                      style={{ backgroundColor: preset.hanaoColor }}
                    />
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5"
                      style={{ backgroundColor: preset.uraColor }}
                    />
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5"
                      style={{ backgroundColor: preset.tsuboColor }}
                    />
                  </span>
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            <section className="p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    01
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    台を選ぶ（{ZORI_DAI_OPTIONS.length}種）
                  </h2>
                </div>
                <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
                  {selectedDai?.name ?? selectedDaiId}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {ZORI_DAI_OPTIONS.map((dai) => {
                  const isSelected = dai.id === selectedDaiId;
                  const daiBtnClass =
                    'flex flex-col items-center bg-white border p-1 transition-colors ' +
                    (isSelected
                      ? 'border-neutral-950 ring-1 ring-neutral-950'
                      : 'border-neutral-200 hover:border-neutral-500');
                  const daiLabelClass =
                    'mt-1 font-mono text-[9.5px] leading-none tabular-nums ' +
                    (isSelected
                      ? 'font-semibold text-neutral-950'
                      : 'text-neutral-400');
                  return (
                    <button
                      key={dai.id}
                      type="button"
                      onClick={() => {
                        setSelectedDaiId(dai.id);
                        setSubmitResult(null);
                      }}
                      aria-pressed={isSelected}
                      title={dai.name}
                      className={daiBtnClass}
                    >
                      <img
                        src={dai.image}
                        alt={dai.name}
                        onError={() => markImageFailed(dai.image)}
                        className="aspect-square w-full bg-white object-contain"
                      />
                      <span className={daiLabelClass}>{dai.code}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    02
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    サイズを選ぶ
                  </h2>
                </div>
                <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
                  SIZE
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ZORI_SIZE_OPTIONS.map((size) => {
                  const isSelected = size.id === selectedSizeId;
                  const sizeBtnClass =
                    'border px-2 py-2.5 text-center transition-colors ' +
                    (isSelected
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-500');
                  const rangeClass =
                    'mt-1 text-[9.5px] ' +
                    (isSelected ? 'text-neutral-300' : 'text-neutral-400');
                  return (
                    <button
                      key={size.id}
                      type="button"
                      onClick={() => {
                        setSelectedSizeId(size.id);
                        setSubmitResult(null);
                      }}
                      aria-pressed={isSelected}
                      className={sizeBtnClass}
                    >
                      <div className="font-mono text-[13px] font-medium tracking-[0.06em]">
                        {size.label}
                      </div>
                      <div className={rangeClass}>{size.footRangeCm}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    03
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    鼻緒・裏・ツボの色と柄
                  </h2>
                </div>
                <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
                  PARTS
                </span>
              </div>

              <div className="flex border-b border-neutral-200 gap-5">
                {(
                  [
                    { id: 'hanao', label: '鼻緒（表）' },
                    { id: 'ura', label: '鼻緒裏' },
                    { id: 'tsubo', label: 'ツボ' },
                  ] as const
                ).map((tab) => {
                  const active = activePart === tab.id;
                  const tabClass =
                    'relative pb-2 text-[11.5px] tracking-[0.06em] transition-colors ' +
                    (active
                      ? 'font-medium text-neutral-950'
                      : 'text-neutral-500 hover:text-neutral-900');
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => switchPartTab(tab.id)}
                      className={tabClass}
                    >
                      {tab.label}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {activePart === 'hanao' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="inline-flex w-full bg-neutral-100 p-0.5 border border-neutral-200">
                    <button
                      type="button"
                      onClick={() => {
                        setHanaoMode('solid');
                        setOpenPatternPaletteFor(null);
                      }}
                      className={
                        'flex-1 py-1.5 text-[11px] tracking-[0.06em] transition-colors ' +
                        (hanaoMode === 'solid'
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:text-neutral-950')
                      }
                    >
                      無地（{TRADITIONAL_COLORS.length}色）
                    </button>
                    <button
                      type="button"
                      onClick={() => setHanaoMode('pattern')}
                      className={
                        'flex-1 py-1.5 text-[11px] tracking-[0.06em] transition-colors ' +
                        (hanaoMode === 'pattern'
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:text-neutral-950')
                      }
                    >
                      幾何学柄（5種）
                    </button>
                  </div>

                  {hanaoMode === 'solid' ? (
                    <div className="space-y-3">
                      <SelectedColorSummary hex={hanaoColor} />
                      <SpecimenColorGrid
                        selectedHex={hanaoColor}
                        onSelect={(hex) => {
                          setHanaoColor(hex);
                          setSubmitResult(null);
                        }}
                        query={colorQuery}
                        onQueryChange={setColorQuery}
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <span className="block font-mono text-[9px] tracking-[0.12em] text-neutral-400">
                            WARP / 曲面補正
                          </span>
                          <div className="inline-flex w-full bg-neutral-100 p-0.5 border border-neutral-200">
                            <button
                              type="button"
                              onClick={() => setWarpEnabled(true)}
                              className={
                                'flex-1 py-1 text-[10.5px] transition-colors ' +
                                (warpEnabled
                                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                  : 'text-neutral-500 hover:text-neutral-900')
                              }
                            >
                              曲面ワープ
                            </button>
                            <button
                              type="button"
                              onClick={() => setWarpEnabled(false)}
                              className={
                                'flex-1 py-1 text-[10.5px] transition-colors ' +
                                (!warpEnabled
                                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                  : 'text-neutral-500 hover:text-neutral-900')
                              }
                            >
                              平面
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block font-mono text-[9px] tracking-[0.12em] text-neutral-400">
                            AXIS / 柄の向き
                          </span>
                          <div className="inline-flex w-full bg-neutral-100 p-0.5 border border-neutral-200">
                            <button
                              type="button"
                              onClick={() => setHanaoRotate90(false)}
                              disabled={!warpEnabled}
                              className={
                                'flex-1 py-1 text-[10.5px] transition-colors disabled:opacity-40 ' +
                                (!hanaoRotate90
                                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                  : 'text-neutral-500 hover:text-neutral-900')
                              }
                            >
                              標準
                            </button>
                            <button
                              type="button"
                              onClick={() => setHanaoRotate90(true)}
                              disabled={!warpEnabled}
                              className={
                                'flex-1 py-1 text-[10.5px] transition-colors disabled:opacity-40 ' +
                                (hanaoRotate90
                                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                  : 'text-neutral-500 hover:text-neutral-900')
                              }
                            >
                              90°回転
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {PATTERN_OPTIONS.map((opt) => {
                          const active = hanaoPattern.patternType === opt.value;
                          const patBtnClass =
                            'flex items-center gap-1.5 px-2.5 py-2 text-[11px] tracking-[0.04em] border transition-colors ' +
                            (active
                              ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                              : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400 hover:text-neutral-950');
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setHanaoPattern((prev) => ({
                                  ...prev,
                                  patternType: opt.value,
                                }))
                              }
                              className={patBtnClass}
                            >
                              <PatternGlyph type={opt.value} />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {hanaoPattern.patternType === 'stripe' && (
                        <div className="flex items-center gap-3">
                          <span className="text-[10.5px] text-neutral-500 shrink-0">
                            向き
                          </span>
                          <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
                            {(
                              [
                                { value: 'vertical', label: '縦縞' },
                                { value: 'horizontal', label: '横縞' },
                                { value: 'diagonal', label: '斜め' },
                              ] as const
                            ).map((dir) => {
                              const dirClass =
                                'flex-1 py-1 text-[11px] transition-colors ' +
                                (hanaoPattern.stripeDir === dir.value
                                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                  : 'text-neutral-500 hover:text-neutral-900');
                              return (
                                <button
                                  key={dir.value}
                                  type="button"
                                  onClick={() =>
                                    setHanaoPattern((prev) => ({
                                      ...prev,
                                      stripeDir: dir.value,
                                    }))
                                  }
                                  className={dirClass}
                                >
                                  {dir.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {hanaoPattern.patternType === 'dot' && (
                        <div className="flex items-center gap-3">
                          <span className="text-[10.5px] text-neutral-500 shrink-0">
                            配置
                          </span>
                          <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
                            {(
                              [
                                { value: 'staggered', label: '千鳥' },
                                { value: 'grid', label: '正方格子' },
                              ] as const
                            ).map((layout) => {
                              const layoutClass =
                                'flex-1 py-1 text-[11px] transition-colors ' +
                                (hanaoPattern.dotLayout === layout.value
                                  ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                  : 'text-neutral-500 hover:text-neutral-900');
                              return (
                                <button
                                  key={layout.value}
                                  type="button"
                                  onClick={() =>
                                    setHanaoPattern((prev) => ({
                                      ...prev,
                                      dotLayout: layout.value,
                                    }))
                                  }
                                  className={layoutClass}
                                >
                                  {layout.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-4 border-t border-neutral-200 pt-4">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[11px] text-neutral-600">
                            寸法（mm目安）
                          </span>
                          <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 tabular-nums">
                            REPEAT {hanaoPatternOutput.tileSizeMm}mm
                          </span>
                        </div>

                        {hanaoPattern.patternType === 'dot' && (
                          <div className="space-y-4">
                            <div>
                              <div className="flex justify-between items-baseline mb-2">
                                <span className="text-[11px] text-neutral-600">
                                  水玉の直径
                                </span>
                                <span className="font-mono text-[11.5px] font-medium text-neutral-950 tabular-nums">
                                  {hanaoPattern.primaryMm * 2}
                                  <span className="text-[9.5px] text-neutral-400 ml-0.5">
                                    mm
                                  </span>
                                </span>
                              </div>
                              <input
                                type="range"
                                min="1"
                                max="30"
                                value={hanaoPattern.primaryMm}
                                onChange={(e) =>
                                  setHanaoPattern((prev) => ({
                                    ...prev,
                                    primaryMm: Number(e.target.value),
                                  }))
                                }
                                className="lab-slider"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between items-baseline mb-2">
                                <span className="text-[11px] text-neutral-600">
                                  間隔（余白）
                                </span>
                                <span className="font-mono text-[11.5px] font-medium text-neutral-950 tabular-nums">
                                  {hanaoPattern.secondaryMm}
                                  <span className="text-[9.5px] text-neutral-400 ml-0.5">
                                    mm
                                  </span>
                                </span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="60"
                                value={hanaoPattern.secondaryMm}
                                onChange={(e) =>
                                  setHanaoPattern((prev) => ({
                                    ...prev,
                                    secondaryMm: Number(e.target.value),
                                  }))
                                }
                                className="lab-slider"
                              />
                            </div>
                          </div>
                        )}

                        {hanaoPattern.patternType === 'checker' && (
                          <div>
                            <div className="flex justify-between items-baseline mb-2">
                              <span className="text-[11px] text-neutral-600">
                                1マスの大きさ
                              </span>
                              <span className="font-mono text-[11.5px] font-medium text-neutral-950 tabular-nums">
                                {hanaoPattern.primaryMm}
                                <span className="text-[9.5px] text-neutral-400 ml-0.5">
                                  mm
                                </span>
                              </span>
                            </div>
                            <input
                              type="range"
                              min="2"
                              max="60"
                              value={hanaoPattern.primaryMm}
                              onChange={(e) =>
                                setHanaoPattern((prev) => ({
                                  ...prev,
                                  primaryMm: Number(e.target.value),
                                }))
                              }
                              className="lab-slider"
                            />
                          </div>
                        )}

                        {(hanaoPattern.patternType === 'stripe' ||
                          hanaoPattern.patternType === 'grid' ||
                          hanaoPattern.patternType === 'gingham') && (
                          <div className="space-y-4">
                            <div>
                              <div className="flex justify-between items-baseline mb-2">
                                <span className="text-[11px] text-neutral-600">
                                  線の太さ
                                </span>
                                <span className="font-mono text-[11.5px] font-medium text-neutral-950 tabular-nums">
                                  {hanaoPattern.primaryMm}
                                  <span className="text-[9.5px] text-neutral-400 ml-0.5">
                                    mm
                                  </span>
                                </span>
                              </div>
                              <input
                                type="range"
                                min="1"
                                max="40"
                                value={hanaoPattern.primaryMm}
                                onChange={(e) =>
                                  setHanaoPattern((prev) => ({
                                    ...prev,
                                    primaryMm: Number(e.target.value),
                                  }))
                                }
                                className="lab-slider"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between items-baseline mb-2">
                                <span className="text-[11px] text-neutral-600">
                                  間隔（余白）
                                </span>
                                <span className="font-mono text-[11.5px] font-medium text-neutral-950 tabular-nums">
                                  {hanaoPattern.secondaryMm}
                                  <span className="text-[9.5px] text-neutral-400 ml-0.5">
                                    mm
                                  </span>
                                </span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="60"
                                value={hanaoPattern.secondaryMm}
                                onChange={(e) =>
                                  setHanaoPattern((prev) => ({
                                    ...prev,
                                    secondaryMm: Number(e.target.value),
                                  }))
                                }
                                className="lab-slider"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="border-t border-neutral-200 pt-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-neutral-600">
                            配色（伝統色 {TRADITIONAL_COLORS.length}色）
                          </span>
                          <button
                            type="button"
                            onClick={handleSwapPatternColors}
                            className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-500 hover:text-neutral-950 transition-colors"
                          >
                            ⇄ SWAP
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPatternPaletteFor(
                                openPatternPaletteFor === 'bg' ? null : 'bg'
                              );
                              setColorQuery('');
                            }}
                            className={
                              'flex flex-col border text-left transition-colors overflow-hidden ' +
                              (openPatternPaletteFor === 'bg'
                                ? 'border-neutral-950'
                                : 'border-neutral-200 hover:border-neutral-400')
                            }
                          >
                            <div
                              className="h-9 w-full border-b border-neutral-200/80"
                              style={{ backgroundColor: hanaoPattern.bgColor }}
                            />
                            <div className="px-2.5 py-2 bg-white flex items-baseline justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="font-mono text-[8.5px] tracking-[0.14em] text-neutral-400">
                                  GROUND / 地色
                                </div>
                                <div className="text-[11.5px] font-medium text-neutral-950 truncate mt-0.5">
                                  {formatColorShort(hanaoPattern.bgColor)}
                                </div>
                              </div>
                              <span className="font-mono text-[8.5px] text-neutral-400 tabular-nums shrink-0">
                                {hanaoPattern.bgColor.toUpperCase()}
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenPatternPaletteFor(
                                openPatternPaletteFor === 'pattern'
                                  ? null
                                  : 'pattern'
                              );
                              setColorQuery('');
                            }}
                            className={
                              'flex flex-col border text-left transition-colors overflow-hidden ' +
                              (openPatternPaletteFor === 'pattern'
                                ? 'border-neutral-950'
                                : 'border-neutral-200 hover:border-neutral-400')
                            }
                          >
                            <div
                              className="h-9 w-full border-b border-neutral-200/80"
                              style={{
                                backgroundColor: hanaoPattern.patternColor,
                              }}
                            />
                            <div className="px-2.5 py-2 bg-white flex items-baseline justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="font-mono text-[8.5px] tracking-[0.14em] text-neutral-400">
                                  MOTIF / 柄色
                                </div>
                                <div className="text-[11.5px] font-medium text-neutral-950 truncate mt-0.5">
                                  {formatColorShort(hanaoPattern.patternColor)}
                                </div>
                              </div>
                              <span className="font-mono text-[8.5px] text-neutral-400 tabular-nums shrink-0">
                                {hanaoPattern.patternColor.toUpperCase()}
                              </span>
                            </div>
                          </button>
                        </div>

                        {openPatternPaletteFor && (
                          <div className="bg-neutral-50 border border-neutral-200 p-3 space-y-3 animate-fade-in">
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-medium text-neutral-700">
                                {openPatternPaletteFor === 'bg'
                                  ? '地色を選択'
                                  : '柄色を選択'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenPatternPaletteFor(null);
                                  setColorQuery('');
                                }}
                                className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 hover:text-neutral-950"
                              >
                                CLOSE ×
                              </button>
                            </div>
                            <SpecimenColorGrid
                              selectedHex={
                                openPatternPaletteFor === 'bg'
                                  ? hanaoPattern.bgColor
                                  : hanaoPattern.patternColor
                              }
                              onSelect={(hex) => {
                                setHanaoPattern((prev) =>
                                  openPatternPaletteFor === 'bg'
                                    ? { ...prev, bgColor: hex }
                                    : { ...prev, patternColor: hex }
                                );
                                setOpenPatternPaletteFor(null);
                                setColorQuery('');
                                setSubmitResult(null);
                              }}
                              query={colorQuery}
                              onQueryChange={setColorQuery}
                              maxHeightClass="max-h-[210px]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(activePart === 'ura' || activePart === 'tsubo') && (
                <div className="space-y-4 animate-fade-in">
                  <SelectedColorSummary hex={activeSubPartHex} />

                  <div className="space-y-2">
                    <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                      STANDARD / 定番色
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeSubPartPresets.map((col) => {
                        const isSelected =
                          col.hex.toLowerCase() ===
                          activeSubPartHex.toLowerCase();
                        const presetBtnClass =
                          'flex items-center gap-1.5 border px-2 py-1 text-[10.5px] transition-colors ' +
                          (isSelected
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-500');
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => {
                              if (activePart === 'ura') {
                                setUraColor(col.hex);
                              } else {
                                setTsuboColor(col.hex);
                              }
                              setSubmitResult(null);
                            }}
                            className={presetBtnClass}
                          >
                            <span
                              className="h-2.5 w-2.5 border border-black/20"
                              style={{ backgroundColor: col.hex }}
                            />
                            <span>{col.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-neutral-200 pt-3 space-y-2">
                    <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                      ALL {TRADITIONAL_COLORS.length} COLORS / 伝統色一覧
                    </div>
                    <SpecimenColorGrid
                      selectedHex={activeSubPartHex}
                      onSelect={(hex) => {
                        if (activePart === 'ura') {
                          setUraColor(hex);
                        } else {
                          setTsuboColor(hex);
                        }
                        setSubmitResult(null);
                      }}
                      query={colorQuery}
                      onQueryChange={setColorQuery}
                    />
                  </div>
                </div>
              )}
            </section>

            <section className="p-5 sm:p-6 space-y-4 bg-neutral-50/40">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    04
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    記録・お仕立て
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
                  htmlFor="zori-title"
                  className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                >
                  TITLE / 作品名・品名
                </label>
                <input
                  id="zori-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例：お出かけ用カスタム草履"
                  className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="zori-memo"
                  className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                >
                  NOTE / ご希望メモ（任意）
                </label>
                <textarea
                  id="zori-memo"
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="足幅・すげ方の硬さなどのご要望があればご記入ください"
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
                  disabled={isSubmitting || hasMissingImages.length > 0}
                  className="w-full bg-neutral-950 py-3.5 px-4 text-center text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="block text-[13px] font-medium tracking-[0.1em]">
                    {isSubmitting
                      ? 'デザインデータを送信中...'
                      : 'この組み合わせで注文へ進む →'}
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
                    disabled={isExporting || hasMissingImages.length > 0}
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
          <span>ZORI SPECIFICATION</span>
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
                  {selectedDai?.name ?? selectedDaiId}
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
              <ZoriCompositeStage
                selectedDai={selectedDai}
                hanaoMode={hanaoMode}
                hanaoColor={hanaoColor}
                hanaoFillStyle={hanaoFillStyle}
                hanaoMaskImg={hanaoMaskImg}
                tileCanvas={activeTileCanvas}
                hanaoPatternOutput={hanaoPatternOutput}
                hanaoCurves={hanaoCurves}
                warpEnabled={warpEnabled}
                hanaoRotate90={hanaoRotate90}
                uraColor={uraColor}
                tsuboColor={tsuboColor}
                shadingOpacity={shadingOpacity}
                maxWidthClass="max-w-full"
                maxRenderSize={1100}
                showMeshOverlay={false}
                isolateHanao={false}
                activeCurveId={activeCurveId}
                onSelectCurve={setActiveCurveId}
                onUpdateCurvePoint={handleUpdateCurvePoint}
                onImageError={markImageFailed}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

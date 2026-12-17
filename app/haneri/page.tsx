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

type HaneriLayerId = 'haneri01' | 'haneri02' | 'haneri03';
type HaneriPatternType =
  | 'plain'
  | 'stripe'
  | 'dot'
  | 'grid'
  | 'gingham'
  | 'checker';
type ShadingMode = 'none' | 'weak' | 'strong';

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

interface HaneriPatternState {
  patternType: HaneriPatternType;
  stripeDir: StripeDirection;
  dotLayout: DotLayout;
  bgColor: string;
  patternColor: string;
  primaryMm: number;
  secondaryMm: number;
}

interface HaneriPatternOutput {
  svgDataUrl: string;
  tileSizeMm: number;
  bgColor: string;
  patternLabel: string;
  specSummary: string;
}

interface HaneriPreset {
  id: string;
  label: string;
  swatchA: string;
  swatchB: string;
  pattern: HaneriPatternState;
}

// page.tsx のため export は付けず、調整後にこの配列を上書きして確定する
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

// 衿元キャンバス幅を約320mm相当として柄の実寸比率を計算
const HANERI_LOGICAL_WIDTH_MM = 320;
const TILE_CANVAS_SIZE = 384;
const QUICK_ROT_DEGREES: number[] = [-90, 0, 90, 180];

const SHADING_OPACITY: Record<ShadingMode, number> = {
  none: 0,
  weak: 0.55,
  strong: 0.95,
};

const PATTERN_OPTIONS: Array<{ value: HaneriPatternType; label: string }> = [
  { value: 'plain', label: '無地' },
  { value: 'stripe', label: '縞' },
  { value: 'dot', label: '水玉' },
  { value: 'grid', label: '格子' },
  { value: 'gingham', label: 'ギンガム' },
  { value: 'checker', label: '市松' },
];

const PATTERN_LABELS: Record<HaneriPatternType, string> = {
  plain: '無地',
  stripe: '縞',
  dot: '水玉',
  grid: '格子',
  gingham: 'ギンガム',
  checker: '市松',
};

const DEFAULT_PATTERN_STATE: HaneriPatternState = {
  patternType: 'checker',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#f6f5ec', // 生成
  patternColor: '#163b5c', // 藍色
  primaryMm: 10,
  secondaryMm: 10,
};

const HANERI_PRESETS: HaneriPreset[] = [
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
      primaryMm: 10,
      secondaryMm: 10,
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
      primaryMm: 10,
      secondaryMm: 10,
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

function cloneLayers(layers: HaneriLayerSpec[]): HaneriLayerSpec[] {
  return layers.map((layer) => ({
    id: layer.id,
    shortLabel: layer.shortLabel,
    label: layer.label,
    src: layer.src,
    z: layer.z,
    rot: layer.rot,
    scale: layer.scale,
    shiftX: layer.shiftX,
    shiftY: layer.shiftY,
  }));
}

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

function createSerialId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return 'IRO-HNR-' + String(num);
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

function buildHaneriPatternOutput(
  state: HaneriPatternState
): HaneriPatternOutput {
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
      ? '柄種: 無地\n色: ' + formatColorSpec(bgColor)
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
  patternOutput: HaneriPatternOutput,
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

async function renderHaneriCompositePngDataUrl(params: {
  layers: HaneriLayerSpec[];
  patternType: HaneriPatternType;
  patternOutput: HaneriPatternOutput;
  shadingOpacity: number;
}): Promise<string> {
  const { layers, patternType, patternOutput, shadingOpacity } = params;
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

  let tileCanvas: HTMLCanvasElement | null = null;
  if (patternType !== 'plain') {
    tileCanvas = await createPatternTileCanvas(patternOutput, TILE_CANVAS_SIZE);
  }

  for (let i = 0; i < ordered.length; i += 1) {
    const layer = ordered[i];
    const maskImg = loadedImgs[i];

    const layerCanvas = document.createElement('canvas');
    layerCanvas.width = width;
    layerCanvas.height = height;
    const lCtx = layerCanvas.getContext('2d');
    if (!lCtx) continue;

    lCtx.fillStyle = patternOutput.bgColor;
    lCtx.fillRect(0, 0, width, height);

    if (patternType !== 'plain' && tileCanvas) {
      const pattern = lCtx.createPattern(tileCanvas, 'repeat');
      if (pattern) {
        const tilePx = Math.max(
          4,
          width *
            (patternOutput.tileSizeMm / HANERI_LOGICAL_WIDTH_MM) *
            (layer.scale / 100)
        );
        const k = tilePx / tileCanvas.width;
        const span = Math.ceil(Math.hypot(width, height));
        const drawSpan = span / k + tileCanvas.width;

        lCtx.save();
        lCtx.translate(width / 2, height / 2);
        lCtx.rotate((layer.rot * Math.PI) / 180);
        lCtx.translate(
          (layer.shiftX / 100) * width,
          (layer.shiftY / 100) * height
        );
        lCtx.scale(k, k);
        lCtx.translate(-tileCanvas.width / 2, -tileCanvas.height / 2);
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

    ctx.drawImage(layerCanvas, 0, 0);
  }

  return canvas.toDataURL('image/png');
}

function PatternGlyph({ type }: { type: HaneriPatternType }) {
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

function HaneriPreviewStage({
  layers,
  patternType,
  patternOutput,
  shadingOpacity,
  isolateLayerId,
  maxWidthClass,
  onImageError,
}: {
  layers: HaneriLayerSpec[];
  patternType: HaneriPatternType;
  patternOutput: HaneriPatternOutput;
  shadingOpacity: number;
  isolateLayerId: HaneriLayerId | null;
  maxWidthClass: string;
  onImageError: (src: string) => void;
}) {
  const ordered = useMemo(
    () => [...layers].sort((a, b) => a.z - b.z),
    [layers]
  );

  return (
    <div
      className={
        'relative aspect-square w-full mx-auto bg-white overflow-hidden ' +
        maxWidthClass
      }
    >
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
  const activeLayer =
    layers.find((l) => l.id === activeLayerId) ?? layers[0];

  return (
    <div className="bg-white border border-neutral-300 p-4 sm:p-5 text-left space-y-4 animate-fade-in">
      <div className="pb-3 border-b border-neutral-200 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-[11.5px] font-semibold tracking-[0.06em] text-neutral-950">
            半襟パーツ角度・位置調整（3枚）
          </h4>
          <p className="text-[10px] text-neutral-500 mt-0.5 leading-relaxed">
            細い縞で確認すると3パーツの角度や流れが一番合わせやすくなります。確定後にコピーして INITIAL_HANERI_LAYERS を上書きしてください。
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
            選択パーツを強調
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
        {layers.map((layer) => {
          const active = layer.id === activeLayer.id;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => onSelectLayer(layer.id)}
              className={
                'py-1.5 px-1 text-[10.5px] transition-colors truncate ' +
                (active
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-600 hover:text-neutral-950')
              }
            >
              {layer.shortLabel}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 border border-neutral-200 bg-neutral-50/50 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-neutral-900">
            {activeLayer.label}
          </span>
          <span className="font-mono text-[9.5px] tracking-[0.08em] text-neutral-400">
            {activeLayer.src}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
          <div>
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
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
            <div className="mt-2 flex gap-1">
              {QUICK_ROT_DEGREES.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onUpdateField(activeLayer.id, 'rot', deg)}
                  className={
                    'flex-1 py-0.5 font-mono text-[9.5px] border transition-colors ' +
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
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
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
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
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
            <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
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

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <button
          type="button"
          onClick={onCopyCode}
          className="py-2 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] tracking-[0.06em] transition-colors"
        >
          {copyLayerFeedback === 'copied'
            ? 'INITIAL_HANERI_LAYERS をコピーしました'
            : copyLayerFeedback === 'error'
              ? 'コピーに失敗しました'
              : 'INITIAL_HANERI_LAYERS をコピー'}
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

export default function HaneriPage() {
  const [pattern, setPattern] = useState<HaneriPatternState>(
    DEFAULT_PATTERN_STATE
  );
  const [layers, setLayers] = useState<HaneriLayerSpec[]>(() =>
    cloneLayers(INITIAL_HANERI_LAYERS)
  );
  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);
  const [activeLayerId, setActiveLayerId] = useState<HaneriLayerId>('haneri02');
  const [isolateActive, setIsolateActive] = useState<boolean>(false);

  const [openPaletteFor, setOpenPaletteFor] = useState<'bg' | 'pattern' | null>(
    null
  );
  const [colorQuery, setColorQuery] = useState<string>('');
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);

  const [title, setTitle] = useState<string>('カスタム半襟');
  const [memo, setMemo] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );
  const [copyLayerFeedback, setCopyLayerFeedback] = useState<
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
  const layerCopyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSerialNumber(createSerialId());
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (layerCopyTimerRef.current !== null) {
        window.clearTimeout(layerCopyTimerRef.current);
      }
    };
  }, []);

  const markImageFailed = useCallback((src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);

  const patternOutput = useMemo(
    () => buildHaneriPatternOutput(pattern),
    [pattern]
  );

  const missingImages = useMemo(
    () =>
      layers
        .map((layer) => layer.src)
        .filter((src) => Boolean(failedSrcs[src])),
    [layers, failedSrcs]
  );

  const shadingOpacity = SHADING_OPACITY[shadingMode];
  const trimmedTitle = title.trim() || 'カスタム半襟';

  const fullSpecSummary = useMemo(() => {
    const lines = ['アイテム: 半襟', patternOutput.specSummary];
    if (memo.trim()) {
      lines.push('メモ: ' + memo.trim());
    }
    return lines.join('\n');
  }, [patternOutput.specSummary, memo]);

  const handleSelectPatternType = (nextType: HaneriPatternType) => {
    setPattern((prev) => ({ ...prev, patternType: nextType }));
    if (nextType === 'plain' && openPaletteFor === 'pattern') {
      setOpenPaletteFor(null);
      setColorQuery('');
    }
    setSubmitResult(null);
  };

  const handleApplyPreset = (preset: HaneriPreset) => {
    setPattern({ ...preset.pattern });
    setOpenPaletteFor(null);
    setColorQuery('');
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleSwapColors = () => {
    setPattern((prev) => ({
      ...prev,
      bgColor: prev.patternColor,
      patternColor: prev.bgColor,
    }));
    setSubmitResult(null);
  };

  const handleUpdateLayerField = useCallback(
    (
      id: HaneriLayerId,
      field: 'rot' | 'scale' | 'shiftX' | 'shiftY',
      value: number
    ) => {
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;
          if (field === 'rot') return { ...layer, rot: value };
          if (field === 'scale') return { ...layer, scale: value };
          if (field === 'shiftX') return { ...layer, shiftX: value };
          return { ...layer, shiftY: value };
        })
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
    setOpenPaletteFor(null);
  };

  const handleCopyLayerCode = async () => {
    const code = formatLayersAsCode(layers);
    try {
      await navigator.clipboard.writeText(code);
      setCopyLayerFeedback('copied');
    } catch {
      setCopyLayerFeedback('error');
    }

    if (layerCopyTimerRef.current !== null) {
      window.clearTimeout(layerCopyTimerRef.current);
    }
    layerCopyTimerRef.current = window.setTimeout(() => {
      setCopyLayerFeedback('idle');
    }, 2500);
  };

  const handleResetLayers = () => {
    setLayers(cloneLayers(INITIAL_HANERI_LAYERS));
  };

  const handleToggleAdjust = () => {
    setShowAdjustPanel((prev) => {
      const next = !prev;
      if (!next) setIsolateActive(false);
      return next;
    });
  };

  const handleFocusLayer = (id: HaneriLayerId) => {
    setActiveLayerId(id);
    setShowAdjustPanel(true);
  };

  const handleRegenerateId = () => {
    setSerialNumber(createSerialId());
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleCopySpec = async () => {
    const text = [
      'ID: ' + (serialNumber || 'IRO-HNR'),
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
      const dataUrl = await renderHaneriCompositePngDataUrl({
        layers,
        patternType: pattern.patternType,
        patternOutput,
        shadingOpacity,
      });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = (serialNumber || 'IRO-HNR') + '_haneri.png';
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

      const imageUrl = await renderHaneriCompositePngDataUrl({
        layers,
        patternType: pattern.patternType,
        patternOutput,
        shadingOpacity,
      });

      const result = await processMakeshopOrder({
        title: trimmedTitle,
        serialNumber: currentId,
        imageUrl,
        itemType: 'haneri',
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

  const bgReading = getColorReading(pattern.bgColor);
  const motifReading = getColorReading(pattern.patternColor);
  const activeIsolateId =
    showAdjustPanel && isolateActive ? activeLayerId : null;

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader subtitle="半襟 × 伝統色114色 × 幾何学6柄" />

      <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 flex flex-col lg:flex-row lg:gap-8 xl:gap-10 items-start">
        {/* 左側：純白プレビュー標本ステージ */}
        <div className="w-full lg:w-[56%] shrink-0 lg:sticky lg:top-20 z-30 flex flex-col gap-2.5">
          <div className="bg-white border border-neutral-200 overflow-hidden animate-fade-in">
            <div className="px-4 py-2.5 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 bg-white">
              <div className="inline-flex items-center gap-2.5">
                <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.08em] bg-neutral-950 text-white">
                  半襟
                </span>
                <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
                  HANERI / {patternOutput.patternLabel}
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
                <HaneriPreviewStage
                  layers={layers}
                  patternType={pattern.patternType}
                  patternOutput={patternOutput}
                  shadingOpacity={shadingOpacity}
                  isolateLayerId={activeIsolateId}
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

            {/* 3パーツの角度ステータスストリップ */}
            <div className="grid grid-cols-3 divide-x divide-neutral-200 border-t border-neutral-200 bg-neutral-50/40">
              {layers.map((layer) => {
                const active = showAdjustPanel && activeLayerId === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => handleFocusLayer(layer.id)}
                    className={
                      'px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ' +
                      (active ? 'bg-white' : 'hover:bg-white/70')
                    }
                  >
                    <div className="min-w-0 leading-tight">
                      <div className="font-mono text-[8.5px] tracking-[0.12em] text-neutral-400">
                        {layer.id.toUpperCase()}
                      </div>
                      <div className="truncate text-[11px] font-medium text-neutral-900 mt-0.5">
                        {layer.shortLabel}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-500 tabular-nums shrink-0">
                      {formatSignedDeg(layer.rot)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-neutral-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 tabular-nums">
                {pattern.patternType === 'plain'
                  ? 'SOLID / ' + pattern.bgColor.toUpperCase()
                  : 'LOGICAL ' +
                    String(HANERI_LOGICAL_WIDTH_MM) +
                    'mm / REPEAT ' +
                    String(patternOutput.tileSizeMm) +
                    'mm'}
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

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
                3 PARTS / ROTATED MASK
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
                href="/obiage"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                帯揚げ →
              </Link>
            </div>
          </div>

          {showAdjustPanel && (
            <HaneriLayerAdjustPanel
              layers={layers}
              activeLayerId={activeLayerId}
              isolateActive={isolateActive}
              copyLayerFeedback={copyLayerFeedback}
              onSelectLayer={setActiveLayerId}
              onToggleIsolate={() => setIsolateActive((prev) => !prev)}
              onApplyTestStripe={handleApplyTestStripe}
              onUpdateField={handleUpdateLayerField}
              onCopyCode={handleCopyLayerCode}
              onReset={handleResetLayers}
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
              {HANERI_PRESETS.map((preset) => (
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
                      style={{ backgroundColor: preset.swatchA }}
                    />
                    {preset.pattern.patternType !== 'plain' && (
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5"
                        style={{ backgroundColor: preset.swatchB }}
                      />
                    )}
                  </span>
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            {/* 01 / PATTERN */}
            <section className="p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    01
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    柄を選ぶ（無地＋幾何学5種）
                  </h2>
                </div>
                <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
                  PATTERN
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {PATTERN_OPTIONS.map((opt) => {
                  const active = pattern.patternType === opt.value;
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
                      onClick={() => handleSelectPatternType(opt.value)}
                      className={btnClass}
                    >
                      <PatternGlyph type={opt.value} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {pattern.patternType === 'stripe' && (
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-[10.5px] text-neutral-500 shrink-0">
                    向き
                  </span>
                  <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
                    {(
                      [
                        { value: 'vertical', label: '縦縞（衿なり）' },
                        { value: 'horizontal', label: '横縞' },
                        { value: 'diagonal', label: '斜め' },
                      ] as const
                    ).map((dir) => {
                      const dirClass =
                        'flex-1 py-1 text-[10.5px] tracking-[0.02em] transition-colors ' +
                        (pattern.stripeDir === dir.value
                          ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                          : 'text-neutral-500 hover:text-neutral-900');
                      return (
                        <button
                          key={dir.value}
                          type="button"
                          onClick={() =>
                            setPattern((prev) => ({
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

              {pattern.patternType === 'dot' && (
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-[10.5px] text-neutral-500 shrink-0">
                    配置
                  </span>
                  <div className="flex flex-1 bg-neutral-100 p-0.5 border border-neutral-200">
                    {(
                      [
                        { value: 'staggered', label: '千鳥（互い違い）' },
                        { value: 'grid', label: '正方格子' },
                      ] as const
                    ).map((layout) => {
                      const layoutClass =
                        'flex-1 py-1 text-[11px] tracking-[0.04em] transition-colors ' +
                        (pattern.dotLayout === layout.value
                          ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                          : 'text-neutral-500 hover:text-neutral-900');
                      return (
                        <button
                          key={layout.value}
                          type="button"
                          onClick={() =>
                            setPattern((prev) => ({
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
            </section>

            {/* 02 / DIMENSIONS */}
            {pattern.patternType !== 'plain' && (
              <section className="p-5 sm:p-6 space-y-5">
                <div className="flex items-baseline justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                      02
                    </span>
                    <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                      寸法を調整（実寸 mm 目安）
                    </h2>
                  </div>
                  <span className="font-mono text-[10px] tracking-[0.1em] text-neutral-500 tabular-nums">
                    REPEAT {patternOutput.tileSizeMm}mm
                  </span>
                </div>

                {pattern.patternType === 'dot' && (
                  <div className="space-y-5">
                    <div>
                      <div className="flex justify-between items-baseline mb-2.5">
                        <span className="text-[11px] text-neutral-600">
                          水玉の直径
                        </span>
                        <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                          {pattern.primaryMm * 2}
                          <span className="text-[10px] text-neutral-400 ml-0.5">
                            mm
                          </span>
                        </span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="30"
                        value={pattern.primaryMm}
                        onChange={(e) =>
                          setPattern((prev) => ({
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
                          {pattern.secondaryMm}
                          <span className="text-[10px] text-neutral-400 ml-0.5">
                            mm
                          </span>
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="60"
                        value={pattern.secondaryMm}
                        onChange={(e) =>
                          setPattern((prev) => ({
                            ...prev,
                            secondaryMm: Number(e.target.value),
                          }))
                        }
                        className="lab-slider"
                      />
                    </div>
                  </div>
                )}

                {pattern.patternType === 'checker' && (
                  <div>
                    <div className="flex justify-between items-baseline mb-2.5">
                      <span className="text-[11px] text-neutral-600">
                        1マスの大きさ
                      </span>
                      <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                        {pattern.primaryMm}
                        <span className="text-[10px] text-neutral-400 ml-0.5">
                          mm
                        </span>
                      </span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="60"
                      value={pattern.primaryMm}
                      onChange={(e) =>
                        setPattern((prev) => ({
                          ...prev,
                          primaryMm: Number(e.target.value),
                        }))
                      }
                      className="lab-slider"
                    />
                  </div>
                )}

                {(pattern.patternType === 'stripe' ||
                  pattern.patternType === 'grid' ||
                  pattern.patternType === 'gingham') && (
                  <div className="space-y-5">
                    <div>
                      <div className="flex justify-between items-baseline mb-2.5">
                        <span className="text-[11px] text-neutral-600">
                          線の太さ
                        </span>
                        <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                          {pattern.primaryMm}
                          <span className="text-[10px] text-neutral-400 ml-0.5">
                            mm
                          </span>
                        </span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="40"
                        value={pattern.primaryMm}
                        onChange={(e) =>
                          setPattern((prev) => ({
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
                          {pattern.secondaryMm}
                          <span className="text-[10px] text-neutral-400 ml-0.5">
                            mm
                          </span>
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="60"
                        value={pattern.secondaryMm}
                        onChange={(e) =>
                          setPattern((prev) => ({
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

            {/* 03 / COLOR SPECIMEN */}
            <section className="p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    {pattern.patternType === 'plain' ? '02' : '03'}
                  </span>
                  <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                    色を選ぶ（伝統色 {TRADITIONAL_COLORS.length}色）
                  </h2>
                </div>
                {pattern.patternType !== 'plain' ? (
                  <button
                    type="button"
                    onClick={handleSwapColors}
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
                  (pattern.patternType === 'plain'
                    ? 'grid-cols-1'
                    : 'grid-cols-2')
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenPaletteFor(openPaletteFor === 'bg' ? null : 'bg');
                    setColorQuery('');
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
                      (isLightColor(pattern.bgColor)
                        ? 'border-neutral-200'
                        : 'border-neutral-200/80')
                    }
                    style={{ backgroundColor: pattern.bgColor }}
                  />
                  <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                        {pattern.patternType === 'plain'
                          ? 'BASE / 無地'
                          : 'GROUND / 地色'}
                      </div>
                      <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
                        {formatColorShort(pattern.bgColor)}
                        {bgReading && (
                          <span className="ml-1 text-[10px] font-normal text-neutral-400">
                            {bgReading}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                      {pattern.bgColor.toUpperCase()}
                    </span>
                  </div>
                </button>

                {pattern.patternType !== 'plain' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPaletteFor(
                        openPaletteFor === 'pattern' ? null : 'pattern'
                      );
                      setColorQuery('');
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
                        (isLightColor(pattern.patternColor)
                          ? 'border-neutral-200'
                          : 'border-neutral-200/80')
                      }
                      style={{ backgroundColor: pattern.patternColor }}
                    />
                    <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                          MOTIF / 柄色
                        </div>
                        <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
                          {formatColorShort(pattern.patternColor)}
                          {motifReading && (
                            <span className="ml-1 text-[10px] font-normal text-neutral-400">
                              {motifReading}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                        {pattern.patternColor.toUpperCase()}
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
                        ? pattern.patternType === 'plain'
                          ? '無地の色を選択'
                          : '地色を選択'
                        : '柄色を選択'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenPaletteFor(null);
                        setColorQuery('');
                      }}
                      className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 hover:text-neutral-950"
                    >
                      CLOSE ×
                    </button>
                  </div>
                  <SpecimenColorGrid
                    selectedHex={
                      openPaletteFor === 'bg'
                        ? pattern.bgColor
                        : pattern.patternColor
                    }
                    onSelect={(hex) => {
                      setPattern((prev) =>
                        openPaletteFor === 'bg'
                          ? { ...prev, bgColor: hex }
                          : { ...prev, patternColor: hex }
                      );
                      setOpenPaletteFor(null);
                      setColorQuery('');
                      setSubmitResult(null);
                    }}
                    query={colorQuery}
                    onQueryChange={setColorQuery}
                  />
                </div>
              )}
            </section>

            {/* 04 / SPECIMEN & ORDER */}
            <section className="p-5 sm:p-6 space-y-4 bg-neutral-50/40">
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                    {pattern.patternType === 'plain' ? '03' : '04'}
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
                  htmlFor="haneri-title"
                  className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                >
                  TITLE / 作品名・品名
                </label>
                <input
                  id="haneri-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例：藍色市松の半襟"
                  className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="haneri-memo"
                  className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                >
                  NOTE / ご希望メモ（任意）
                </label>
                <textarea
                  id="haneri-memo"
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="柄の出し方などのご要望があればご記入ください"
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
                      : 'この半襟で注文へ進む →'}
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
          <span>HANERI SPECIFICATION</span>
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
                  半襟（{patternOutput.patternLabel}）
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
              <HaneriPreviewStage
                layers={layers}
                patternType={pattern.patternType}
                patternOutput={patternOutput}
                shadingOpacity={shadingOpacity}
                isolateLayerId={null}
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

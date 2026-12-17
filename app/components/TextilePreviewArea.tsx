'use client';

import React, { useMemo, useState } from 'react';
import { IroItemType } from '../lib/orders/types';
import { isLightColor } from '../lib/colors';
import {
  GeometricDesignState,
  GeometricPatternOutput,
  buildGeometricPatternOutput,
} from './GeometricDesignerPanel';

export type PreviewViewMode = 'silhouette' | 'fabric' | 'repeat';

export interface PreviewLayerSpec {
  src: string;
  blendMode?: 'normal' | 'multiply' | 'screen' | 'overlay';
  opacity?: number;
  role: 'base' | 'shadow' | 'highlight' | 'mask';
}

export interface TextilePreviewAreaProps {
  itemType: IroItemType;
  design: GeometricDesignState;
  output?: GeometricPatternOutput;
  title?: string;
  serialNumber?: string;
  /** 将来 public/ の実写マスク・陰影PNGを重ねる場合に使用 */
  overlayLayers?: PreviewLayerSpec[];
  note?: string;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
  defaultView?: PreviewViewMode;
}

interface ItemPreviewFrame {
  label: string;
  /** プレビュー全体の論理幅（mm） */
  widthMm: number;
  /** プレビュー全体の論理高さ（mm） */
  heightMm: number;
  /** 寸法ガイド表記 */
  dimensionLabel: string;
  /** 生地スワッチ表示時の論理幅（mm） */
  fabricWidthMm: number;
  /** 生地スワッチ表示時の論理高さ（mm） */
  fabricHeightMm: number;
  fabricNote: string;
}

const ITEM_FRAMES: Record<IroItemType, ItemPreviewFrame> = {
  kimono: {
    label: '着物',
    widthMm: 1320,
    heightMm: 1360,
    dimensionLabel: '反物幅 約38cm（着用全体イメージ）',
    fabricWidthMm: 380,
    fabricHeightMm: 380,
    fabricNote: '反物幅 38cm × 38cm 原寸比表示',
  },
  hanhaba: {
    label: '半幅帯',
    widthMm: 720,
    heightMm: 230,
    dimensionLabel: '帯幅 17cm（長さ 約400cm の一部表示）',
    fabricWidthMm: 400,
    fabricHeightMm: 170,
    fabricNote: '帯幅 17cm × 40cm 原寸比表示',
  },
  kyobukuro: {
    label: '京袋帯',
    widthMm: 720,
    heightMm: 370,
    dimensionLabel: '帯幅 31cm（長さ 約380cm の一部表示）',
    fabricWidthMm: 440,
    fabricHeightMm: 310,
    fabricNote: '帯幅 31cm × 44cm 原寸比表示',
  },
  haneri: {
    label: '半襟',
    widthMm: 640,
    heightMm: 440,
    dimensionLabel: '生地幅 16cm × 約110cm（衿元イメージ）',
    fabricWidthMm: 420,
    fabricHeightMm: 160,
    fabricNote: '半襟幅 16cm × 42cm 原寸比表示',
  },
  obiage: {
    label: '帯揚げ',
    widthMm: 760,
    heightMm: 360,
    dimensionLabel: '生地幅 30cm（長さ 約170cm の一部表示）',
    fabricWidthMm: 520,
    fabricHeightMm: 300,
    fabricNote: '帯揚げ幅 30cm × 52cm 原寸比表示',
  },
  zori: {
    label: '草履（鼻緒生地）',
    widthMm: 420,
    heightMm: 260,
    dimensionLabel: '鼻緒用生地イメージ',
    fabricWidthMm: 240,
    fabricHeightMm: 180,
    fabricNote: '24cm × 18cm 原寸比表示',
  },
};

const ZOOM_OPTIONS = [1, 1.5, 2, 3] as const;

/**
 * プレビューSVGをラスタライズしてPNG DataURLへ変換（注文送信時の補助ヘルパー）
 */
export async function renderGeometricTilePngDataUrl(
  output: GeometricPatternOutput,
  targetWidthMm = 380,
  canvasWidthPx = 1200,
  canvasHeightPx = 1200
): Promise<string> {
  if (typeof window === 'undefined') {
    return output.svgDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvasWidthPx;
        canvas.height = canvasHeightPx;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(output.svgDataUrl);
          return;
        }
        ctx.fillStyle = output.bgColor;
        ctx.fillRect(0, 0, canvasWidthPx, canvasHeightPx);

        const pxPerMm = canvasWidthPx / Math.max(10, targetWidthMm);
        const tilePx = Math.max(8, Math.round(output.tileSizeMm * pxPerMm));

        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = tilePx;
        tileCanvas.height = tilePx;
        const tCtx = tileCanvas.getContext('2d');
        if (!tCtx) {
          resolve(output.svgDataUrl);
          return;
        }
        tCtx.drawImage(img, 0, 0, tilePx, tilePx);

        const pattern = ctx.createPattern(tileCanvas, 'repeat');
        if (pattern) {
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, canvasWidthPx, canvasHeightPx);
        }
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(output.svgDataUrl);
      }
    };
    img.onerror = () => resolve(output.svgDataUrl);
    img.src = output.svgDataUrl;
  });
}

function SilhouetteOverlaySvg({ itemType }: { itemType: IroItemType }) {
  const matColor = '#efe8d8';
  const strokeMain = '#26211c';

  if (itemType === 'kimono') {
    const cutPath = [
      'M0,0 H1320 V1360 H0 Z',
      'M60,180 L570,100 L595,120 Q660,150 725,120 L750,100',
      'L1260,180 L1260,620 Q1260,655 1225,655',
      'L985,655 Q965,655 965,630 L965,455 L950,455',
      'L950,1275 L370,1275 L370,455 L355,455 L355,630',
      'Q355,655 335,655 L95,655 Q60,655 60,620 Z',
    ].join(' ');

    return (
      <svg
        viewBox="0 0 1320 1360"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path d={cutPath} fill={matColor} fillRule="evenodd" />
        {/* 外輪郭 */}
        <path
          d="M60,180 L570,100 L595,120 Q660,150 725,120 L750,100 L1260,180 L1260,620 Q1260,655 1225,655 L985,655 Q965,655 965,630 L965,455 L950,455 L950,1275 L370,1275 L370,455 L355,455 L355,630 Q355,655 335,655 L95,655 Q60,655 60,620 Z"
          fill="none"
          stroke={strokeMain}
          strokeWidth="3"
          strokeOpacity="0.45"
        />
        {/* 袖付け線 */}
        <line x1="370" y1="132" x2="370" y2="455" stroke={strokeMain} strokeWidth="2" strokeOpacity="0.22" />
        <line x1="950" y1="132" x2="950" y2="455" stroke={strokeMain} strokeWidth="2" strokeOpacity="0.22" />
        {/* 衿・右前合わせ（y字） */}
        <path d="M570,100 L660,420" fill="none" stroke={strokeMain} strokeWidth="3" strokeOpacity="0.45" />
        <path d="M542,106 L645,468" fill="none" stroke={strokeMain} strokeWidth="2" strokeOpacity="0.22" />
        <path d="M750,100 L575,630 L575,1275" fill="none" stroke={strokeMain} strokeWidth="3.5" strokeOpacity="0.55" />
        <path d="M778,106 L608,630 L608,1275" fill="none" stroke={strokeMain} strokeWidth="2" strokeOpacity="0.22" />
        {/* 帯位置目安 */}
        <rect
          x="370"
          y="550"
          width="580"
          height="145"
          fill="#fbf8f1"
          fillOpacity="0.18"
          stroke={strokeMain}
          strokeWidth="2"
          strokeDasharray="10 8"
          strokeOpacity="0.35"
        />
        <text
          x="660"
          y="632"
          textAnchor="middle"
          fontSize="26"
          fill={strokeMain}
          fillOpacity="0.55"
          letterSpacing="6"
        >
          帯位置目安
        </text>
      </svg>
    );
  }

  if (itemType === 'hanhaba') {
    const cutPath = 'M0,0 H720 V230 H0 Z M20,30 H700 V200 H20 Z';
    return (
      <svg
        viewBox="0 0 720 230"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path d={cutPath} fill={matColor} fillRule="evenodd" />
        <rect
          x="20"
          y="30"
          width="680"
          height="170"
          fill="none"
          stroke={strokeMain}
          strokeWidth="1.5"
          strokeOpacity="0.5"
        />
        {/* 縫い代ステッチ目安 */}
        <line x1="20" y1="38" x2="700" y2="38" stroke={strokeMain} strokeWidth="0.9" strokeDasharray="5 4" strokeOpacity="0.3" />
        <line x1="20" y1="192" x2="700" y2="192" stroke={strokeMain} strokeWidth="0.9" strokeDasharray="5 4" strokeOpacity="0.3" />
        {/* 寸法線 */}
        <line x1="11" y1="30" x2="11" y2="200" stroke="#6b6157" strokeWidth="1" />
        <line x1="7" y1="30" x2="15" y2="30" stroke="#6b6157" strokeWidth="1" />
        <line x1="7" y1="200" x2="15" y2="200" stroke="#6b6157" strokeWidth="1" />
        <text
          x="360"
          y="218"
          textAnchor="middle"
          fontSize="11"
          fill="#6b6157"
          letterSpacing="2"
        >
          帯幅 17cm（表示範囲：約68cm）
        </text>
      </svg>
    );
  }

  if (itemType === 'kyobukuro') {
    const cutPath = 'M0,0 H720 V370 H0 Z M40,26 H680 V336 H40 Z';
    return (
      <svg
        viewBox="0 0 720 370"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path d={cutPath} fill={matColor} fillRule="evenodd" />
        <rect
          x="40"
          y="26"
          width="640"
          height="310"
          fill="none"
          stroke={strokeMain}
          strokeWidth="1.5"
          strokeOpacity="0.5"
        />
        <line x1="40" y1="35" x2="680" y2="35" stroke={strokeMain} strokeWidth="0.9" strokeDasharray="5 4" strokeOpacity="0.3" />
        <line x1="40" y1="327" x2="680" y2="327" stroke={strokeMain} strokeWidth="0.9" strokeDasharray="5 4" strokeOpacity="0.3" />
        <line x1="27" y1="26" x2="27" y2="336" stroke="#6b6157" strokeWidth="1" />
        <line x1="22" y1="26" x2="32" y2="26" stroke="#6b6157" strokeWidth="1" />
        <line x1="22" y1="336" x2="32" y2="336" stroke="#6b6157" strokeWidth="1" />
        <text
          x="360"
          y="357"
          textAnchor="middle"
          fontSize="11"
          fill="#6b6157"
          letterSpacing="2"
        >
          帯幅 31cm（表示範囲：約64cm）
        </text>
      </svg>
    );
  }

  if (itemType === 'haneri') {
    const cutPath = [
      'M0,0 H640 V440 H0 Z',
      'M130,36 L320,392 L510,36 L418,36 L320,224 L222,36 Z',
    ].join(' ');
    return (
      <svg
        viewBox="0 0 640 440"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path d={cutPath} fill={matColor} fillRule="evenodd" />
        {/* 首周り・外周 */}
        <path
          d="M130,36 L320,392 L510,36 L418,36 L320,224 L222,36 Z"
          fill="none"
          stroke={strokeMain}
          strokeWidth="1.8"
          strokeOpacity="0.48"
        />
        {/* 右前（y字）の重なり線 */}
        <line x1="418" y1="36" x2="268" y2="296" stroke={strokeMain} strokeWidth="2" strokeOpacity="0.52" />
        <line x1="222" y1="36" x2="320" y2="224" stroke={strokeMain} strokeWidth="1.2" strokeOpacity="0.32" />
        <text
          x="320"
          y="422"
          textAnchor="middle"
          fontSize="12"
          fill="#6b6157"
          letterSpacing="2"
        >
          半襟・衿元着用イメージ（右前）
        </text>
      </svg>
    );
  }

  if (itemType === 'obiage') {
    const cutPath = 'M0,0 H760 V360 H0 Z M40,24 H720 V324 H40 Z';
    return (
      <svg
        viewBox="0 0 760 360"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path d={cutPath} fill={matColor} fillRule="evenodd" />
        <rect
          x="40"
          y="24"
          width="680"
          height="300"
          fill="none"
          stroke={strokeMain}
          strokeWidth="1.5"
          strokeOpacity="0.48"
        />
        {/* 帯上に出る中央の折り返し目安 */}
        <line x1="40" y1="138" x2="720" y2="138" stroke={strokeMain} strokeWidth="1" strokeDasharray="6 5" strokeOpacity="0.35" />
        <line x1="40" y1="210" x2="720" y2="210" stroke={strokeMain} strokeWidth="1" strokeDasharray="6 5" strokeOpacity="0.35" />
        <text
          x="380"
          y="180"
          textAnchor="middle"
          fontSize="12"
          fill={strokeMain}
          fillOpacity="0.55"
          letterSpacing="3"
        >
          帯上からのぞく目安（約7cm幅）
        </text>
        <text
          x="380"
          y="347"
          textAnchor="middle"
          fontSize="11"
          fill="#6b6157"
          letterSpacing="2"
        >
          生地幅 30cm（表示範囲：約68cm）
        </text>
      </svg>
    );
  }

  const fallbackPath = 'M0,0 H420 V260 H0 Z M30,30 H390 V230 H30 Z';
  return (
    <svg
      viewBox="0 0 420 260"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <path d={fallbackPath} fill={matColor} fillRule="evenodd" />
      <rect
        x="30"
        y="30"
        width="360"
        height="200"
        fill="none"
        stroke={strokeMain}
        strokeWidth="1.5"
        strokeOpacity="0.45"
      />
    </svg>
  );
}

export default function TextilePreviewArea({
  itemType,
  design,
  output: externalOutput,
  title,
  serialNumber,
  overlayLayers,
  note,
  headerSlot,
  footerSlot,
  defaultView = 'silhouette',
}: TextilePreviewAreaProps) {
  const [view, setView] = useState<PreviewViewMode>(defaultView);
  const [zoom, setZoom] = useState<(typeof ZOOM_OPTIONS)[number]>(1);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  const output = useMemo(
    () => externalOutput ?? buildGeometricPatternOutput(design),
    [externalOutput, design]
  );

  const frame = ITEM_FRAMES[itemType] || ITEM_FRAMES.hanhaba;

  const activeMaskLayer = useMemo(() => {
    if (!overlayLayers) return undefined;
    return overlayLayers.find(
      (layer) => layer.role === 'mask' && !failedSrcs[layer.src]
    );
  }, [overlayLayers, failedSrcs]);

  const activeImageLayers = useMemo(() => {
    if (!overlayLayers) return [];
    return overlayLayers.filter(
      (layer) => layer.role !== 'mask' && !failedSrcs[layer.src]
    );
  }, [overlayLayers, failedSrcs]);

  const markFailed = (src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  const bgSizeSilhouette = useMemo(() => {
    const xPct = (output.tileSizeMm / frame.widthMm) * 100 * zoom;
    const yPct = (output.tileSizeMm / frame.heightMm) * 100 * zoom;
    return `${xPct.toFixed(4)}% ${yPct.toFixed(4)}%`;
  }, [output.tileSizeMm, frame.widthMm, frame.heightMm, zoom]);

  const bgSizeFabric = useMemo(() => {
    const xPct = (output.tileSizeMm / frame.fabricWidthMm) * 100 * zoom;
    const yPct = (output.tileSizeMm / frame.fabricHeightMm) * 100 * zoom;
    return `${xPct.toFixed(4)}% ${yPct.toFixed(4)}%`;
  }, [output.tileSizeMm, frame.fabricWidthMm, frame.fabricHeightMm, zoom]);

  const handleDownloadSvg = () => {
    const blob = new Blob([output.svgString], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${serialNumber || `IRO-${itemType}`}-${output.patternId}-${output.tileSizeMm}mm.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const bgPatternStyle = (size: string): React.CSSProperties => ({
    backgroundColor: output.bgColor,
    backgroundImage: `url("${output.svgDataUrl}")`,
    backgroundRepeat: 'repeat',
    backgroundPosition: 'center center',
    backgroundSize: size,
  });

  return (
    <div className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-3 sm:p-4">
      {/* 上部バー：表示切替・拡大率 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c9beaa]/70 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'silhouette', label: `${frame.label}イメージ` },
              { id: 'fabric', label: '平面スワッチ' },
              { id: 'repeat', label: '1リピート標本' },
            ] as const
          ).map((tab) => {
            const isActive = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                aria-pressed={isActive}
                className={`border px-2.5 py-1 text-xs tracking-wider transition-colors ${
                  isActive
                    ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                    : 'border-[#c9beaa] bg-[#f6f1e6]/70 text-[#6b6157] hover:border-[#26211c] hover:text-[#26211c]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {view !== 'repeat' && (
            <div className="flex items-center border border-[#c9beaa] bg-[#f6f1e6]">
              <span className="border-r border-[#c9beaa] px-2 py-1 text-[10px] tracking-wider text-[#6b6157]">
                拡大
              </span>
              {ZOOM_OPTIONS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={`px-2 py-1 font-mono text-[11px] transition-colors ${
                    zoom === z
                      ? 'bg-[#8b1e2a] font-semibold text-[#fbf8f1]'
                      : 'text-[#6b6157] hover:text-[#26211c]'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="border border-[#c9beaa] bg-[#f6f1e6] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#26211c]"
          >
            SVG保存
          </button>
        </div>
      </div>

      {headerSlot && <div>{headerSlot}</div>}

      {/* メインプレビューキャンバス */}
      <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden border border-[#c9beaa] bg-[#efe8d8] p-3 sm:min-h-[420px] sm:p-5">
        {view === 'silhouette' && (
          <div
            className="relative mx-auto w-full"
            style={{
              maxWidth: itemType === 'kimono' ? '500px' : '640px',
              aspectRatio: `${frame.widthMm} / ${frame.heightMm}`,
            }}
          >
            <div
              className="absolute inset-0"
              style={
                activeMaskLayer
                  ? {
                      ...bgPatternStyle(bgSizeSilhouette),
                      WebkitMaskImage: `url("${activeMaskLayer.src}")`,
                      maskImage: `url("${activeMaskLayer.src}")`,
                      WebkitMaskSize: '100% 100%',
                      maskSize: '100% 100%',
                      WebkitMaskRepeat: 'no-repeat',
                      maskRepeat: 'no-repeat',
                    }
                  : bgPatternStyle(bgSizeSilhouette)
              }
            />

            {!activeMaskLayer && <SilhouetteOverlaySvg itemType={itemType} />}

            {/* 将来の実写陰影・ベースPNG重ね合わせ（読み込み失敗時は自動スキップ） */}
            {activeMaskLayer && (
              <img
                src={activeMaskLayer.src}
                alt=""
                aria-hidden="true"
                onError={() => markFailed(activeMaskLayer.src)}
                className="pointer-events-none absolute h-0 w-0 opacity-0"
              />
            )}
            {activeImageLayers.map((layer) => (
              <img
                key={layer.src}
                src={layer.src}
                alt=""
                aria-hidden="true"
                onError={() => markFailed(layer.src)}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                style={{
                  mixBlendMode: layer.blendMode || 'normal',
                  opacity: layer.opacity ?? 1,
                }}
              />
            ))}
          </div>
        )}

        {view === 'fabric' && (
          <div className="w-full space-y-2">
            <div
              className="relative mx-auto w-full max-w-[600px] border border-[#26211c]/35 shadow-sm"
              style={{
                aspectRatio: `${frame.fabricWidthMm} / ${frame.fabricHeightMm}`,
                ...bgPatternStyle(bgSizeFabric),
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#6b6157]">
              <span>{frame.fabricNote}</span>
              <span>
                {zoom === 1
                  ? '原寸比率（1×）'
                  : `柄サイズ視覚倍率：${zoom}×（実制作は設定mm）`}
              </span>
            </div>
          </div>
        )}

        {view === 'repeat' && (
          <div className="flex flex-col items-center gap-3 py-4">
            <div className="text-[11px] tracking-[0.14em] text-[#6b6157]">
              1リピート正方形タイル（シームレス）
            </div>
            <div className="relative flex items-center justify-center">
              <div
                className="h-56 w-56 border border-[#26211c]/40 shadow-sm sm:h-64 sm:w-64"
                style={{
                  backgroundColor: output.bgColor,
                  backgroundImage: `url("${output.svgDataUrl}")`,
                  backgroundRepeat: 'no-repeat',
                  backgroundSize: '100% 100%',
                }}
              />
            </div>
            <div className="font-mono text-xs text-[#26211c]">
              {output.tileSizeMm} mm × {output.tileSizeMm} mm
            </div>
          </div>
        )}
      </div>

      {/* 下部仕様カード */}
      <div className="grid gap-3 border border-[#c9beaa]/80 bg-[#f6f1e6] p-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-[#26211c] bg-[#26211c] px-2 py-0.5 text-[10px] tracking-wider text-[#f6f1e6]">
              {frame.label}
            </span>
            <span className="text-xs font-semibold text-[#26211c]">
              {title ? `${title}｜` : ''}
              {output.patternLabel}
            </span>
            {serialNumber && (
              <span className="font-mono text-[10px] text-[#6b6157]">
                ID: {serialNumber}
              </span>
            )}
          </div>
          <div className="text-[11px] leading-relaxed text-[#6b6157]">
            {frame.dimensionLabel}
            {zoom > 1 && view !== 'repeat' && (
              <span className="ml-2 font-medium text-[#8b1e2a]">
                ※プレビュー拡大表示中（{zoom}×）
              </span>
            )}
          </div>
          {note && <div className="text-[11px] text-[#6b6157]">{note}</div>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-5 w-5 border ${
                isLightColor(output.bgColor)
                  ? 'border-[#b5a892]'
                  : 'border-black/20'
              }`}
              style={{ backgroundColor: output.bgColor }}
            />
            <span className="leading-tight">
              <span className="block text-[9px] text-[#6b6157]">地色</span>
              <span className="font-medium text-[#26211c]">
                {output.bgColorName}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-5 w-5 border ${
                isLightColor(output.patternColor)
                  ? 'border-[#b5a892]'
                  : 'border-black/20'
              }`}
              style={{ backgroundColor: output.patternColor }}
            />
            <span className="leading-tight">
              <span className="block text-[9px] text-[#6b6157]">柄色</span>
              <span className="font-medium text-[#26211c]">
                {output.patternColorName}
              </span>
            </span>
          </div>
        </div>
      </div>

      {footerSlot && <div>{footerSlot}</div>}
    </div>
  );
}

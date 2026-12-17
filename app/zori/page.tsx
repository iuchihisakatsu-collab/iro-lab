// app/zori/page.tsx
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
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
import type { ZoriSizeOption } from '../lib/zoriData';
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

// プレビュー幅を約32cm相当として鼻緒上の柄サイズ比率を計算
const HANAO_LOGICAL_WIDTH_MM = 320;

const DEFAULT_HANAO_PATTERN: HanaoPatternState = {
  patternType: 'checker',
  stripeDir: 'vertical',
  dotLayout: 'staggered',
  bgColor: '#f2eada', // 生成り
  patternColor: '#223a70', // 紺色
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

async function renderZoriCompositePngDataUrl(params: {
  daiSrc: string;
  hanaoMode: HanaoMode;
  hanaoColor: string;
  hanaoPatternOutput: HanaoPatternOutput;
  uraColor: string;
  tsuboColor: string;
  shadingOpacity: number;
}): Promise<string> {
  const {
    daiSrc,
    hanaoMode,
    hanaoColor,
    hanaoPatternOutput,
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

  const drawMaskedLayer = async (
    maskImg: HTMLImageElement,
    solidColor: string,
    patternOutput?: HanaoPatternOutput
  ) => {
    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const lCtx = layer.getContext('2d');
    if (!lCtx) return;

    if (patternOutput) {
      const tileImg = await loadImage(patternOutput.svgDataUrl);
      const tilePx = Math.max(
        10,
        Math.round(width * (patternOutput.tileSizeMm / HANAO_LOGICAL_WIDTH_MM))
      );
      const tileCanvas = document.createElement('canvas');
      tileCanvas.width = tilePx;
      tileCanvas.height = tilePx;
      const tCtx = tileCanvas.getContext('2d');
      if (tCtx) {
        tCtx.drawImage(tileImg, 0, 0, tilePx, tilePx);
        const pattern = lCtx.createPattern(tileCanvas, 'repeat');
        lCtx.fillStyle = pattern || patternOutput.bgColor;
      } else {
        lCtx.fillStyle = patternOutput.bgColor;
      }
      lCtx.fillRect(0, 0, width, height);
    } else {
      lCtx.fillStyle = solidColor;
      lCtx.fillRect(0, 0, width, height);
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

    ctx.drawImage(layer, 0, 0);
  };

  // レイヤー順：台 → 鼻緒裏 → 鼻緒（表） → ツボ
  await drawMaskedLayer(uraImg, uraColor);
  await drawMaskedLayer(
    hanaoImg,
    hanaoColor,
    hanaoMode === 'pattern' ? hanaoPatternOutput : undefined
  );
  await drawMaskedLayer(tsuboImg, tsuboColor);

  return canvas.toDataURL('image/png');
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
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{
          ...fillStyle,
          ...maskStyle,
        }}
      />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        onError={() => onError(src)}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
        style={{
          mixBlendMode: 'multiply',
          opacity: shadingOpacity,
        }}
      />
    </>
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
              return (
                <button
                  key={col.name}
                  type="button"
                  title={col.name + ' ' + col.hex.toUpperCase()}
                  onClick={() => onSelect(col.hex)}
                  className={`flex flex-col bg-white border text-left transition-colors overflow-hidden ${
                    isSelected
                      ? 'border-neutral-950 ring-1 ring-neutral-950'
                      : 'border-neutral-200 hover:border-neutral-500'
                  }`}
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
  const [hanaoColor, setHanaoColor] = useState<string>('#b94047'); // 臙脂色
  const [hanaoPattern, setHanaoPattern] =
    useState<HanaoPatternState>(DEFAULT_HANAO_PATTERN);
  const [uraColor, setUraColor] = useState<string>('#f2eada'); // 生成り
  const [tsuboColor, setTsuboColor] = useState<string>('#17161a'); // 漆黒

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

  useEffect(() => {
    setSerialNumber(createSerialId());
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
        ? '鼻緒（表）: 幾何学柄\n' + hanaoPatternOutput.specSummary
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
    hanaoColor,
    uraColor,
    tsuboColor,
    calculatedPrice,
    memo,
  ]);

  const markImageFailed = (src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  const hasMissingImages = useMemo(() => {
    const activeSrcs = [
      selectedDai?.image,
      ZORI_BASE_IMAGES.hanao,
      ZORI_BASE_IMAGES.ura,
      ZORI_BASE_IMAGES.tsubo,
    ].filter((s): s is string => Boolean(s));
    return activeSrcs.filter((src) => failedSrcs[src]);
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

  const renderCompositePreview = (maxWidthClass: string) => (
    <div className={'relative aspect-square w-full mx-auto bg-white ' + maxWidthClass}>
      {selectedDai && (
        <>
          <img
            src={selectedDai.image}
            alt={selectedDai.name + ' プレビュー'}
            onError={() => markImageFailed(selectedDai.image)}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
          <MaskedZoriLayer
            src={ZORI_BASE_IMAGES.ura}
            fillStyle={{ backgroundColor: uraColor }}
            shadingOpacity={shadingOpacity}
            onError={markImageFailed}
          />
          <MaskedZoriLayer
            src={ZORI_BASE_IMAGES.hanao}
            fillStyle={hanaoFillStyle}
            shadingOpacity={shadingOpacity}
            onError={markImageFailed}
          />
          <MaskedZoriLayer
            src={ZORI_BASE_IMAGES.tsubo}
            fillStyle={{ backgroundColor: tsuboColor }}
            shadingOpacity={shadingOpacity}
            onError={markImageFailed}
          />
        </>
      )}
    </div>
  );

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
            {/* ラボ上帯：標本情報 ＋ 質感陰影切替 */}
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
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShadingMode(opt.id)}
                      className={`px-2.5 py-0.5 text-[10.5px] tracking-[0.04em] transition-colors ${
                        shadingMode === opt.id
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* サブバー：標本ID ＋ 拡大 */}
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

            {/* 描画ステージ（完全な純白・影なし・極細L字レジストレーション印） */}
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
                {renderCompositePreview('max-w-[460px]')}
              </div>

              {hasMissingImages.length > 0 && (
                <div className="mt-4 w-full max-w-[460px] border border-red-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-red-700">
                  次の画像ファイルが読み込めませんでした：
                  {hasMissingImages.join(', ')}。`public/` 直下に小文字 `.png` で配置されているかご確認ください。
                </div>
              )}
            </div>

            {/* 構成パーツ標本ストリップ（クリックで対象タブへ移動） */}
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
                className={`px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors ${
                  activePart === 'hanao' ? 'bg-white' : 'hover:bg-white/70'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-8 w-8 shrink-0 border ${
                    hanaoMode === 'solid' && isLightColor(hanaoColor)
                      ? 'border-neutral-300'
                      : 'border-black/15'
                  }`}
                  style={
                    hanaoMode === 'pattern'
                      ? {
                          backgroundColor: hanaoPatternOutput.bgColor,
                          backgroundImage:
                            'url("' + hanaoPatternOutput.svgDataUrl + '")',
                          backgroundRepeat: 'repeat',
                          backgroundSize: '16px 16px',
                        }
                      : { backgroundColor: hanaoColor }
                  }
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
                className={`px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors ${
                  activePart === 'ura' ? 'bg-white' : 'hover:bg-white/70'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-8 w-8 shrink-0 border ${
                    isLightColor(uraColor)
                      ? 'border-neutral-300'
                      : 'border-black/15'
                  }`}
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
                className={`px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors ${
                  activePart === 'tsubo' ? 'bg-white' : 'hover:bg-white/70'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-8 w-8 shrink-0 border ${
                    isLightColor(tsuboColor)
                      ? 'border-neutral-300'
                      : 'border-black/15'
                  }`}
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

            {/* 下部ラボバー：価格案内 ＋ PNG保存 */}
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

          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 tabular-nums">
              {ZORI_DAI_OPTIONS.length} BASES / {TRADITIONAL_COLORS.length} COLORS
            </span>
            <div className="flex items-center gap-3 text-[10.5px] text-neutral-500">
              <Link
                href="/kimono?item=kimono"
                className="hover:text-neutral-950 underline underline-offset-2 transition-colors"
              >
                着物・帯 →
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
        </div>

        {/* 右側：フラット操作パネル */}
        <div className="w-full lg:w-[44%] flex flex-col gap-3 mt-5 lg:mt-0">
          {/* 配色プリセット（軽量フラットストリップ） */}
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

          {/* 4セクション統合カード */}
          <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 text-left">
            {/* 01 / DAI */}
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
                      className={`flex flex-col items-center bg-white border p-1 transition-colors ${
                        isSelected
                          ? 'border-neutral-950 ring-1 ring-neutral-950'
                          : 'border-neutral-200 hover:border-neutral-500'
                      }`}
                    >
                      <img
                        src={dai.image}
                        alt={dai.name}
                        onError={() => markImageFailed(dai.image)}
                        className="aspect-square w-full bg-white object-contain"
                      />
                      <span
                        className={`mt-1 font-mono text-[9.5px] leading-none tabular-nums ${
                          isSelected
                            ? 'font-semibold text-neutral-950'
                            : 'text-neutral-400'
                        }`}
                      >
                        {dai.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 02 / SIZE */}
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
                  return (
                    <button
                      key={size.id}
                      type="button"
                      onClick={() => {
                        setSelectedSizeId(size.id);
                        setSubmitResult(null);
                      }}
                      aria-pressed={isSelected}
                      className={`border px-2 py-2.5 text-center transition-colors ${
                        isSelected
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : 'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-500'
                      }`}
                    >
                      <div className="font-mono text-[13px] font-medium tracking-[0.06em]">
                        {size.label}
                      </div>
                      <div
                        className={`mt-1 text-[9.5px] ${
                          isSelected ? 'text-neutral-300' : 'text-neutral-400'
                        }`}
                      >
                        {size.footRangeCm}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 03 / PARTS */}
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

              {/* パーツ下線タブ */}
              <div className="flex border-b border-neutral-200 gap-5">
                {(
                  [
                    { id: 'hanao', label: '鼻緒（表）' },
                    { id: 'ura', label: '鼻緒裏' },
                    { id: 'tsubo', label: 'ツボ' },
                  ] as const
                ).map((tab) => {
                  const active = activePart === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => switchPartTab(tab.id)}
                      className={`relative pb-2 text-[11.5px] tracking-[0.06em] transition-colors ${
                        active
                          ? 'font-medium text-neutral-950'
                          : 'text-neutral-500 hover:text-neutral-900'
                      }`}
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
                      className={`flex-1 py-1.5 text-[11px] tracking-[0.06em] transition-colors ${
                        hanaoMode === 'solid'
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      無地（{TRADITIONAL_COLORS.length}色）
                    </button>
                    <button
                      type="button"
                      onClick={() => setHanaoMode('pattern')}
                      className={`flex-1 py-1.5 text-[11px] tracking-[0.06em] transition-colors ${
                        hanaoMode === 'pattern'
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      幾何学柄（5種）
                    </button>
                  </div>

                  {hanaoMode === 'solid' ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border border-neutral-200 bg-neutral-50/50 px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-5 w-5 shrink-0 border border-black/15"
                            style={{ backgroundColor: hanaoColor }}
                          />
                          <div className="min-w-0">
                            <span className="text-[12px] font-medium text-neutral-950">
                              {formatColorShort(hanaoColor)}
                            </span>
                            {getColorReading(hanaoColor) && (
                              <span className="ml-1.5 text-[10px] text-neutral-400">
                                {getColorReading(hanaoColor)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums shrink-0">
                          {hanaoColor.toUpperCase()}
                        </span>
                      </div>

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
                      <div className="grid grid-cols-3 gap-1.5">
                        {PATTERN_OPTIONS.map((opt) => {
                          const active = hanaoPattern.patternType === opt.value;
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
                              className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] tracking-[0.04em] border transition-colors ${
                                active
                                  ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                                  : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400 hover:text-neutral-950'
                              }`}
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
                            ).map((dir) => (
                              <button
                                key={dir.value}
                                type="button"
                                onClick={() =>
                                  setHanaoPattern((prev) => ({
                                    ...prev,
                                    stripeDir: dir.value,
                                  }))
                                }
                                className={`flex-1 py-1 text-[11px] transition-colors ${
                                  hanaoPattern.stripeDir === dir.value
                                    ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                    : 'text-neutral-500 hover:text-neutral-900'
                                }`}
                              >
                                {dir.label}
                              </button>
                            ))}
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
                            ).map((layout) => (
                              <button
                                key={layout.value}
                                type="button"
                                onClick={() =>
                                  setHanaoPattern((prev) => ({
                                    ...prev,
                                    dotLayout: layout.value,
                                  }))
                                }
                                className={`flex-1 py-1 text-[11px] transition-colors ${
                                  hanaoPattern.dotLayout === layout.value
                                    ? 'bg-white text-neutral-950 font-medium border border-neutral-200'
                                    : 'text-neutral-500 hover:text-neutral-900'
                                }`}
                              >
                                {layout.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 寸法調整 */}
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

                      {/* 地色・柄色標本カード */}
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
                            className={`flex flex-col border text-left transition-colors overflow-hidden ${
                              openPatternPaletteFor === 'bg'
                                ? 'border-neutral-950'
                                : 'border-neutral-200 hover:border-neutral-400'
                            }`}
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
                            className={`flex flex-col border text-left transition-colors overflow-hidden ${
                              openPatternPaletteFor === 'pattern'
                                ? 'border-neutral-950'
                                : 'border-neutral-200 hover:border-neutral-400'
                            }`}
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
                  {(() => {
                    const activeHex =
                      activePart === 'ura' ? uraColor : tsuboColor;
                    return (
                      <div className="flex items-center justify-between border border-neutral-200 bg-neutral-50/50 px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-5 w-5 shrink-0 border border-black/15"
                            style={{ backgroundColor: activeHex }}
                          />
                          <div className="min-w-0">
                            <span className="text-[12px] font-medium text-neutral-950">
                              {formatColorShort(activeHex)}
                            </span>
                            {getColorReading(activeHex) && (
                              <span className="ml-1.5 text-[10px] text-neutral-400">
                                {getColorReading(activeHex)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-[9.5px] text-neutral-400 tabular-nums shrink-0">
                          {activeHex.toUpperCase()}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                      STANDARD / 定番色
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(activePart === 'ura' ? uraPresets : tsuboPresets).map(
                        (col) => {
                          const activeHex =
                            activePart === 'ura' ? uraColor : tsuboColor;
                          const isSelected =
                            col.hex.toLowerCase() === activeHex.toLowerCase();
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
                              className={`flex items-center gap-1.5 border px-2 py-1 text-[10.5px] transition-colors ${
                                isSelected
                                  ? 'border-neutral-950 bg-neutral-950 text-white'
                                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-500'
                              }`}
                            >
                              <span
                                className="h-2.5 w-2.5 border border-black/20"
                                style={{ backgroundColor: col.hex }}
                              />
                              <span>{col.name}</span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  <div className="border-t border-neutral-200 pt-3 space-y-2">
                    <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                      ALL {TRADITIONAL_COLORS.length} COLORS / 伝統色一覧
                    </div>
                    <SpecimenColorGrid
                      selectedHex={activePart === 'ura' ? uraColor : tsuboColor}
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

            {/* 04 / SPECIMEN & ORDER */}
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

      {/* 全画面拡大モーダル（純白ステージ） */}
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
              {renderCompositePreview('max-w-full')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

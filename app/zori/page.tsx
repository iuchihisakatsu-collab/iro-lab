'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import LabHeader from '../components/LabHeader';
import ColorPalettePicker from '../components/ColorPalettePicker';
import GeometricDesignerPanel, {
  GeometricDesignState,
  GeometricPatternOutput,
  buildGeometricPatternOutput,
} from '../components/GeometricDesignerPanel';
import {
  ZORI_BASE_IMAGES,
  ZORI_BASE_PRICE_YEN,
  ZORI_DAI_OPTIONS,
  ZORI_SIZE_OPTIONS,
  ZORI_TSUBO_PRESET_IDS,
  ZORI_URA_PRESET_IDS,
  ZoriSizeOption,
  getZoriDaiById,
  getZoriSizeById,
  resolveColorPresets,
} from '../lib/zoriData';
import {
  getColorByHex,
  isLightColor,
} from '../lib/colors';
import { processMakeshopOrder } from '../lib/orders/makeshop';

type ZoriPartTab = 'hanao' | 'ura' | 'tsubo';
type HanaoMode = 'solid' | 'pattern';
type ShadingMode = 'none' | 'weak' | 'strong';

interface ZoriColorPreset {
  id: string;
  label: string;
  hanaoMode: HanaoMode;
  hanaoColor: string;
  hanaoPattern?: GeometricDesignState;
  uraColor: string;
  tsuboColor: string;
}

const SHADING_OPACITY: Record<ShadingMode, number> = {
  none: 0,
  weak: 0.32,
  strong: 0.68,
};

// プレビュー幅を約32cm相当として鼻緒上の柄サイズ比率を計算
const HANAO_LOGICAL_WIDTH_MM = 320;

const DEFAULT_HANAO_PATTERN: GeometricDesignState = {
  patternId: 'ichimatsu',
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
    hanaoColor: '#b94047', // 臙脂色
    uraColor: '#f2eada', // 生成り
    tsuboColor: '#17161a', // 漆黒
  },
  {
    id: 'modern-kon',
    label: '紺 × 白練 × 紅色',
    hanaoMode: 'solid',
    hanaoColor: '#223a70', // 紺色
    uraColor: '#f3f3f2', // 白練
    tsuboColor: '#d7003a', // 紅色
  },
  {
    id: 'chic-sumi',
    label: '漆黒 × 海老茶 × 金',
    hanaoMode: 'solid',
    hanaoColor: '#17161a', // 漆黒
    uraColor: '#773c30', // 海老茶
    tsuboColor: '#e6b422', // 金色
  },
  {
    id: 'pattern-ichimatsu',
    label: '市松（生成り×紺）× 紅',
    hanaoMode: 'pattern',
    hanaoColor: '#223a70',
    hanaoPattern: {
      patternId: 'ichimatsu',
      bgColor: '#f2eada',
      patternColor: '#223a70',
      primaryMm: 10,
      secondaryMm: 10,
    },
    uraColor: '#17161a', // 漆黒
    tsuboColor: '#a22041', // 真紅
  },
  {
    id: 'pattern-dot',
    label: '水玉（青磁×白練）× 鴇',
    hanaoMode: 'pattern',
    hanaoColor: '#7ebea5',
    hanaoPattern: {
      patternId: 'polkadot',
      bgColor: '#7ebea5',
      patternColor: '#f3f3f2',
      primaryMm: 8,
      secondaryMm: 10,
    },
    uraColor: '#f2eada', // 生成り
    tsuboColor: '#f4b3c2', // 鴇色
  },
];

function createSerialId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `IRO-ZRI-${num}`;
}

function formatColorSpec(hex: string): string {
  const meta = getColorByHex(hex);
  if (meta) {
    return `${meta.name} (#${meta.code}) ${hex.toUpperCase()}`;
  }
  return hex.toUpperCase();
}

function formatColorShort(hex: string): string {
  return getColorByHex(hex)?.name ?? hex.toUpperCase();
}

function formatYen(amount: number): string {
  return `¥${amount.toLocaleString('ja-JP')}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`画像の読み込みに失敗しました: ${src}`));
    img.src = src;
  });
}

async function renderZoriCompositePngDataUrl(params: {
  daiSrc: string;
  hanaoMode: HanaoMode;
  hanaoColor: string;
  hanaoPatternOutput: GeometricPatternOutput;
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

  // 台画像をベースに描画
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(daiImg, 0, 0, width, height);

  const drawMaskedLayer = async (
    maskImg: HTMLImageElement,
    solidColor: string,
    patternOutput?: GeometricPatternOutput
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
  fillStyle: React.CSSProperties;
  shadingOpacity: number;
  onError: (src: string) => void;
}) {
  const maskStyle: React.CSSProperties = {
    WebkitMaskImage: `url("${src}")`,
    maskImage: `url("${src}")`,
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
      {/* 読み込みエラー検知兼・質感陰影オーバーレイ */}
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

export default function ZoriPage() {
  const defaultDaiId = ZORI_DAI_OPTIONS[0]?.id ?? 'dai_01';
  const defaultSizeId: ZoriSizeOption['id'] = 'M';

  const [selectedDaiId, setSelectedDaiId] = useState<string>(defaultDaiId);
  const [selectedSizeId, setSelectedSizeId] = useState<ZoriSizeOption['id']>(defaultSizeId);
  const [activePart, setActivePart] = useState<ZoriPartTab>('hanao');

  const [hanaoMode, setHanaoMode] = useState<HanaoMode>('solid');
  const [hanaoColor, setHanaoColor] = useState<string>('#b94047'); // 臙脂色
  const [hanaoPattern, setHanaoPattern] = useState<GeometricDesignState>(DEFAULT_HANAO_PATTERN);
  const [uraColor, setUraColor] = useState<string>('#f2eada'); // 生成り
  const [tsuboColor, setTsuboColor] = useState<string>('#17161a'); // 漆黒

  const [shadingMode, setShadingMode] = useState<ShadingMode>('weak');
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  const [title, setTitle] = useState('カスタム草履');
  const [memo, setMemo] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [isExporting, setIsExporting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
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
    () => getZoriSizeById(selectedSizeId) ?? ZORI_SIZE_OPTIONS[1] ?? ZORI_SIZE_OPTIONS[0],
    [selectedSizeId]
  );

  const uraPresets = useMemo(() => resolveColorPresets(ZORI_URA_PRESET_IDS), []);
  const tsuboPresets = useMemo(() => resolveColorPresets(ZORI_TSUBO_PRESET_IDS), []);

  const hanaoPatternOutput = useMemo(
    () => buildGeometricPatternOutput(hanaoPattern),
    [hanaoPattern]
  );

  const hanaoFillStyle: React.CSSProperties = useMemo(() => {
    if (hanaoMode === 'pattern') {
      const tilePct = (hanaoPatternOutput.tileSizeMm / HANAO_LOGICAL_WIDTH_MM) * 100;
      return {
        backgroundColor: hanaoPatternOutput.bgColor,
        backgroundImage: `url("${hanaoPatternOutput.svgDataUrl}")`,
        backgroundRepeat: 'repeat',
        backgroundPosition: 'center center',
        backgroundSize: `${tilePct.toFixed(3)}% ${tilePct.toFixed(3)}%`,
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
      `台: ${selectedDai ? `${selectedDai.name} (${selectedDai.id}.png)` : selectedDaiId}`,
      selectedSize
        ? `サイズ: ${selectedSize.label}（${selectedSize.footRangeCm} / 台長 ${selectedSize.daiLengthCm}）`
        : `サイズ: ${selectedSizeId}`,
      hanaoMode === 'pattern'
        ? `鼻緒（表）: 幾何学柄\n${hanaoPatternOutput.specSummary}`
        : `鼻緒（表）: 無地 ${formatColorSpec(hanaoColor)}`,
      `鼻緒裏: ${formatColorSpec(uraColor)}`,
      `ツボ: ${formatColorSpec(tsuboColor)}`,
    ];
    if (calculatedPrice !== null) {
      lines.push(`参考税込価格: ${formatYen(calculatedPrice)}`);
    }
    if (memo.trim()) {
      lines.push(`メモ: ${memo.trim()}`);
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

  const handleApplyPreset = (preset: ZoriColorPreset) => {
    setHanaoMode(preset.hanaoMode);
    setHanaoColor(preset.hanaoColor);
    if (preset.hanaoPattern) {
      setHanaoPattern(preset.hanaoPattern);
    }
    setUraColor(preset.uraColor);
    setTsuboColor(preset.tsuboColor);
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleCopySpec = async () => {
    const text = [
      `ID: ${serialNumber || 'IRO-ZRI'}`,
      `品名: ${trimmedTitle}`,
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
      link.download = `${serialNumber || 'IRO-ZRI'}-${selectedDai.id}.png`;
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

  return (
    <div className="min-h-screen bg-[#f6f1e6] text-[#26211c]">
      <LabHeader
        subtitle="カスタム草履シミュレーター"
        rightSlot={
          <Link
            href="/kimono"
            className="border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#8b1e2a] hover:text-[#8b1e2a]"
          >
            着物・帯を合わせる →
          </Link>
        }
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* ページ見出し */}
        <section className="flex flex-col gap-3 border-b border-[#c9beaa] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] tracking-[0.18em] text-[#6b6157]">
              <span className="border border-[#8b1e2a] px-2 py-0.5 font-semibold text-[#8b1e2a]">
                ZORI
              </span>
              <span>台{ZORI_DAI_OPTIONS.length}種 × 伝統色114色 × 幾何学6柄</span>
            </div>
            <h1 className="text-xl font-semibold tracking-[0.12em] sm:text-2xl">
              草履の設計
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-[#6b6157] sm:text-sm">
              15種類の草履台に、鼻緒（無地または6種の幾何学柄）・鼻緒裏・ツボの色を自由に組み合わせてシミュレーションできます。
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="border border-[#c9beaa] bg-[#fbf8f1] px-3 py-1.5 text-right">
              <div className="text-[9px] tracking-[0.16em] text-[#6b6157]">
                デザインID
              </div>
              <div className="font-mono text-xs font-semibold text-[#26211c]">
                {serialNumber || '採番中...'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRegenerateId}
              className="border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-2 text-[11px] tracking-wider text-[#6b6157] transition-colors hover:border-[#26211c] hover:text-[#26211c]"
              title="新しいデザインIDを採番"
            >
              ID再発行
            </button>
          </div>
        </section>

        {/* おすすめ配色プリセット */}
        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.14em] text-[#6b6157]">
            鼻緒・鼻緒裏・ツボのおすすめ配色
          </div>
          <div className="flex flex-wrap gap-2">
            {ZORI_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="flex items-center gap-2 border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1.5 text-xs text-[#26211c] transition-colors hover:border-[#26211c] hover:bg-[#ede5d4]"
              >
                <span className="flex shrink-0 border border-black/15">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    style={{ backgroundColor: preset.hanaoColor }}
                  />
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    style={{ backgroundColor: preset.uraColor }}
                  />
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    style={{ backgroundColor: preset.tsuboColor }}
                  />
                </span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* メイン2カラム */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          {/* 左：合成プレビュー & 構成サマリー */}
          <div className="space-y-4 lg:sticky lg:top-[116px]">
            <div className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-3 sm:p-4">
              {/* 上部バー */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c9beaa]/70 pb-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="border border-[#26211c] bg-[#26211c] px-2 py-0.5 text-[10px] tracking-wider text-[#f6f1e6]">
                    {selectedDai?.name ?? selectedDaiId}
                  </span>
                  <span className="text-[11px] text-[#6b6157]">
                    サイズ：{selectedSize?.label}（{selectedSize?.daiLengthCm}）
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center border border-[#c9beaa] bg-[#f6f1e6]">
                    <span className="border-r border-[#c9beaa] px-2 py-1 text-[10px] tracking-wider text-[#6b6157]">
                      質感陰影
                    </span>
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
                        className={`px-2 py-1 text-[11px] transition-colors ${
                          shadingMode === opt.id
                            ? 'bg-[#8b1e2a] font-semibold text-[#fbf8f1]'
                            : 'text-[#6b6157] hover:text-[#26211c]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={isExporting || hasMissingImages.length > 0}
                    className="border border-[#c9beaa] bg-[#f6f1e6] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#26211c] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isExporting ? '保存中...' : 'PNG保存'}
                  </button>
                </div>
              </div>

              {/* 合成プレビューキャンバス */}
              <div className="relative flex min-h-[320px] items-center justify-center overflow-hidden border border-[#c9beaa] bg-[#efe8d8] p-4 sm:min-h-[440px]">
                {selectedDai && (
                  <div className="relative aspect-square w-full max-w-[500px]">
                    {/* 台画像 */}
                    <img
                      src={selectedDai.image}
                      alt={`${selectedDai.name} プレビュー`}
                      onError={() => markImageFailed(selectedDai.image)}
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    />

                    {/* 鼻緒裏 */}
                    <MaskedZoriLayer
                      src={ZORI_BASE_IMAGES.ura}
                      fillStyle={{ backgroundColor: uraColor }}
                      shadingOpacity={shadingOpacity}
                      onError={markImageFailed}
                    />

                    {/* 鼻緒（表） */}
                    <MaskedZoriLayer
                      src={ZORI_BASE_IMAGES.hanao}
                      fillStyle={hanaoFillStyle}
                      shadingOpacity={shadingOpacity}
                      onError={markImageFailed}
                    />

                    {/* ツボ */}
                    <MaskedZoriLayer
                      src={ZORI_BASE_IMAGES.tsubo}
                      fillStyle={{ backgroundColor: tsuboColor }}
                      shadingOpacity={shadingOpacity}
                      onError={markImageFailed}
                    />
                  </div>
                )}

                {hasMissingImages.length > 0 && (
                  <div className="absolute inset-x-3 bottom-3 border border-[#a22041] bg-[#fdeff2]/95 p-2.5 text-[11px] leading-relaxed text-[#773c30]">
                    次の画像ファイルが読み込めませんでした：`{hasMissingImages.join(', ')}`。`public/zori/` にアップロードされているかご確認ください。
                  </div>
                )}
              </div>

              {/* 現在のパーツ構成カード */}
              <div className="grid grid-cols-2 gap-2 border border-[#c9beaa]/80 bg-[#f6f1e6] p-3 sm:grid-cols-4">
                <div className="flex items-center gap-2">
                  {selectedDai && (
                    <img
                      src={selectedDai.image}
                      alt=""
                      aria-hidden="true"
                      className="h-8 w-8 shrink-0 border border-[#c9beaa] bg-[#fbf8f1] object-contain"
                    />
                  )}
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9px] text-[#6b6157]">台</div>
                    <div className="truncate text-xs font-semibold">
                      {selectedDai?.name ?? selectedDaiId}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActivePart('hanao')}
                  className="flex items-center gap-2 text-left hover:opacity-80"
                >
                  <span
                    aria-hidden="true"
                    className={`h-8 w-8 shrink-0 border ${
                      hanaoMode === 'solid' && isLightColor(hanaoColor)
                        ? 'border-[#b5a892]'
                        : 'border-black/20'
                    }`}
                    style={
                      hanaoMode === 'pattern'
                        ? {
                            backgroundColor: hanaoPatternOutput.bgColor,
                            backgroundImage: `url("${hanaoPatternOutput.svgDataUrl}")`,
                            backgroundRepeat: 'repeat',
                            backgroundSize: '16px 16px',
                          }
                        : { backgroundColor: hanaoColor }
                    }
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9px] text-[#6b6157]">鼻緒（表）</div>
                    <div className="truncate text-xs font-semibold">
                      {hanaoMode === 'pattern'
                        ? `柄：${hanaoPatternOutput.patternLabel}`
                        : formatColorShort(hanaoColor)}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePart('ura')}
                  className="flex items-center gap-2 text-left hover:opacity-80"
                >
                  <span
                    aria-hidden="true"
                    className={`h-8 w-8 shrink-0 border ${
                      isLightColor(uraColor) ? 'border-[#b5a892]' : 'border-black/20'
                    }`}
                    style={{ backgroundColor: uraColor }}
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9px] text-[#6b6157]">鼻緒裏</div>
                    <div className="truncate text-xs font-semibold">
                      {formatColorShort(uraColor)}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePart('tsubo')}
                  className="flex items-center gap-2 text-left hover:opacity-80"
                >
                  <span
                    aria-hidden="true"
                    className={`h-8 w-8 shrink-0 border ${
                      isLightColor(tsuboColor) ? 'border-[#b5a892]' : 'border-black/20'
                    }`}
                    style={{ backgroundColor: tsuboColor }}
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9px] text-[#6b6157]">ツボ</div>
                    <div className="truncate text-xs font-semibold">
                      {formatColorShort(tsuboColor)}
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b6157]">
                <span>
                  {calculatedPrice !== null
                    ? `参考税込価格：${formatYen(calculatedPrice)}`
                    : '価格・在庫状況は注文画面でご確認ください'}
                </span>
                <div className="flex gap-3">
                  <Link
                    href="/kimono?item=kimono"
                    className="underline underline-offset-2 hover:text-[#8b1e2a]"
                  >
                    着物 →
                  </Link>
                  <Link
                    href="/haneri"
                    className="underline underline-offset-2 hover:text-[#8b1e2a]"
                  >
                    半襟 →
                  </Link>
                  <Link
                    href="/obiage"
                    className="underline underline-offset-2 hover:text-[#8b1e2a]"
                  >
                    帯揚げ →
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* 右：台・サイズ・パーツ色/柄・送信フォーム */}
          <div className="space-y-4">
            {/* 1. 台選択（15種） */}
            <section className="space-y-2.5 border border-[#c9beaa] bg-[#fbf8f1] p-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
                  1. 台を選ぶ（{ZORI_DAI_OPTIONS.length}種）
                </h2>
                <span className="text-[10px] text-[#6b6157]">
                  選択中：{selectedDai?.name ?? selectedDaiId}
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
                      className={`flex flex-col items-center border p-1 transition-colors ${
                        isSelected
                          ? 'border-[#8b1e2a] bg-[#f6f1e6] ring-1 ring-[#8b1e2a]'
                          : 'border-[#c9beaa] bg-[#fbf8f1] hover:border-[#26211c]'
                      }`}
                    >
                      <img
                        src={dai.image}
                        alt={dai.name}
                        onError={() => markImageFailed(dai.image)}
                        className="aspect-square w-full bg-[#efe8d8] object-contain"
                      />
                      <span
                        className={`mt-1 font-mono text-[10px] leading-none ${
                          isSelected ? 'font-semibold text-[#8b1e2a]' : 'text-[#6b6157]'
                        }`}
                      >
                        {dai.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. サイズ選択 */}
            <section className="space-y-2 border border-[#c9beaa] bg-[#fbf8f1] p-3">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
                2. サイズを選ぶ
              </h2>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                      className={`border px-2 py-2 text-center transition-colors ${
                        isSelected
                          ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                          : 'border-[#c9beaa] bg-[#f6f1e6]/60 text-[#26211c] hover:border-[#26211c]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{size.label}</div>
                      <div
                        className={`mt-0.5 text-[10px] ${
                          isSelected ? 'text-[#f6f1e6]/80' : 'text-[#6b6157]'
                        }`}
                      >
                        {size.daiLengthCm}
                      </div>
                      {size.priceDiffYen > 0 && (
                        <div className="mt-0.5 text-[9px] text-[#e6b422]">
                          +{formatYen(size.priceDiffYen)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
              {selectedSize && (
                <p className="text-[11px] text-[#6b6157]">
                  対応目安：{selectedSize.footRangeCm}（台の実寸 {selectedSize.daiLengthCm}）
                </p>
              )}
            </section>

            {/* 3. パーツ別の配色・柄設定 */}
            <section className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-3">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
                3. 鼻緒・鼻緒裏・ツボの色と柄
              </h2>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      id: 'hanao',
                      label: '鼻緒（表）',
                      sub:
                        hanaoMode === 'pattern'
                          ? hanaoPatternOutput.patternLabel
                          : formatColorShort(hanaoColor),
                      swatchStyle:
                        hanaoMode === 'pattern'
                          ? {
                              backgroundColor: hanaoPatternOutput.bgColor,
                              backgroundImage: `url("${hanaoPatternOutput.svgDataUrl}")`,
                              backgroundRepeat: 'repeat',
                              backgroundSize: '12px 12px',
                            }
                          : { backgroundColor: hanaoColor },
                    },
                    {
                      id: 'ura',
                      label: '鼻緒裏',
                      sub: formatColorShort(uraColor),
                      swatchStyle: { backgroundColor: uraColor },
                    },
                    {
                      id: 'tsubo',
                      label: 'ツボ',
                      sub: formatColorShort(tsuboColor),
                      swatchStyle: { backgroundColor: tsuboColor },
                    },
                  ] as const
                ).map((tab) => {
                  const isActive = activePart === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActivePart(tab.id)}
                      aria-pressed={isActive}
                      className={`flex items-center gap-1.5 border p-2 text-left transition-colors ${
                        isActive
                          ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                          : 'border-[#c9beaa] bg-[#f6f1e6]/70 text-[#26211c] hover:border-[#26211c]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 border border-black/20"
                        style={tab.swatchStyle}
                      />
                      <span className="min-w-0 leading-tight">
                        <span className="block text-[10px] font-semibold">
                          {tab.label}
                        </span>
                        <span
                          className={`block truncate text-[9px] ${
                            isActive ? 'text-[#f6f1e6]/80' : 'text-[#6b6157]'
                          }`}
                        >
                          {tab.sub}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {activePart === 'hanao' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHanaoMode('solid');
                        setSubmitResult(null);
                      }}
                      className={`border py-1.5 text-xs tracking-wider transition-colors ${
                        hanaoMode === 'solid'
                          ? 'border-[#8b1e2a] bg-[#8b1e2a] font-semibold text-[#fbf8f1]'
                          : 'border-[#c9beaa] bg-[#f6f1e6] text-[#26211c] hover:border-[#26211c]'
                      }`}
                    >
                      無地（伝統色114色）
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHanaoMode('pattern');
                        setSubmitResult(null);
                      }}
                      className={`border py-1.5 text-xs tracking-wider transition-colors ${
                        hanaoMode === 'pattern'
                          ? 'border-[#8b1e2a] bg-[#8b1e2a] font-semibold text-[#fbf8f1]'
                          : 'border-[#c9beaa] bg-[#f6f1e6] text-[#26211c] hover:border-[#26211c]'
                      }`}
                    >
                      幾何学柄（6種）
                    </button>
                  </div>

                  {hanaoMode === 'solid' ? (
                    <ColorPalettePicker
                      label="鼻緒（表）の色を選択"
                      value={hanaoColor}
                      onChange={(hex) => {
                        setHanaoColor(hex);
                        setSubmitResult(null);
                      }}
                      compact
                      maxHeightClass="max-h-56"
                      showCustomColor
                    />
                  ) : (
                    <GeometricDesignerPanel
                      value={hanaoPattern}
                      onChange={(next) => {
                        setHanaoPattern(next);
                        setSubmitResult(null);
                      }}
                      heading="鼻緒の柄"
                      showRandomize
                      colorPickerMaxHeightClass="max-h-48"
                    />
                  )}
                </div>
              )}

              {activePart === 'ura' && (
                <ColorPalettePicker
                  label="鼻緒裏の色を選択"
                  value={uraColor}
                  onChange={(hex) => {
                    setUraColor(hex);
                    setSubmitResult(null);
                  }}
                  presets={uraPresets}
                  presetsLabel="鼻緒裏の定番色"
                  compact
                  maxHeightClass="max-h-52"
                  showCustomColor
                />
              )}

              {activePart === 'tsubo' && (
                <ColorPalettePicker
                  label="ツボ（前つぼ）の色を選択"
                  value={tsuboColor}
                  onChange={(hex) => {
                    setTsuboColor(hex);
                    setSubmitResult(null);
                  }}
                  presets={tsuboPresets}
                  presetsLabel="ツボの定番色"
                  compact
                  maxHeightClass="max-h-52"
                  showCustomColor
                />
              )}
            </section>

            {/* 4. 仕様メモ・工房送信 */}
            <section className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-3 sm:p-4">
              <div className="flex items-center justify-between border-b border-[#c9beaa]/60 pb-2">
                <h2 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
                  仕様メモ・工房へデータ送信
                </h2>
                <button
                  type="button"
                  onClick={handleCopySpec}
                  className="border border-[#c9beaa] bg-[#f6f1e6] px-2 py-0.5 text-[10px] tracking-wider text-[#26211c] hover:border-[#26211c]"
                >
                  {copyFeedback === 'copied'
                    ? 'コピーしました'
                    : copyFeedback === 'error'
                      ? 'コピー失敗'
                      : '仕様をコピー'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="zori-title"
                  className="block text-[11px] text-[#6b6157]"
                >
                  作品名（任意・管理用）
                </label>
                <input
                  id="zori-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={60}
                  placeholder="カスタム草履"
                  className="w-full border border-[#c9beaa] bg-[#f6f1e6]/70 px-2.5 py-1.5 text-xs text-[#26211c] focus:border-[#26211c] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="zori-memo"
                  className="block text-[11px] text-[#6b6157]"
                >
                  補足メモ（すげ具合・足幅など）
                </label>
                <textarea
                  id="zori-memo"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="例：少しゆるめにすげてほしい／甲高・幅広 など"
                  className="w-full resize-none border border-[#c9beaa] bg-[#f6f1e6]/70 px-2.5 py-1.5 text-xs text-[#26211c] placeholder:text-[#6b6157]/70 focus:border-[#26211c] focus:outline-none"
                />
              </div>

              <pre className="whitespace-pre-wrap border border-[#c9beaa]/70 bg-[#f6f1e6] p-2.5 font-sans text-[11px] leading-relaxed text-[#26211c]">
                {`ID: ${serialNumber || '採番中...'}\n${fullSpecSummary}`}
              </pre>

              <button
                type="button"
                onClick={handleSubmitOrder}
                disabled={isSubmitting}
                className="w-full border border-[#8b1e2a] bg-[#8b1e2a] px-4 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#fbf8f1] transition-colors hover:bg-[#6f1620] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? 'データ保存・送信中...'
                  : '草履のデザインデータを送信する'}
              </button>

              {submitError && (
                <div
                  role="alert"
                  className="border border-[#a22041] bg-[#fdeff2] p-2.5 text-[11px] leading-relaxed text-[#773c30]"
                >
                  {submitError}
                </div>
              )}

              {submitResult && (
                <div
                  aria-live="polite"
                  className="space-y-2 border border-[#316745] bg-[#d6e9ca]/40 p-3 text-[11px] leading-relaxed text-[#26211c]"
                >
                  <p className="whitespace-pre-wrap font-medium">
                    {submitResult.message}
                  </p>
                  {submitResult.redirectUrl && (
                    <a
                      href={submitResult.redirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex border border-[#26211c] bg-[#26211c] px-3 py-1.5 text-[11px] tracking-wider text-[#f6f1e6] hover:border-[#8b1e2a] hover:bg-[#8b1e2a]"
                    >
                      オンラインストアの注文画面へ進む ↗
                    </a>
                  )}
                </div>
              )}

              <p className="text-[10px] leading-relaxed text-[#6b6157]">
                ※画面上の色味はモニター環境により実物と異なって見える場合があります。台の実画像とベース画像の明暗に合わせて「質感陰影」を切り替えてご確認ください。
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

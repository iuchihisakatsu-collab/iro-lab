// app/components/controls/GeometricControlPanel.tsx
'use client';

import React, { useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { TRADITIONAL_COLORS } from '../../lib/constants';

export type GeoPatternType =
  | 'plain'
  | 'stripe'
  | 'dot'
  | 'grid'
  | 'gingham'
  | 'checker'
  | 'houndstooth';

export type StripeDirection = 'vertical' | 'horizontal' | 'diagonal';
export type DotLayout = 'staggered' | 'grid';
export type KimonoTailoringStyle = 'hitoe' | 'awase';
export type GeoPaletteTarget = 'bg' | 'pattern' | 'lining' | 'hakkake' | null;

export interface GeometricControlPanelProps {
  itemType: 'hanhaba' | 'kyobukuro' | 'kimono';
  geoPatternType: GeoPatternType;
  setGeoPatternType: (val: GeoPatternType) => void;
  stripeDir: StripeDirection;
  setStripeDir: (val: StripeDirection) => void;
  dotLayout: DotLayout;
  setDotLayout: (val: DotLayout) => void;
  dotRadius: number;
  setDotRadius: (val: number) => void;
  gapWidth: number;
  setGapWidth: (val: number) => void;
  lineWidth: number;
  setLineWidth: (val: number) => void;
  geoBgColor: string;
  setGeoBgColor: (val: string) => void;
  geoPatternColor: string;
  setGeoPatternColor: (val: string) => void;
  obiLiningColor: string;
  setObiLiningColor: (val: string) => void;
  kimonoStyle: KimonoTailoringStyle;
  setKimonoStyle: (val: KimonoTailoringStyle) => void;
  kimonoHakkakeColor: string;
  setKimonoHakkakeColor: (val: string) => void;
  showGeoPaletteFor: GeoPaletteTarget;
  setShowGeoPaletteFor: (val: GeoPaletteTarget) => void;
  patternTitle: string;
  setPatternTitle: (val: string) => void;
  serialNumber: string;
  imageUrl: string;
  bgSizeMm: number;
  isSubmittingOrder?: boolean;
  errorMsg?: string;
  handleDownloadOriginal: () => void;
  handleOrderClick: (
    e: MouseEvent<HTMLButtonElement | HTMLAnchorElement>
  ) => void;
}

const PATTERN_OPTIONS: Array<{ value: GeoPatternType; label: string }> = [
  { value: 'plain', label: '無地' },
  { value: 'stripe', label: '縞' },
  { value: 'dot', label: '水玉' },
  { value: 'grid', label: '格子' },
  { value: 'gingham', label: 'ギンガム' },
  { value: 'checker', label: '市松' },
  { value: 'houndstooth', label: '千鳥格子' },
];

const PATTERN_LABELS: Record<GeoPatternType, string> = {
  plain: '無地',
  stripe: '縞',
  dot: '水玉',
  grid: '格子',
  gingham: 'ギンガム',
  checker: '市松',
  houndstooth: '千鳥格子',
};

const ITEM_ORDER_LABELS: Record<'hanhaba' | 'kyobukuro' | 'kimono', string> = {
  hanhaba: '半幅帯・角帯',
  kyobukuro: '京袋帯',
  kimono: '着物',
};

function getColorDisplayName(hex: string): string {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : hex.toUpperCase();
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

function PatternGlyph({ type }: { type: GeoPatternType }) {
  if (type === 'plain') {
    return (
      <svg
        viewBox="0 0 16 16"
        width="14"
        height="14"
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
        width="14"
        height="14"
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
        width="14"
        height="14"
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
        width="14"
        height="14"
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
        width="14"
        height="14"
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
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="currentColor"
        aria-hidden="true"
      >
        <polygon points="2,2 11,2 8,5 8,8 5,8 2,11" />
        <polygon points="14,2 14,5 11,8 8,8" />
        <polygon points="8,8 8,11 5,14 2,14" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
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

export default function GeometricControlPanel({
  itemType,
  geoPatternType,
  setGeoPatternType,
  stripeDir,
  setStripeDir,
  dotLayout,
  setDotLayout,
  dotRadius,
  setDotRadius,
  gapWidth,
  setGapWidth,
  lineWidth,
  setLineWidth,
  geoBgColor,
  setGeoBgColor,
  geoPatternColor,
  setGeoPatternColor,
  obiLiningColor,
  setObiLiningColor,
  kimonoStyle,
  setKimonoStyle,
  kimonoHakkakeColor,
  setKimonoHakkakeColor,
  showGeoPaletteFor,
  setShowGeoPaletteFor,
  patternTitle,
  setPatternTitle,
  serialNumber,
  imageUrl,
  bgSizeMm,
  isSubmittingOrder = false,
  errorMsg = '',
  handleDownloadOriginal,
  handleOrderClick,
}: GeometricControlPanelProps) {
  const [colorQuery, setColorQuery] = useState<string>('');

  const trimmedQuery = colorQuery.trim().toLowerCase();

  const filteredColors = useMemo(() => {
    if (!trimmedQuery) return TRADITIONAL_COLORS;
    return TRADITIONAL_COLORS.filter(
      (col) =>
        col.name.toLowerCase().includes(trimmedQuery) ||
        col.text.toLowerCase().includes(trimmedQuery) ||
        col.hex.toLowerCase().includes(trimmedQuery)
    );
  }, [trimmedQuery]);

  const bgColorName = useMemo(
    () => getColorDisplayName(geoBgColor),
    [geoBgColor]
  );
  const bgColorReading = useMemo(
    () => getColorReading(geoBgColor),
    [geoBgColor]
  );
  const patternColorName = useMemo(
    () => getColorDisplayName(geoPatternColor),
    [geoPatternColor]
  );
  const patternColorReading = useMemo(
    () => getColorReading(geoPatternColor),
    [geoPatternColor]
  );
  const liningColorName = useMemo(
    () => getColorDisplayName(obiLiningColor),
    [obiLiningColor]
  );
  const liningColorReading = useMemo(
    () => getColorReading(obiLiningColor),
    [obiLiningColor]
  );
  const hakkakeColorName = useMemo(
    () => getColorDisplayName(kimonoHakkakeColor),
    [kimonoHakkakeColor]
  );
  const hakkakeColorReading = useMemo(
    () => getColorReading(kimonoHakkakeColor),
    [kimonoHakkakeColor]
  );

  const isObi = itemType === 'hanhaba' || itemType === 'kyobukuro';

  const orderButtonCopy = useMemo(() => {
    if (itemType === 'hanhaba') {
      return {
        cta: 'この柄で半幅帯・角帯にお仕立て →',
        sub: '16,500円（税込・送料無料）／ 随時受注生産・納期約2ヶ月',
      };
    }
    if (itemType === 'kyobukuro') {
      return {
        cta: 'この柄で京袋帯にお仕立て →',
        sub: '28,600円（税込・送料無料）／ 随時受注生産・納期約2ヶ月',
      };
    }
    if (kimonoStyle === 'awase') {
      return {
        cta: 'この柄で袷着物にお仕立て →',
        sub: '66,000円（税込・送料無料）／ 随時受注生産・納期約3ヶ月',
      };
    }
    return {
      cta: 'この柄で単衣着物・浴衣にお仕立て →',
      sub: '49,500円（税込・送料無料）／ 随時受注生産・納期約3ヶ月',
    };
  }, [itemType, kimonoStyle]);

  const activePaletteHex = useMemo(() => {
    if (showGeoPaletteFor === 'bg') return geoBgColor;
    if (showGeoPaletteFor === 'pattern') return geoPatternColor;
    if (showGeoPaletteFor === 'lining') return obiLiningColor;
    if (showGeoPaletteFor === 'hakkake') return kimonoHakkakeColor;
    return '';
  }, [
    showGeoPaletteFor,
    geoBgColor,
    geoPatternColor,
    obiLiningColor,
    kimonoHakkakeColor,
  ]);

  const activePaletteHeading = useMemo(() => {
    if (showGeoPaletteFor === 'bg') {
      return geoPatternType === 'plain' ? '無地の色を選択' : '地色を選択';
    }
    if (showGeoPaletteFor === 'pattern') return '柄色を選択';
    if (showGeoPaletteFor === 'lining') return '帯の裏地色を選択（近似色対応）';
    if (showGeoPaletteFor === 'hakkake') return '八掛（裏地）の色を選択（近似色対応）';
    return '';
  }, [showGeoPaletteFor, geoPatternType]);

  const handleSelectPaletteColor = (hex: string) => {
    if (showGeoPaletteFor === 'bg') {
      setGeoBgColor(hex);
    } else if (showGeoPaletteFor === 'pattern') {
      setGeoPatternColor(hex);
    } else if (showGeoPaletteFor === 'lining') {
      setObiLiningColor(hex);
    } else if (showGeoPaletteFor === 'hakkake') {
      setKimonoHakkakeColor(hex);
    }
    setShowGeoPaletteFor(null);
    setColorQuery('');
  };

  const handleSwapColors = () => {
    const prevBg = geoBgColor;
    setGeoBgColor(geoPatternColor);
    setGeoPatternColor(prevBg);
  };

  const buildShareText = () => {
    const finalTitle = patternTitle.trim() || '（無題）';
    const colors =
      geoPatternType === 'plain'
        ? bgColorName
        : bgColorName + ' × ' + patternColorName;
    return (
      '「イロラボ（色の実験室）」で' +
      ITEM_ORDER_LABELS[itemType] +
      'の柄を設計しました。\n作品名：『' +
      finalTitle +
      '』\n柄：' +
      PATTERN_LABELS[geoPatternType] +
      '（' +
      colors +
      '）\n#イロラボ #色の実験室 #ゴフクヤサン'
    );
  };

  const getCurrentUrl = () =>
    typeof window !== 'undefined'
      ? window.location.href
      : 'https://store.gofukuyasan.com/';

  const shareToX = () => {
    const url =
      'https://twitter.com/intent/tweet?text=' +
      encodeURIComponent(buildShareText()) +
      '&url=' +
      encodeURIComponent(getCurrentUrl());
    window.open(url, '_blank', 'noopener,noreferrer,width=600,height=450');
  };

  const shareToThreads = () => {
    const textWithUrl = buildShareText() + '\n' + getCurrentUrl();
    const url =
      'https://www.threads.net/intent/post?text=' +
      encodeURIComponent(textWithUrl);
    window.open(url, '_blank', 'noopener,noreferrer,width=600,height=550');
  };

  const shareToPinterest = () => {
    const mediaUrl =
      imageUrl && imageUrl.startsWith('http') ? imageUrl : '';
    const url =
      'https://pinterest.com/pin/create/button/?url=' +
      encodeURIComponent(getCurrentUrl()) +
      '&media=' +
      encodeURIComponent(mediaUrl) +
      '&description=' +
      encodeURIComponent(buildShareText());
    window.open(url, '_blank', 'noopener,noreferrer,width=750,height=600');
  };

  const shareToFacebook = () => {
    const url =
      'https://www.facebook.com/sharer/sharer.php?u=' +
      encodeURIComponent(getCurrentUrl());
    window.open(url, '_blank', 'noopener,noreferrer,width=600,height=500');
  };

  const shareToInstagram = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      alert(
        '作品名とテキストをコピーしました。\nInstagramの投稿画面に貼り付けてお使いください。'
      );
    } catch {
      // クリップボード権限がない場合はそのまま遷移
    }
    window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="w-full bg-white border border-neutral-200 divide-y divide-neutral-200 animate-fade-in text-left">
      {/* 01 / PATTERN */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
              01
            </span>
            <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
              柄を選ぶ
            </h2>
          </div>
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
            PATTERN
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {PATTERN_OPTIONS.map((opt) => {
            const active = geoPatternType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setGeoPatternType(opt.value)}
                className={`flex items-center gap-2 px-3 py-2.5 text-[11.5px] tracking-[0.04em] border transition-colors ${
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

        {geoPatternType === 'stripe' && (
          <div className="flex items-center gap-3 pt-1">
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
                  onClick={() => setStripeDir(dir.value)}
                  className={`flex-1 py-1 text-[11px] tracking-[0.04em] transition-colors ${
                    stripeDir === dir.value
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

        {geoPatternType === 'dot' && (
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
              ).map((layout) => (
                <button
                  key={layout.value}
                  type="button"
                  onClick={() => setDotLayout(layout.value)}
                  className={`flex-1 py-1 text-[11px] tracking-[0.04em] transition-colors ${
                    dotLayout === layout.value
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
      </section>

      {/* 02 / DIMENSIONS */}
      {geoPatternType !== 'plain' && (
        <section className="p-5 sm:p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                02
              </span>
              <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                寸法を調整（実寸 mm）
              </h2>
            </div>
            <span className="font-mono text-[10px] tracking-[0.1em] text-neutral-500 tabular-nums">
              REPEAT {bgSizeMm}mm
            </span>
          </div>

          {geoPatternType === 'dot' && (
            <div className="space-y-5">
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">
                    水玉の直径
                  </span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {dotRadius * 2}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="50"
                  value={dotRadius}
                  onChange={(e) => setDotRadius(Number(e.target.value))}
                  className="lab-slider"
                />
              </div>
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">
                    間隔（余白）
                  </span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {gapWidth}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={gapWidth}
                  onChange={(e) => setGapWidth(Number(e.target.value))}
                  className="lab-slider"
                />
              </div>
            </div>
          )}

          {(geoPatternType === 'checker' || geoPatternType === 'houndstooth') && (
            <div>
              <div className="flex justify-between items-baseline mb-2.5">
                <span className="text-[11px] text-neutral-600">
                  {geoPatternType === 'houndstooth'
                    ? '千鳥の大きさ（基準幅）'
                    : '1マスの大きさ'}
                </span>
                <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                  {lineWidth}
                  <span className="text-[10px] text-neutral-400 ml-0.5">
                    mm
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={geoPatternType === 'houndstooth' ? '2' : '1'}
                max="200"
                value={lineWidth}
                onChange={(e) => setLineWidth(Number(e.target.value))}
                className="lab-slider"
              />
            </div>
          )}

          {(geoPatternType === 'stripe' ||
            geoPatternType === 'grid' ||
            geoPatternType === 'gingham') && (
            <div className="space-y-5">
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">線の太さ</span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {lineWidth}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={lineWidth}
                  onChange={(e) => setLineWidth(Number(e.target.value))}
                  className="lab-slider"
                />
              </div>
              <div>
                <div className="flex justify-between items-baseline mb-2.5">
                  <span className="text-[11px] text-neutral-600">
                    間隔（余白）
                  </span>
                  <span className="font-mono text-[12px] font-medium text-neutral-950 tabular-nums">
                    {gapWidth}
                    <span className="text-[10px] text-neutral-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="200"
                  value={gapWidth}
                  onChange={(e) => setGapWidth(Number(e.target.value))}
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
              {geoPatternType === 'plain' ? '02' : '03'}
            </span>
            <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
              色を選ぶ（伝統色 {TRADITIONAL_COLORS.length}色）
            </h2>
          </div>
          {geoPatternType !== 'plain' ? (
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
          className={`grid ${
            geoPatternType === 'plain' ? 'grid-cols-1' : 'grid-cols-2'
          } gap-2.5`}
        >
          {/* 地色 / 無地の色カード */}
          <button
            type="button"
            onClick={() => {
              setShowGeoPaletteFor(showGeoPaletteFor === 'bg' ? null : 'bg');
              setColorQuery('');
            }}
            className={`group flex flex-col border text-left transition-colors overflow-hidden ${
              showGeoPaletteFor === 'bg'
                ? 'border-neutral-950'
                : 'border-neutral-200 hover:border-neutral-400'
            }`}
          >
            <div
              className="h-10 w-full border-b border-neutral-200/80"
              style={{ backgroundColor: geoBgColor }}
            />
            <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                  {geoPatternType === 'plain' ? 'BASE / 無地' : 'GROUND / 地色'}
                </div>
                <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
                  {bgColorName}
                  {bgColorReading && (
                    <span className="ml-1 text-[10px] font-normal text-neutral-400">
                      {bgColorReading}
                    </span>
                  )}
                </div>
              </div>
              <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                {geoBgColor.toUpperCase()}
              </span>
            </div>
          </button>

          {/* 柄色カード */}
          {geoPatternType !== 'plain' && (
            <button
              type="button"
              onClick={() => {
                setShowGeoPaletteFor(
                  showGeoPaletteFor === 'pattern' ? null : 'pattern'
                );
                setColorQuery('');
              }}
              className={`group flex flex-col border text-left transition-colors overflow-hidden ${
                showGeoPaletteFor === 'pattern'
                  ? 'border-neutral-950'
                  : 'border-neutral-200 hover:border-neutral-400'
              }`}
            >
              <div
                className="h-10 w-full border-b border-neutral-200/80"
                style={{ backgroundColor: geoPatternColor }}
              />
              <div className="px-3 py-2 bg-white flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                    MOTIF / 柄色
                  </div>
                  <div className="text-[12px] font-medium text-neutral-950 truncate mt-0.5">
                    {patternColorName}
                    {patternColorReading && (
                      <span className="ml-1 text-[10px] font-normal text-neutral-400">
                        {patternColorReading}
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                  {geoPatternColor.toUpperCase()}
                </span>
              </div>
            </button>
          )}
        </div>

        {/* 帯の裏地色カード（帯のみ） */}
        {isObi && (
          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowGeoPaletteFor(
                  showGeoPaletteFor === 'lining' ? null : 'lining'
                );
                setColorQuery('');
              }}
              className={`w-full flex items-center justify-between gap-3 border px-3 py-2.5 text-left transition-colors ${
                showGeoPaletteFor === 'lining'
                  ? 'border-neutral-950 bg-neutral-50/50'
                  : 'border-neutral-200 bg-white hover:border-neutral-400'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-6 h-6 border border-neutral-300 shrink-0"
                  style={{ backgroundColor: obiLiningColor }}
                />
                <div className="min-w-0">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                    LINING / 帯の裏地色（近似色）
                  </div>
                  <div className="text-[12px] font-medium text-neutral-950 truncate">
                    {liningColorName}
                    {liningColorReading && (
                      <span className="ml-1 text-[10px] font-normal text-neutral-400">
                        {liningColorReading}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                {obiLiningColor.toUpperCase()}
              </span>
            </button>
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              ※帯の裏地は、工房常備の20色以上のストック無地生地から最も近い近似色でお仕立てします。
            </p>
          </div>
        )}

        {/* 114色標本トレイ */}
        {showGeoPaletteFor && (
          <div className="bg-neutral-50 border border-neutral-200 p-3 space-y-3 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-neutral-700">
                {activePaletteHeading}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowGeoPaletteFor(null);
                  setColorQuery('');
                }}
                className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={colorQuery}
                onChange={(e) => setColorQuery(e.target.value)}
                placeholder="色名・よみ・HEX で検索（例：藍 / えんじ / #163b5c）"
                className="w-full border border-neutral-200 bg-white px-2.5 py-2 pr-7 text-[11px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none"
              />
              {colorQuery && (
                <button
                  type="button"
                  onClick={() => setColorQuery('')}
                  aria-label="検索クリア"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-neutral-900"
                >
                  ×
                </button>
              )}
            </div>

            <div className="max-h-[248px] overflow-y-auto pr-1 scrollbar-thin">
              {filteredColors.length > 0 ? (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                  {filteredColors.map((col) => {
                    const isSelected =
                      col.hex.toLowerCase() === activePaletteHex.toLowerCase();
                    return (
                      <button
                        key={col.name}
                        type="button"
                        title={col.name + ' ' + col.hex.toUpperCase()}
                        onClick={() => handleSelectPaletteColor(col.hex)}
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
                  「{colorQuery}」に一致する色が見つかりませんでした。
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 04 / SPECIMEN & ORDER */}
      <section className="p-5 sm:p-6 space-y-5 bg-neutral-50/40">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
              {geoPatternType === 'plain' ? '03' : '04'}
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

        {/* 着物のみ：単衣・浴衣 / 袷 切替 ＋ 袷の八掛色選択 */}
        {itemType === 'kimono' && (
          <div className="space-y-3">
            <div>
              <span className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5">
                TAILORING / お仕立てタイプ
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setKimonoStyle('hitoe');
                    if (showGeoPaletteFor === 'hakkake') {
                      setShowGeoPaletteFor(null);
                    }
                  }}
                  className={`p-2.5 border text-left transition-colors ${
                    kimonoStyle === 'hitoe'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-400'
                  }`}
                >
                  <div className="text-[11.5px] font-medium">単衣着物・浴衣</div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      kimonoStyle === 'hitoe' ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    木綿 / 東レ セオα
                  </div>
                  <div className="font-mono text-[11px] font-medium mt-1">
                    49,500円（税込）
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setKimonoStyle('awase')}
                  className={`p-2.5 border text-left transition-colors ${
                    kimonoStyle === 'awase'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-400'
                  }`}
                >
                  <div className="text-[11.5px] font-medium">袷着物</div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      kimonoStyle === 'awase' ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    東レ シルジェリー
                  </div>
                  <div className="font-mono text-[11px] font-medium mt-1">
                    66,000円（税込）
                  </div>
                </button>
              </div>
            </div>

            {kimonoStyle === 'awase' && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowGeoPaletteFor(
                      showGeoPaletteFor === 'hakkake' ? null : 'hakkake'
                    );
                    setColorQuery('');
                  }}
                  className={`w-full flex items-center justify-between gap-3 border px-3 py-2.5 text-left transition-colors ${
                    showGeoPaletteFor === 'hakkake'
                      ? 'border-neutral-950 bg-white'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 border border-neutral-300 shrink-0"
                      style={{ backgroundColor: kimonoHakkakeColor }}
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">
                        HAKKAKE / 八掛（裏地）の色（近似色）
                      </div>
                      <div className="text-[12px] font-medium text-neutral-950 truncate">
                        {hakkakeColorName}
                        {hakkakeColorReading && (
                          <span className="ml-1 text-[10px] font-normal text-neutral-400">
                            {hakkakeColorReading}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[9.5px] text-neutral-400 shrink-0 tabular-nums">
                    {kimonoHakkakeColor.toUpperCase()}
                  </span>
                </button>
                <p className="text-[10px] text-neutral-500 leading-relaxed">
                  ※八掛は、工房常備の20色以上のストック無地生地から最も近い近似色でお仕立てします。
                </p>
              </div>
            )}
          </div>
        )}

        <div>
          <label
            htmlFor="geo-pattern-title"
            className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
          >
            TITLE / 作品名
          </label>
          <input
            id="geo-pattern-title"
            type="text"
            className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium text-neutral-950 focus:outline-none focus:border-neutral-950"
            placeholder="作品名"
            value={patternTitle}
            onChange={(e) => setPatternTitle(e.target.value)}
          />
        </div>

        {errorMsg && (
          <div className="px-3 py-2.5 bg-white text-red-700 border border-red-200 text-[11px] leading-relaxed animate-fade-in">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleOrderClick}
            disabled={isSubmittingOrder}
            className="w-full py-3.5 px-4 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors text-center"
          >
            <span className="block text-[13px] font-medium tracking-[0.1em]">
              {isSubmittingOrder
                ? 'デザインデータを送信中...'
                : orderButtonCopy.cta}
            </span>
            <span className="block text-[10px] tracking-[0.04em] text-neutral-300 mt-0.5">
              {orderButtonCopy.sub}
            </span>
          </button>

          <p className="text-[10px] text-neutral-600 text-center bg-white border border-neutral-200 py-1.5 px-2.5">
            イロラボ全品送料無料 ／ まとめ買い自動割引：2点で1,650円OFF・3点以上で3,650円OFF
          </p>

          <button
            type="button"
            onClick={handleDownloadOriginal}
            className="w-full py-2.5 px-4 bg-white border border-neutral-300 hover:border-neutral-950 text-neutral-800 text-[11px] tracking-[0.08em] transition-colors flex items-center justify-center gap-2"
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
              <path d="M8 2v8" />
              <path d="M4.5 7L8 10.5 11.5 7" />
              <path d="M2.5 13h11" />
            </svg>
            <span>原画データ（40cm角 PNG）を保存</span>
          </button>
        </div>

        {/* ミニマル SNS シェア */}
        <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-2">
          <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 shrink-0">
            SHARE
          </span>
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={shareToX}
              className="text-neutral-400 hover:text-neutral-950 transition-colors"
              title="Xでシェア"
              aria-label="Xでシェア"
            >
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={shareToThreads}
              className="text-neutral-400 hover:text-neutral-950 transition-colors"
              title="Threadsでシェア"
              aria-label="Threadsでシェア"
            >
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                <path d="M12.186 24C5.467 24 0 18.533 0 11.814 0 5.094 5.467 0 12.186 0c6.72 0 12.186 5.094 12.186 11.814 0 2.253-.615 4.417-1.78 6.257l-1.92-1.22c.905-1.43 1.38-3.11 1.38-4.863 0-5.467-4.44-9.5-9.866-9.5-5.426 0-9.866 4.44-9.866 9.866 0 5.427 4.44 9.867 9.866 9.867 3.52 0 6.64-1.854 8.36-4.96l1.986 1.1c-2.226 4.013-6.24 6.406-10.74 6.406z" />
                <path d="M12.186 17.5c-3.14 0-5.694-2.553-5.694-5.693 0-3.14 2.554-5.694 5.694-5.694 3.14 0 5.693 2.554 5.693 5.694 0 .693-.56 1.253-1.253 1.253-.694 0-1.254-.56-1.254-1.253 0-1.76-1.433-3.194-3.193-3.194-1.76 0-3.194 1.434-3.194 3.194 0 1.76 1.434 3.193 3.194 3.193 1.053 0 1.986-.52 2.56-1.306.493.533 1.2 1.306 2.066 1.306 1.96 0 3.547-1.587 3.547-3.547 0-4.32-3.507-7.827-7.827-7.827-4.32 0-7.827 3.507-7.827 7.827 0 4.32 3.507 7.827 7.827 7.827 2.373 0 4.547-1.067 6.013-2.773l1.84 1.333C20.693 20.307 17.973 21.667 15 21.667c-.933 0-1.88-.134-2.814-.414z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={shareToInstagram}
              className="text-neutral-400 hover:text-neutral-950 transition-colors"
              title="Instagram用テキストをコピーして開く"
              aria-label="Instagramでシェア"
            >
              <svg
                viewBox="0 0 24 24"
                width="13"
                height="13"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
            </button>
            <button
              type="button"
              onClick={shareToPinterest}
              className="text-neutral-400 hover:text-neutral-950 transition-colors"
              title="Pinterestにピン留め"
              aria-label="Pinterestでシェア"
            >
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                <path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146 1.124.347 2.317.535 3.554.535 6.627 0 12.004-5.367 12.004-11.987C24.02 5.367 18.644 0 12.017 0z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={shareToFacebook}
              className="text-neutral-400 hover:text-neutral-950 transition-colors"
              title="Facebookでシェア"
              aria-label="Facebookでシェア"
            >
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
            </button>
          </div>
        </div>

        <p className="text-[10px] text-neutral-400 leading-relaxed">
          ※画面上の色味はモニター環境により実物と異なって見える場合があります。実際の制作時はスタッフが目視で柄のつなぎ目（送り）を確認します。
        </p>
      </section>
    </div>
  );
}

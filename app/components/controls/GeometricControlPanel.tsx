// app/components/controls/GeometricControlPanel.tsx
'use client';

import React, { type MouseEvent, useMemo, useState } from 'react';
import { TRADITIONAL_COLORS } from '../../lib/constants';

export type GeoPatternType =
  | 'plain'
  | 'stripe'
  | 'dot'
  | 'grid'
  | 'gingham'
  | 'checker';

export type StripeDirection = 'vertical' | 'horizontal' | 'diagonal';
export type DotLayout = 'staggered' | 'grid';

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
  showGeoPaletteFor: 'bg' | 'pattern' | null;
  setShowGeoPaletteFor: (val: 'bg' | 'pattern' | null) => void;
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

const PATTERN_LABELS: Record<GeoPatternType, string> = {
  plain: '無地',
  stripe: '縞',
  dot: '水玉',
  grid: '格子',
  gingham: 'ギンガム',
  checker: '市松',
};

const ITEM_ORDER_LABELS: Record<'hanhaba' | 'kyobukuro' | 'kimono', string> = {
  hanhaba: '半幅帯',
  kyobukuro: '京袋帯',
  kimono: '着物',
};

function getColorDisplayName(hex: string): string {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : hex.toUpperCase();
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
  const patternColorName = useMemo(
    () => getColorDisplayName(geoPatternColor),
    [geoPatternColor]
  );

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
        : `${bgColorName} × ${patternColorName}`;
    return `「色の実験室」で${ITEM_ORDER_LABELS[itemType]}の柄をデザインしました。\n作品名：『${finalTitle}』\n柄：${PATTERN_LABELS[geoPatternType]}（${colors}）\n#色の実験室 #ゴフクヤサン`;
  };

  const shareToX = () => {
    const currentUrl =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://store.gofukuyasan.com/';
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      buildShareText()
    )}&url=${encodeURIComponent(currentUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer,width=600,height=450');
  };

  const shareToThreads = () => {
    const currentUrl =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://store.gofukuyasan.com/';
    const textWithUrl = `${buildShareText()}\n${currentUrl}`;
    const url = `https://www.threads.net/intent/post?text=${encodeURIComponent(
      textWithUrl
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer,width=600,height=550');
  };

  const shareToPinterest = () => {
    const currentUrl =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://store.gofukuyasan.com/';
    const mediaUrl =
      imageUrl && imageUrl.startsWith('http') ? imageUrl : '';
    const url = `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(
      currentUrl
    )}&media=${encodeURIComponent(mediaUrl)}&description=${encodeURIComponent(
      buildShareText()
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer,width=750,height=600');
  };

  const shareToFacebook = () => {
    const currentUrl =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://store.gofukuyasan.com/';
    const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
      currentUrl
    )}`;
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
    <div className="w-full bg-white border border-zinc-200 p-4 sm:p-7 lg:p-8 shrink-0 shadow-sm z-10 relative rounded-sm">
      <div className="space-y-5 animate-fade-in text-left">
        {/* 柄の種類・向き/配置 */}
        <div
          className={`grid ${
            geoPatternType === 'stripe' || geoPatternType === 'dot'
              ? 'grid-cols-2'
              : 'grid-cols-1'
          } gap-3`}
        >
          <div>
            <label
              htmlFor="geo-pattern-type"
              className="block text-[11px] font-bold text-zinc-900 mb-1"
            >
              柄の種類
            </label>
            <select
              id="geo-pattern-type"
              value={geoPatternType}
              onChange={(e) =>
                setGeoPatternType(e.target.value as GeoPatternType)
              }
              className="w-full border border-zinc-300 p-2 bg-white text-xs focus:border-zinc-900 focus:outline-none shadow-sm font-bold rounded"
            >
              <option value="plain">無地</option>
              <option value="stripe">縞（ストライプ）</option>
              <option value="dot">水玉（ドット）</option>
              <option value="grid">格子（ラインチェック）</option>
              <option value="gingham">ギンガムチェック</option>
              <option value="checker">市松（チェッカー）</option>
            </select>
          </div>

          {geoPatternType === 'stripe' && (
            <div>
              <label
                htmlFor="geo-stripe-dir"
                className="block text-[11px] font-bold text-zinc-900 mb-1"
              >
                縞の向き
              </label>
              <select
                id="geo-stripe-dir"
                value={stripeDir}
                onChange={(e) =>
                  setStripeDir(e.target.value as StripeDirection)
                }
                className="w-full border border-zinc-300 p-2 bg-white text-xs focus:border-zinc-900 focus:outline-none shadow-sm rounded"
              >
                <option value="vertical">縦縞（滝縞）</option>
                <option value="horizontal">横縞（ボーダー）</option>
                <option value="diagonal">斜め（右上がり）</option>
              </select>
            </div>
          )}

          {geoPatternType === 'dot' && (
            <div>
              <label
                htmlFor="geo-dot-layout"
                className="block text-[11px] font-bold text-zinc-900 mb-1"
              >
                配置
              </label>
              <select
                id="geo-dot-layout"
                value={dotLayout}
                onChange={(e) => setDotLayout(e.target.value as DotLayout)}
                className="w-full border border-zinc-300 p-2 bg-white text-xs focus:border-zinc-900 focus:outline-none shadow-sm rounded"
              >
                <option value="staggered">千鳥（互い違い）</option>
                <option value="grid">正方格子</option>
              </select>
            </div>
          )}
        </div>

        {/* サイズ調整（mm実寸連動） */}
        {geoPatternType !== 'plain' && (
          <div className="space-y-4 pt-3 border-t border-zinc-100">
            <div className="flex items-baseline justify-between">
              <label className="block text-xs font-bold text-zinc-900">
                サイズ調整（mm実寸連動）
              </label>
              <span className="text-[10px] font-mono text-zinc-400">
                1リピート：{bgSizeMm}mm角
              </span>
            </div>

            {geoPatternType === 'dot' && (
              <>
                <div>
                  <div className="flex justify-between items-end mb-1">
                    <span className="text-[10px] font-bold text-zinc-500">
                      水玉の大きさ（直径）
                    </span>
                    <span className="text-xs font-black text-zinc-900">
                      {dotRadius * 2}
                      <span className="text-[9px] font-normal text-zinc-400 ml-0.5">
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
                    className="w-full cursor-pointer accent-zinc-900 h-2 bg-zinc-200 rounded-lg appearance-none"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-end mb-1">
                    <span className="text-[10px] font-bold text-zinc-500">
                      間隔（余白）
                    </span>
                    <span className="text-xs font-black text-zinc-900">
                      {gapWidth}
                      <span className="text-[9px] font-normal text-zinc-400 ml-0.5">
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
                    className="w-full cursor-pointer accent-zinc-900 h-2 bg-zinc-200 rounded-lg appearance-none"
                  />
                </div>
              </>
            )}

            {geoPatternType === 'checker' && (
              <div>
                <div className="flex justify-between items-end mb-1">
                  <span className="text-[10px] font-bold text-zinc-500">
                    市松の大きさ（1マス）
                  </span>
                  <span className="text-xs font-black text-zinc-900">
                    {lineWidth}
                    <span className="text-[9px] font-normal text-zinc-400 ml-0.5">
                      mm
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="200"
                  value={lineWidth}
                  onChange={(e) => setLineWidth(Number(e.target.value))}
                  className="w-full cursor-pointer accent-zinc-900 h-2 bg-zinc-200 rounded-lg appearance-none"
                />
              </div>
            )}

            {(geoPatternType === 'stripe' ||
              geoPatternType === 'grid' ||
              geoPatternType === 'gingham') && (
              <>
                <div>
                  <div className="flex justify-between items-end mb-1">
                    <span className="text-[10px] font-bold text-zinc-500">
                      線の太さ
                    </span>
                    <span className="text-xs font-black text-zinc-900">
                      {lineWidth}
                      <span className="text-[9px] font-normal text-zinc-400 ml-0.5">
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
                    className="w-full cursor-pointer accent-zinc-900 h-2 bg-zinc-200 rounded-lg appearance-none"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-end mb-1">
                    <span className="text-[10px] font-bold text-zinc-500">
                      間隔（余白）
                    </span>
                    <span className="text-xs font-black text-zinc-900">
                      {gapWidth}
                      <span className="text-[9px] font-normal text-zinc-400 ml-0.5">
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
                    className="w-full cursor-pointer accent-zinc-900 h-2 bg-zinc-200 rounded-lg appearance-none"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* 地色・柄色（伝統色114色） */}
        <div className="pt-3 border-t border-zinc-100 space-y-3">
          <div
            className={`grid ${
              geoPatternType === 'plain' ? 'grid-cols-1' : 'grid-cols-2'
            } gap-3`}
          >
            <div>
              <label className="block text-[10px] font-bold text-zinc-900 mb-1">
                {geoPatternType === 'plain' ? '無地の色' : '地色'}
                <span className="ml-1.5 font-normal text-zinc-500">
                  （{bgColorName}）
                </span>
              </label>
              <div className="flex items-center gap-2">
                <div
                  className="w-7 h-7 shrink-0 border border-zinc-300 shadow-inner rounded-sm"
                  style={{ backgroundColor: geoBgColor }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowGeoPaletteFor(
                      showGeoPaletteFor === 'bg' ? null : 'bg'
                    );
                    setColorQuery('');
                  }}
                  className={`flex-1 text-[11px] h-7 font-bold transition-all border shadow-sm rounded ${
                    showGeoPaletteFor === 'bg'
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-600 border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  伝統色 ({TRADITIONAL_COLORS.length}色)
                </button>
              </div>
            </div>

            {geoPatternType !== 'plain' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold text-zinc-900 truncate">
                    柄色
                    <span className="ml-1.5 font-normal text-zinc-500">
                      （{patternColorName}）
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={handleSwapColors}
                    className="text-[9.5px] font-bold text-zinc-500 hover:text-zinc-900 whitespace-nowrap ml-1"
                    title="地色と柄色を入れ替え"
                  >
                    ⇄ 入替
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-7 h-7 shrink-0 border border-zinc-300 shadow-inner rounded-sm"
                    style={{ backgroundColor: geoPatternColor }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowGeoPaletteFor(
                        showGeoPaletteFor === 'pattern' ? null : 'pattern'
                      );
                      setColorQuery('');
                    }}
                    className={`flex-1 text-[11px] h-7 font-bold transition-all border shadow-sm rounded ${
                      showGeoPaletteFor === 'pattern'
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 border-zinc-300 hover:bg-zinc-50'
                    }`}
                  >
                    伝統色 ({TRADITIONAL_COLORS.length}色)
                  </button>
                </div>
              </div>
            )}
          </div>

          {showGeoPaletteFor && (
            <div className="p-3 bg-zinc-50 border border-zinc-200 animate-fade-in shadow-inner rounded space-y-2">
              <div className="flex justify-between items-center gap-2">
                <p className="text-[10px] text-zinc-600 font-bold">
                  {showGeoPaletteFor === 'bg'
                    ? geoPatternType === 'plain'
                      ? '無地の色'
                      : '地色'
                    : '柄色'}
                  を選択：
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowGeoPaletteFor(null);
                    setColorQuery('');
                  }}
                  className="text-[10px] text-zinc-500 hover:text-zinc-900 font-bold"
                >
                  ✕ 閉じる
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={colorQuery}
                  onChange={(e) => setColorQuery(e.target.value)}
                  placeholder="色名・よみで検索（例：藍 / えんじ）"
                  className="w-full border border-zinc-300 bg-white px-2.5 py-1.5 pr-7 text-[11px] rounded focus:border-zinc-900 focus:outline-none"
                />
                {colorQuery && (
                  <button
                    type="button"
                    onClick={() => setColorQuery('')}
                    aria-label="検索クリア"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-700"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="max-h-[200px] overflow-y-auto pr-1 scrollbar-thin">
                {filteredColors.length > 0 ? (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {filteredColors.map((col) => {
                      const activeHex =
                        showGeoPaletteFor === 'bg'
                          ? geoBgColor
                          : geoPatternColor;
                      const isSelected =
                        col.hex.toLowerCase() === activeHex.toLowerCase();
                      return (
                        <button
                          key={col.name}
                          type="button"
                          onClick={() => {
                            if (showGeoPaletteFor === 'bg') {
                              setGeoBgColor(col.hex);
                            } else {
                              setGeoPatternColor(col.hex);
                            }
                            setShowGeoPaletteFor(null);
                            setColorQuery('');
                          }}
                          title={`${col.name} ${col.hex.toUpperCase()}`}
                          className={`relative min-h-[38px] p-1 flex flex-col justify-end text-left border shadow-sm hover:scale-[1.02] transition-transform rounded-sm ${
                            isSelected
                              ? 'border-zinc-950 ring-2 ring-zinc-950'
                              : 'border-zinc-300'
                          }`}
                          style={{ backgroundColor: col.hex }}
                        >
                          <span
                            className={`text-[8.5px] font-bold truncate leading-tight flex items-center justify-between gap-0.5 ${
                              col.isDark ? 'text-white' : 'text-zinc-900'
                            }`}
                          >
                            <span className="truncate">
                              {col.name.split(' ')[0]}
                            </span>
                            {isSelected && <span className="shrink-0">✓</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="py-4 text-center text-[11px] text-zinc-500">
                    「{colorQuery}」に一致する伝統色が見つかりませんでした。
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 作品名 */}
        <div className="pt-2">
          <label
            htmlFor="geo-pattern-title"
            className="block text-xs font-bold text-zinc-800 tracking-wider mb-1"
          >
            作品名
            <span className="font-normal text-[9.5px] text-zinc-400 ml-1.5">
              （お好みの名前に変更できます）
            </span>
          </label>
          <input
            id="geo-pattern-title"
            type="text"
            className="w-full border border-zinc-300 p-2 bg-zinc-50 text-xs sm:text-sm focus:outline-none focus:border-zinc-900 focus:bg-white shadow-sm font-bold rounded"
            placeholder="作品名"
            value={patternTitle}
            onChange={(e) => setPatternTitle(e.target.value)}
          />
          {serialNumber && (
            <p className="mt-1 text-[10px] font-mono text-zinc-400">
              ID: {serialNumber}
            </p>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 text-red-600 border border-red-200 text-xs font-bold rounded animate-fade-in">
            {errorMsg}
          </div>
        )}

        {/* 出力・シェア・注文導線 */}
        <div className="pt-5 mt-5 border-t-2 border-zinc-950 space-y-4 bg-zinc-50 -mx-4 sm:-mx-7 lg:-mx-8 px-4 sm:px-7 lg:px-8 pb-6 -mb-4 sm:-mb-7 lg:-mb-8 rounded-b-sm">
          <div>
            <button
              type="button"
              onClick={handleDownloadOriginal}
              className="w-full py-3 text-center border border-zinc-300 bg-white hover:border-zinc-950 hover:bg-zinc-100 text-zinc-800 text-xs font-bold tracking-widest transition-all flex items-center justify-center gap-2 shadow-sm rounded"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              この作品の原画データ（40cm角）を手元に残す
            </button>
            <p className="text-[9.5px] text-zinc-500 text-center leading-normal mt-1">
              気に入った柄は保存しておけば、あとからいつでも注文できます。
            </p>
          </div>

          {/* SNSシェア */}
          <div className="pt-2 pb-1 border-t border-zinc-200">
            <p className="text-[10px] font-bold text-zinc-500 tracking-wider mb-1.5 text-center">
              この配色をSNSでシェアする
            </p>

            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={shareToX}
                className="flex flex-col items-center justify-center py-2 px-1 bg-white border border-zinc-300 rounded hover:bg-zinc-950 hover:text-white hover:border-zinc-950 transition-all shadow-sm group"
                title="Xでポスト"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="currentColor"
                  className="transition-transform group-hover:scale-110"
                >
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span className="text-[8.5px] font-bold mt-1 tracking-tighter">
                  X
                </span>
              </button>

              <button
                type="button"
                onClick={shareToThreads}
                className="flex flex-col items-center justify-center py-2 px-1 bg-white border border-zinc-300 rounded hover:bg-zinc-950 hover:text-white hover:border-zinc-950 transition-all shadow-sm group"
                title="Threadsでポスト"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="currentColor"
                  className="transition-transform group-hover:scale-110"
                >
                  <path d="M12.186 24C5.467 24 0 18.533 0 11.814 0 5.094 5.467 0 12.186 0c6.72 0 12.186 5.094 12.186 11.814 0 2.253-.615 4.417-1.78 6.257l-1.92-1.22c.905-1.43 1.38-3.11 1.38-4.863 0-5.467-4.44-9.5-9.866-9.5-5.426 0-9.866 4.44-9.866 9.866 0 5.427 4.44 9.867 9.866 9.867 3.52 0 6.64-1.854 8.36-4.96l1.986 1.1c-2.226 4.013-6.24 6.406-10.74 6.406z" />
                  <path d="M12.186 17.5c-3.14 0-5.694-2.553-5.694-5.693 0-3.14 2.554-5.694 5.694-5.694 3.14 0 5.693 2.554 5.693 5.694 0 .693-.56 1.253-1.253 1.253-.694 0-1.254-.56-1.254-1.253 0-1.76-1.433-3.194-3.193-3.194-1.76 0-3.194 1.434-3.194 3.194 0 1.76 1.434 3.193 3.194 3.194 1.053 0 1.986-.52 2.56-1.306.493.533 1.2 1.306 2.066 1.306 1.96 0 3.547-1.587 3.547-3.547 0-4.32-3.507-7.827-7.827-7.827-4.32 0-7.827 3.507-7.827 7.827 0 4.32 3.507 7.827 7.827 7.827 2.373 0 4.547-1.067 6.013-2.773l1.84 1.333C20.693 20.307 17.973 21.667 15 21.667c-.933 0-1.88-.134-2.814-.414z" />
                </svg>
                <span className="text-[8.5px] font-bold mt-1 tracking-tighter">
                  Threads
                </span>
              </button>

              <button
                type="button"
                onClick={shareToInstagram}
                className="flex flex-col items-center justify-center py-2 px-1 bg-white border border-zinc-300 rounded hover:bg-zinc-950 hover:text-white hover:border-zinc-950 transition-all shadow-sm group"
                title="Instagram用テキストをコピーして開く"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="transition-transform group-hover:scale-110"
                >
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
                <span className="text-[8.5px] font-bold mt-1 tracking-tighter">
                  Instagram
                </span>
              </button>

              <button
                type="button"
                onClick={shareToPinterest}
                className="flex flex-col items-center justify-center py-2 px-1 bg-white border border-zinc-300 rounded hover:bg-zinc-950 hover:text-white hover:border-zinc-950 transition-all shadow-sm group"
                title="Pinterestにピン留め"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="currentColor"
                  className="transition-transform group-hover:scale-110"
                >
                  <path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146 1.124.347 2.317.535 3.554.535 6.627 0 12.004-5.367 12.004-11.987C24.02 5.367 18.644 0 12.017 0z" />
                </svg>
                <span className="text-[8.5px] font-bold mt-1 tracking-tighter">
                  Pinterest
                </span>
              </button>

              <button
                type="button"
                onClick={shareToFacebook}
                className="flex flex-col items-center justify-center py-2 px-1 bg-white border border-zinc-300 rounded hover:bg-zinc-950 hover:text-white hover:border-zinc-950 transition-all shadow-sm group"
                title="Facebookでシェア"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="currentColor"
                  className="transition-transform group-hover:scale-110"
                >
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
                <span className="text-[8.5px] font-bold mt-1 tracking-tighter">
                  Facebook
                </span>
              </button>
            </div>
          </div>

          {/* 注文ボタン */}
          <div>
            <button
              type="button"
              onClick={handleOrderClick}
              disabled={isSubmittingOrder}
              className="block w-full py-3.5 mt-1 text-center bg-[#8b1e2a] hover:bg-[#721822] disabled:opacity-60 disabled:cursor-not-allowed text-white text-[13px] sm:text-[14px] font-black tracking-widest transition-all shadow-lg hover:shadow-xl rounded border border-red-900"
            >
              <span>
                {isSubmittingOrder
                  ? 'デザインデータを送信中...'
                  : `この柄で${ITEM_ORDER_LABELS[itemType]}にお仕立て ＞`}
              </span>
              <span className="text-[10px] font-medium tracking-wider text-amber-200 mt-0.5 block">
                生地・サイズ・価格を確認して注文画面へ進む
              </span>
            </button>
            <p className="text-[9.5px] text-zinc-500 text-center leading-relaxed mt-1.5">
              ※画面上の色味はモニター環境により実物と異なって見える場合があります
              <br />
              ※実際の制作時はスタッフが目視で柄のつなぎ目（送り）を確認します
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

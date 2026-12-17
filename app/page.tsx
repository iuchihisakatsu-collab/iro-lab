'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import LabHeader from './components/LabHeader';
import {
  COLOR_CATEGORIES,
  ColorCategoryId,
  TRADITIONAL_COLORS,
  TraditionalColor,
  isLightColor,
} from './lib/colors';
import {
  GEOMETRIC_PATTERNS,
  GeometricPatternId,
  buildGeometricPatternOutput,
} from './components/GeometricDesignerPanel';

interface LabItemCard {
  id: string;
  label: string;
  englishLabel: string;
  href: string;
  sizeNote: string;
  description: string;
  patternId: GeometricPatternId;
  bgColor: string;
  patternColor: string;
  primaryMm: number;
  secondaryMm: number;
  tilePx: number;
}

const LAB_ITEMS: LabItemCard[] = [
  {
    id: 'kimono',
    label: '着物',
    englishLabel: 'KIMONO',
    href: '/kimono?item=kimono',
    sizeNote: '反物幅 約38cm',
    description: '着用全体イメージと原寸スワッチで、小紋・幾何学柄の見え方を確認しながら設計できます。',
    patternId: 'ichimatsu',
    bgColor: '#f2eada',
    patternColor: '#223a70',
    primaryMm: 16,
    secondaryMm: 16,
    tilePx: 32,
  },
  {
    id: 'hanhaba',
    label: '半幅帯',
    englishLabel: 'HANHABA OBI',
    href: '/kimono?item=hanhaba',
    sizeNote: '帯幅 17cm × 約400cm',
    description: '軽やかな半幅帯の柄リピートと配色をミリ単位で調整。縦縞・格子・水玉などの実験に最適です。',
    patternId: 'stripe_v',
    bgColor: '#f6f1e6',
    patternColor: '#b94047',
    primaryMm: 8,
    secondaryMm: 10,
    tilePx: 24,
  },
  {
    id: 'kyobukuro',
    label: '京袋帯',
    englishLabel: 'KYOBUKURO OBI',
    href: '/kimono?item=kyobukuro',
    sizeNote: '帯幅 31cm × 約380cm',
    description: 'お太鼓幅31cmのバランスに合わせて、大きめの七宝や格子、落ち着いた配色の対比を検証できます。',
    patternId: 'shippo',
    bgColor: '#202746',
    patternColor: '#d0af4c',
    primaryMm: 32,
    secondaryMm: 2,
    tilePx: 38,
  },
  {
    id: 'zori',
    label: '草履',
    englishLabel: 'ZORI',
    href: '/zori',
    sizeNote: '台15種 × 伝統色',
    description: '草履台・鼻緒・鼻緒裏・ツボの組み合わせを、114色の伝統色とあわせてシミュレーションできます。',
    patternId: 'grid',
    bgColor: '#a22041',
    patternColor: '#fff1cf',
    primaryMm: 3,
    secondaryMm: 14,
    tilePx: 26,
  },
  {
    id: 'haneri',
    label: '半襟',
    englishLabel: 'HANERI',
    href: '/haneri',
    sizeNote: '幅 16cm × 約110cm',
    description: '顔まわりに添える半襟の柄サイズと色を調整。着物地に重ねた時の見え方も確認できます。',
    patternId: 'shippo',
    bgColor: '#f2eada',
    patternColor: '#8b1e2a',
    primaryMm: 24,
    secondaryMm: 2,
    tilePx: 30,
  },
  {
    id: 'obiage',
    label: '帯揚げ',
    englishLabel: 'OBIAGE',
    href: '/obiage',
    sizeNote: '幅 30cm × 約170cm',
    description: '帯上からのぞく約7cm幅の印象を意識しながら、差し色・なじませ色の帯揚げを設計できます。',
    patternId: 'polkadot',
    bgColor: '#7ebea5',
    patternColor: '#f3f3f2',
    primaryMm: 8,
    secondaryMm: 12,
    tilePx: 26,
  },
];

const PATTERN_PREVIEW_SIZES: Record<GeometricPatternId, { p: number; s: number; sizePx: number }> = {
  ichimatsu: { p: 14, s: 14, sizePx: 28 },
  stripe_v: { p: 6, s: 8, sizePx: 20 },
  stripe_h: { p: 6, s: 8, sizePx: 20 },
  grid: { p: 3, s: 11, sizePx: 22 },
  polkadot: { p: 7, s: 10, sizePx: 26 },
  shippo: { p: 24, s: 2, sizePx: 32 },
};

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '-';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '-';
  return `R${r} G${g} B${b}`;
}

function ItemCardSwatch({ item }: { item: LabItemCard }) {
  const svgDataUrl = useMemo(() => {
    return buildGeometricPatternOutput({
      patternId: item.patternId,
      bgColor: item.bgColor,
      patternColor: item.patternColor,
      primaryMm: item.primaryMm,
      secondaryMm: item.secondaryMm,
    }).svgDataUrl;
  }, [item]);

  return (
    <div
      className="relative h-28 w-full overflow-hidden border-b border-[#c9beaa]"
      style={{
        backgroundColor: item.bgColor,
        backgroundImage: `url("${svgDataUrl}")`,
        backgroundRepeat: 'repeat',
        backgroundPosition: 'center center',
        backgroundSize: `${item.tilePx}px ${item.tilePx}px`,
      }}
    >
      <div className="absolute inset-0 flex items-center justify-center bg-[#26211c]/10">
        {item.id === 'kimono' && (
          <svg viewBox="0 0 120 110" className="h-24 w-24 drop-shadow-sm" aria-hidden="true">
            <path
              d="M12,24 L48,12 L60,18 L72,12 L108,24 L108,58 L84,58 L84,42 L82,42 L82,100 L38,100 L38,42 L36,42 L36,58 L12,58 Z"
              fill={item.bgColor}
              fillOpacity="0.92"
              stroke="#26211c"
              strokeWidth="2"
            />
            <path d="M48,12 L60,44 M72,12 L53,58 L53,100" fill="none" stroke="#26211c" strokeWidth="1.8" />
          </svg>
        )}
        {item.id === 'hanhaba' && (
          <div className="h-9 w-4/5 border border-[#26211c]/55 bg-[#fbf8f1]/80 shadow-sm flex items-center justify-center">
            <span className="text-[10px] tracking-[0.22em] text-[#26211c]">幅 17cm</span>
          </div>
        )}
        {item.id === 'kyobukuro' && (
          <div className="h-14 w-3/4 border border-[#26211c]/60 bg-[#fbf8f1]/85 shadow-sm flex items-center justify-center">
            <span className="text-[10px] tracking-[0.22em] text-[#26211c]">幅 31cm</span>
          </div>
        )}
        {item.id === 'zori' && (
          <svg viewBox="0 0 120 80" className="h-20 w-28 drop-shadow-sm" aria-hidden="true">
            <ellipse cx="42" cy="40" rx="20" ry="31" fill="#fbf8f1" fillOpacity="0.92" stroke="#26211c" strokeWidth="2" />
            <path d="M42,20 C33,31 28,39 28,48 M42,20 C51,31 56,39 56,48" fill="none" stroke="#8b1e2a" strokeWidth="4" strokeLinecap="round" />
            <ellipse cx="78" cy="40" rx="20" ry="31" fill="#fbf8f1" fillOpacity="0.92" stroke="#26211c" strokeWidth="2" />
            <path d="M78,20 C69,31 64,39 64,48 M78,20 C87,31 92,39 92,48" fill="none" stroke="#8b1e2a" strokeWidth="4" strokeLinecap="round" />
          </svg>
        )}
        {item.id === 'haneri' && (
          <svg viewBox="0 0 120 90" className="h-20 w-28 drop-shadow-sm" aria-hidden="true">
            <path
              d="M24,14 L60,76 L96,14 L78,14 L60,46 L42,14 Z"
              fill="#fbf8f1"
              fillOpacity="0.92"
              stroke="#26211c"
              strokeWidth="2"
            />
            <line x1="78" y1="14" x2="50" y2="59" stroke="#26211c" strokeWidth="1.6" />
          </svg>
        )}
        {item.id === 'obiage' && (
          <div className="h-12 w-4/5 border border-dashed border-[#26211c]/60 bg-[#fbf8f1]/82 shadow-sm flex items-center justify-center">
            <span className="text-[10px] tracking-[0.22em] text-[#26211c]">帯上 約7cm</span>
          </div>
        )}
      </div>
      <span className="absolute left-2.5 top-2 border border-[#26211c]/30 bg-[#fbf8f1]/95 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#26211c]">
        {item.englishLabel}
      </span>
    </div>
  );
}

const DEFAULT_SPECIMEN_COLOR: TraditionalColor =
  TRADITIONAL_COLORS.find((c) => c.id === 'aiiro') ?? TRADITIONAL_COLORS[0];

const DEFAULT_BASE_COLOR: TraditionalColor =
  TRADITIONAL_COLORS.find((c) => c.id === 'kinari') ?? TRADITIONAL_COLORS[0];

export default function HomePage() {
  const [heroPatternId, setHeroPatternId] = useState<GeometricPatternId>('shippo');
  const [selectedColor, setSelectedColor] = useState<TraditionalColor>(DEFAULT_SPECIMEN_COLOR);
  const [specimenBaseHex, setSpecimenBaseHex] = useState<string>(DEFAULT_BASE_COLOR.hex);
  const [category, setCategory] = useState<ColorCategoryId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<'hex' | 'label' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const heroOutput = useMemo(() => {
    const cfg = PATTERN_PREVIEW_SIZES[heroPatternId];
    return buildGeometricPatternOutput({
      patternId: heroPatternId,
      bgColor: specimenBaseHex,
      patternColor: selectedColor.hex,
      primaryMm: cfg.p,
      secondaryMm: cfg.s,
    });
  }, [heroPatternId, specimenBaseHex, selectedColor.hex]);

  const trimmedQuery = query.trim().toLowerCase();

  const filteredColors = useMemo(() => {
    return TRADITIONAL_COLORS.filter((color) => {
      if (trimmedQuery) {
        return (
          color.name.toLowerCase().includes(trimmedQuery) ||
          color.yomi.toLowerCase().includes(trimmedQuery) ||
          color.code.includes(trimmedQuery) ||
          color.hex.toLowerCase().includes(trimmedQuery) ||
          color.id.toLowerCase().includes(trimmedQuery)
        );
      }
      if (category === 'all') return true;
      return color.category === category;
    });
  }, [category, trimmedQuery]);

  const handleCopy = async (kind: 'hex' | 'label') => {
    const text =
      kind === 'hex'
        ? selectedColor.hex.toUpperCase()
        : `#${selectedColor.code} ${selectedColor.name}（${selectedColor.yomi}） ${selectedColor.hex.toUpperCase()}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
    } catch {
      setCopiedKey(null);
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  const handleSwapSpecimen = () => {
    const prevBase = specimenBaseHex;
    setSpecimenBaseHex(selectedColor.hex);
    const matching = TRADITIONAL_COLORS.find(
      (c) => c.hex.toLowerCase() === prevBase.toLowerCase()
    );
    if (matching) {
      setSelectedColor(matching);
    }
  };

  const baseColorMeta = useMemo(
    () =>
      TRADITIONAL_COLORS.find(
        (c) => c.hex.toLowerCase() === specimenBaseHex.toLowerCase()
      ),
    [specimenBaseHex]
  );

  return (
    <div className="min-h-screen bg-[#f6f1e6] text-[#26211c]">
      <LabHeader subtitle="日本の伝統色114色 × 6種の幾何学パターン" />

      <main className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 sm:py-12">
        {/* ヒーローセクション */}
        <section className="grid gap-8 border-b border-[#c9beaa] pb-10 lg:grid-cols-[minmax(0,1fr)_430px] lg:items-center">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] tracking-[0.18em] text-[#6b6157]">
              <span className="border border-[#8b1e2a] px-2 py-0.5 font-semibold text-[#8b1e2a]">
                IRO-LAB
              </span>
              <span>伝統色 {TRADITIONAL_COLORS.length}色 × 幾何学 6柄 × 6アイテム</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-[0.16em] sm:text-4xl">
                色の実験室
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#6b6157]">
                日本の伝統色114色と、市松・縦縞・横縞・格子・水玉・七宝の6種をミリ単位で組み合わせるゴフクヤサンのカスタムシミュレーターです。着物・帯から草履・半襟・帯揚げまで、1点制作の色遊びをそのまま試せます。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/kimono?item=kimono"
                className="border border-[#8b1e2a] bg-[#8b1e2a] px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#fbf8f1] transition-colors hover:bg-[#6f1620]"
              >
                着物・帯を設計する →
              </Link>
              <a
                href="#color-archive"
                className="border border-[#26211c] bg-[#fbf8f1] px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#26211c] transition-colors hover:bg-[#26211c] hover:text-[#f6f1e6]"
              >
                114色標本を見る
              </a>
            </div>
          </div>

          {/* ライブ標本カード */}
          <div className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-4 shadow-sm">
            <div className="flex items-center justify-between text-[11px] text-[#6b6157]">
              <span className="font-semibold tracking-[0.14em] text-[#26211c]">
                ライブ配色テスト
              </span>
              <button
                type="button"
                onClick={handleSwapSpecimen}
                className="border border-[#c9beaa] bg-[#f6f1e6] px-2 py-0.5 text-[10px] tracking-wider text-[#26211c] hover:border-[#26211c]"
              >
                ⇄ 地色・柄色を入替
              </button>
            </div>

            <div
              className="h-44 w-full border border-[#26211c]/25 transition-colors"
              style={{
                backgroundColor: specimenBaseHex,
                backgroundImage: `url("${heroOutput.svgDataUrl}")`,
                backgroundRepeat: 'repeat',
                backgroundPosition: 'center center',
                backgroundSize: `${PATTERN_PREVIEW_SIZES[heroPatternId].sizePx * 1.4}px ${PATTERN_PREVIEW_SIZES[heroPatternId].sizePx * 1.4}px`,
              }}
            />

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {GEOMETRIC_PATTERNS.map((pattern) => {
                const active = heroPatternId === pattern.id;
                return (
                  <button
                    key={pattern.id}
                    type="button"
                    onClick={() => setHeroPatternId(pattern.id)}
                    className={`border py-1 text-[11px] transition-colors ${
                      active
                        ? 'border-[#26211c] bg-[#26211c] font-semibold text-[#f6f1e6]'
                        : 'border-[#c9beaa] bg-[#f6f1e6] text-[#6b6157] hover:border-[#26211c] hover:text-[#26211c]'
                    }`}
                  >
                    {pattern.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#c9beaa]/60 pt-2.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-4 w-4 border ${
                    isLightColor(specimenBaseHex) ? 'border-[#b5a892]' : 'border-black/20'
                  }`}
                  style={{ backgroundColor: specimenBaseHex }}
                />
                <span className="text-[#6b6157]">
                  地：{baseColorMeta ? baseColorMeta.name : specimenBaseHex.toUpperCase()}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-4 w-4 border ${
                    isLightColor(selectedColor.hex) ? 'border-[#b5a892]' : 'border-black/20'
                  }`}
                  style={{ backgroundColor: selectedColor.hex }}
                />
                <span className="font-semibold text-[#26211c]">
                  柄：{selectedColor.name}（#{selectedColor.code}）
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 6アイテム入口 */}
        <section className="space-y-5">
          <div className="flex flex-col gap-1 border-b border-[#c9beaa]/70 pb-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] tracking-[0.18em] text-[#8b1e2a]">
                SIMULATORS
              </p>
              <h2 className="text-xl font-semibold tracking-[0.14em]">
                6つのアイテムから始める
              </h2>
            </div>
            <p className="text-xs text-[#6b6157]">
              それぞれ実寸比率のプレビューと工房送信機能に対応しています。
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {LAB_ITEMS.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="group flex flex-col border border-[#c9beaa] bg-[#fbf8f1] transition-colors hover:border-[#26211c]"
              >
                <ItemCardSwatch item={item} />
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold tracking-[0.12em] group-hover:text-[#8b1e2a]">
                        {item.label}
                      </h3>
                      <span className="text-[11px] text-[#6b6157]">
                        {item.sizeNote}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#6b6157]">
                      {item.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#c9beaa]/60 pt-2.5 text-xs font-medium tracking-wider text-[#26211c] group-hover:text-[#8b1e2a]">
                    <span>シミュレーターを開く</span>
                    <span aria-hidden="true">→</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 114色 標本棚 */}
        <section id="color-archive" className="scroll-mt-32 space-y-5">
          <div className="flex flex-col gap-2 border-b border-[#c9beaa] pb-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] tracking-[0.18em] text-[#8b1e2a]">
                COLOR ARCHIVE
              </p>
              <h2 className="text-xl font-semibold tracking-[0.14em]">
                日本の伝統色 {TRADITIONAL_COLORS.length}色 標本棚
              </h2>
            </div>
            <p className="text-xs text-[#6b6157]">
              色チップを選ぶと、上のライブ配色テストと下の標本カードへ反映されます。
            </p>
          </div>

          {/* 選択中カラー標本カード */}
          <div className="grid gap-4 border border-[#c9beaa] bg-[#fbf8f1] p-4 sm:grid-cols-[128px_1fr_auto] sm:items-center">
            <div
              className={`h-24 w-full border sm:h-24 sm:w-32 ${
                isLightColor(selectedColor.hex) ? 'border-[#b5a892]' : 'border-black/20'
              }`}
              style={{ backgroundColor: selectedColor.hex }}
            />

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="font-mono text-xs text-[#8b1e2a]">
                  #{selectedColor.code}
                </span>
                <h3 className="text-xl font-semibold tracking-[0.12em]">
                  {selectedColor.name}
                </h3>
                <span className="text-xs text-[#6b6157]">
                  {selectedColor.yomi}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#6b6157]">
                <span>HEX: {selectedColor.hex.toUpperCase()}</span>
                <span>{hexToRgbString(selectedColor.hex)}</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopy('hex')}
                  className="border border-[#c9beaa] bg-[#f6f1e6] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] hover:border-[#26211c]"
                >
                  {copiedKey === 'hex' ? 'HEXをコピーしました' : 'HEXをコピー'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('label')}
                  className="border border-[#c9beaa] bg-[#f6f1e6] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] hover:border-[#26211c]"
                >
                  {copiedKey === 'label' ? '色情報をコピーしました' : '色名＋番号をコピー'}
                </button>
                <button
                  type="button"
                  onClick={() => setSpecimenBaseHex(selectedColor.hex)}
                  className="border border-[#c9beaa] bg-[#f6f1e6] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] hover:border-[#8b1e2a] hover:text-[#8b1e2a]"
                >
                  この色を地色にセット
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 sm:flex-col sm:items-stretch">
              <Link
                href="/kimono?item=kimono"
                className="border border-[#26211c] bg-[#26211c] px-3 py-1.5 text-center text-[11px] tracking-wider text-[#f6f1e6] hover:border-[#8b1e2a] hover:bg-[#8b1e2a]"
              >
                着物・帯で試す
              </Link>
              <Link
                href="/zori"
                className="border border-[#c9beaa] bg-[#f6f1e6] px-3 py-1.5 text-center text-[11px] tracking-wider text-[#26211c] hover:border-[#26211c]"
              >
                草履で試す
              </Link>
              <Link
                href="/haneri"
                className="border border-[#c9beaa] bg-[#f6f1e6] px-3 py-1.5 text-center text-[11px] tracking-wider text-[#26211c] hover:border-[#26211c]"
              >
                半襟で試す
              </Link>
              <Link
                href="/obiage"
                className="border border-[#c9beaa] bg-[#f6f1e6] px-3 py-1.5 text-center text-[11px] tracking-wider text-[#26211c] hover:border-[#26211c]"
              >
                帯揚げで試す
              </Link>
            </div>
          </div>

          {/* 絞り込み・検索 */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setQuery('');
                }}
                className={`border px-3 py-1 text-xs transition-colors ${
                  !trimmedQuery && category === 'all'
                    ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                    : 'border-[#c9beaa] bg-[#fbf8f1] text-[#6b6157] hover:border-[#26211c] hover:text-[#26211c]'
                }`}
              >
                全{TRADITIONAL_COLORS.length}色
              </button>
              {COLOR_CATEGORIES.map((cat) => {
                const active = !trimmedQuery && category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      setQuery('');
                    }}
                    className={`border px-3 py-1 text-xs transition-colors ${
                      active
                        ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                        : 'border-[#c9beaa] bg-[#fbf8f1] text-[#6b6157] hover:border-[#26211c] hover:text-[#26211c]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="色名・よみ・番号・HEXで検索"
                className="w-full border border-[#c9beaa] bg-[#fbf8f1] px-3 py-1.5 pr-8 text-xs text-[#26211c] placeholder:text-[#6b6157]/70 focus:border-[#26211c] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="検索をクリア"
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-xs text-[#6b6157] hover:text-[#26211c]"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* 色チップ棚 */}
          {filteredColors.length > 0 ? (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
              {filteredColors.map((color) => {
                const isSelected = color.id === selectedColor.id;
                const isLight = isLightColor(color.hex);
                return (
                  <button
                    key={color.id}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    aria-pressed={isSelected}
                    className={`group flex flex-col border bg-[#fbf8f1] text-left transition-colors ${
                      isSelected
                        ? 'border-[#8b1e2a] ring-2 ring-[#8b1e2a] ring-offset-1 ring-offset-[#f6f1e6]'
                        : 'border-[#c9beaa] hover:border-[#26211c]'
                    }`}
                  >
                    <span
                      className={`block h-14 w-full border-b ${
                        isLight ? 'border-[#c9beaa]' : 'border-black/10'
                      }`}
                      style={{ backgroundColor: color.hex }}
                    />
                    <span className="space-y-0.5 p-1.5">
                      <span className="block font-mono text-[9px] leading-none text-[#6b6157]">
                        #{color.code}
                      </span>
                      <span className="block truncate text-[11px] font-semibold leading-tight text-[#26211c]">
                        {color.name}
                      </span>
                      <span className="block truncate text-[9px] leading-tight text-[#6b6157]">
                        {color.yomi}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="border border-dashed border-[#c9beaa] bg-[#fbf8f1] py-8 text-center text-xs text-[#6b6157]">
              「{query}」に一致する伝統色が見つかりませんでした。
            </div>
          )}
        </section>
      </main>

      <footer className="mt-10 border-t border-[#c9beaa] bg-[#fbf8f1]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-[#6b6157] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <span className="font-semibold tracking-[0.16em] text-[#26211c]">
              色の実験室
            </span>
            <span className="ml-2">｜ゴフクヤサン</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/kimono" className="hover:text-[#26211c]">
              着物・帯
            </Link>
            <Link href="/zori" className="hover:text-[#26211c]">
              草履
            </Link>
            <Link href="/haneri" className="hover:text-[#26211c]">
              半襟
            </Link>
            <Link href="/obiage" className="hover:text-[#26211c]">
              帯揚げ
            </Link>
            <a
              href="https://store.gofukuyasan.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#26211c]"
            >
              オンラインストア ↗
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

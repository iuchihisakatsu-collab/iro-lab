'use client';

import React, { useMemo, useState } from 'react';
import ColorPalettePicker from './ColorPalettePicker';
import {
  TRADITIONAL_COLORS,
  getColorByHex,
  isLightColor,
} from '../lib/colors';

export type GeometricPatternId =
  | 'ichimatsu'
  | 'stripe_v'
  | 'stripe_h'
  | 'grid'
  | 'polkadot'
  | 'shippo'
  | 'chidori';

export interface GeometricDesignState {
  patternId: GeometricPatternId;
  bgColor: string;
  patternColor: string;
  primaryMm: number;
  secondaryMm: number;
}

export interface GeometricPatternMeta {
  id: GeometricPatternId;
  label: string;
  subLabel: string;
  primaryLabel: string;
  primaryMin: number;
  primaryMax: number;
  primaryStep: number;
  primaryDefault: number;
  secondaryLabel?: string;
  secondaryMin?: number;
  secondaryMax?: number;
  secondaryStep?: number;
  secondaryDefault?: number;
}

export interface GeometricPatternOutput {
  patternId: GeometricPatternId;
  patternLabel: string;
  svgString: string;
  svgDataUrl: string;
  tileSizeMm: number;
  bgColor: string;
  patternColor: string;
  bgColorName: string;
  patternColorName: string;
  specSummary: string;
}

export const GEOMETRIC_PATTERNS: GeometricPatternMeta[] = [
  {
    id: 'ichimatsu',
    label: '市松',
    subLabel: 'Ichimatsu',
    primaryLabel: 'マス幅',
    primaryMin: 4,
    primaryMax: 100,
    primaryStep: 1,
    primaryDefault: 20,
  },
  {
    id: 'stripe_v',
    label: '縦縞',
    subLabel: 'Vertical Stripe',
    primaryLabel: '縞幅',
    primaryMin: 1,
    primaryMax: 80,
    primaryStep: 1,
    primaryDefault: 12,
    secondaryLabel: '間隔',
    secondaryMin: 1,
    secondaryMax: 80,
    secondaryStep: 1,
    secondaryDefault: 12,
  },
  {
    id: 'stripe_h',
    label: '横縞',
    subLabel: 'Border',
    primaryLabel: '縞幅',
    primaryMin: 1,
    primaryMax: 80,
    primaryStep: 1,
    primaryDefault: 12,
    secondaryLabel: '間隔',
    secondaryMin: 1,
    secondaryMax: 80,
    secondaryStep: 1,
    secondaryDefault: 12,
  },
  {
    id: 'grid',
    label: '格子',
    subLabel: 'Grid',
    primaryLabel: '線幅',
    primaryMin: 1,
    primaryMax: 40,
    primaryStep: 1,
    primaryDefault: 6,
    secondaryLabel: 'マス間隔',
    secondaryMin: 4,
    secondaryMax: 80,
    secondaryStep: 1,
    secondaryDefault: 24,
  },
  {
    id: 'polkadot',
    label: '水玉',
    subLabel: 'Polka Dot',
    primaryLabel: '玉の直径',
    primaryMin: 2,
    primaryMax: 80,
    primaryStep: 1,
    primaryDefault: 14,
    secondaryLabel: '玉の間隔',
    secondaryMin: 2,
    secondaryMax: 80,
    secondaryStep: 1,
    secondaryDefault: 16,
  },
  {
    id: 'shippo',
    label: '七宝',
    subLabel: 'Shippo',
    primaryLabel: '輪の径',
    primaryMin: 14,
    primaryMax: 100,
    primaryStep: 2,
    primaryDefault: 36,
    secondaryLabel: '線幅',
    secondaryMin: 1,
    secondaryMax: 10,
    secondaryStep: 0.5,
    secondaryDefault: 2,
  },
  {
    id: 'chidori',
    label: '千鳥格子',
    subLabel: 'Houndstooth',
    primaryLabel: '1リピート幅',
    primaryMin: 8,
    primaryMax: 120,
    primaryStep: 4,
    primaryDefault: 24,
  },
];

export const DEFAULT_GEOMETRIC_DESIGN: GeometricDesignState = {
  patternId: 'ichimatsu',
  bgColor: '#f2eada', // 生成り
  patternColor: '#223a70', // 紺色
  primaryMm: 20,
  secondaryMm: 20,
};

function sanitizeHex(value: string, fallback: string): string {
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function encodeSvgDataUrl(svg: string): string {
  const encoded = encodeURIComponent(svg)
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

export function getPatternMeta(patternId: GeometricPatternId): GeometricPatternMeta {
  return (
    GEOMETRIC_PATTERNS.find((pattern) => pattern.id === patternId) ||
    GEOMETRIC_PATTERNS[0]
  );
}

/**
 * 1px = 1mm の正方形シームレスSVGタイルを生成する
 */
export function buildGeometricPatternOutput(
  state: GeometricDesignState
): GeometricPatternOutput {
  const meta = getPatternMeta(state.patternId);
  const bg = sanitizeHex(state.bgColor, '#f2eada');
  const fg = sanitizeHex(state.patternColor, '#223a70');

  let tileSizeMm = 40;
  let body = '';
  let sizeDesc = '';

  switch (state.patternId) {
    case 'ichimatsu': {
      const p = Math.max(2, Math.round(state.primaryMm));
      tileSizeMm = p * 2;
      body =
        `<rect x="0" y="0" width="${p}" height="${p}" fill="${fg}" />` +
        `<rect x="${p}" y="${p}" width="${p}" height="${p}" fill="${fg}" />`;
      sizeDesc = `マス ${p}mm / 1リピート ${tileSizeMm}mm`;
      break;
    }
    case 'stripe_v': {
      const p = Math.max(1, Math.round(state.primaryMm));
      const s = Math.max(1, Math.round(state.secondaryMm));
      tileSizeMm = p + s;
      body = `<rect x="0" y="-1" width="${p}" height="${tileSizeMm + 2}" fill="${fg}" />`;
      sizeDesc = `縞幅 ${p}mm・間隔 ${s}mm / 1リピート ${tileSizeMm}mm`;
      break;
    }
    case 'stripe_h': {
      const p = Math.max(1, Math.round(state.primaryMm));
      const s = Math.max(1, Math.round(state.secondaryMm));
      tileSizeMm = p + s;
      body = `<rect x="-1" y="0" width="${tileSizeMm + 2}" height="${p}" fill="${fg}" />`;
      sizeDesc = `縞幅 ${p}mm・間隔 ${s}mm / 1リピート ${tileSizeMm}mm`;
      break;
    }
    case 'grid': {
      const p = Math.max(1, Math.round(state.primaryMm));
      const s = Math.max(1, Math.round(state.secondaryMm));
      tileSizeMm = p + s;
      body =
        `<rect x="0" y="-1" width="${p}" height="${tileSizeMm + 2}" fill="${fg}" />` +
        `<rect x="-1" y="0" width="${tileSizeMm + 2}" height="${p}" fill="${fg}" />`;
      sizeDesc = `線幅 ${p}mm・間隔 ${s}mm / 1リピート ${tileSizeMm}mm`;
      break;
    }
    case 'polkadot': {
      const p = Math.max(2, Math.round(state.primaryMm));
      const s = Math.max(2, Math.round(state.secondaryMm));
      const r = p / 2;
      tileSizeMm = Math.max(4, Math.round((p + s) * Math.SQRT2));
      const half = tileSizeMm / 2;
      body =
        `<circle cx="${half}" cy="${half}" r="${r}" fill="${fg}" />` +
        `<circle cx="0" cy="0" r="${r}" fill="${fg}" />` +
        `<circle cx="${tileSizeMm}" cy="0" r="${r}" fill="${fg}" />` +
        `<circle cx="0" cy="${tileSizeMm}" r="${r}" fill="${fg}" />` +
        `<circle cx="${tileSizeMm}" cy="${tileSizeMm}" r="${r}" fill="${fg}" />`;
      sizeDesc = `直径 ${p}mm・間隔 ${s}mm / 1リピート ${tileSizeMm}mm`;
      break;
    }
    case 'shippo': {
      const p = Math.max(12, Math.round(state.primaryMm));
      const sw = Math.max(0.5, Math.round(state.secondaryMm * 2) / 2);
      const r = p / 2;
      tileSizeMm = p;
      body =
        `<circle cx="${r}" cy="${r}" r="${r}" fill="none" stroke="${fg}" stroke-width="${sw}" />` +
        `<circle cx="0" cy="0" r="${r}" fill="none" stroke="${fg}" stroke-width="${sw}" />` +
        `<circle cx="${p}" cy="0" r="${r}" fill="none" stroke="${fg}" stroke-width="${sw}" />` +
        `<circle cx="0" cy="${p}" r="${r}" fill="none" stroke="${fg}" stroke-width="${sw}" />` +
        `<circle cx="${p}" cy="${p}" r="${r}" fill="none" stroke="${fg}" stroke-width="${sw}" />`;
      sizeDesc = `輪の径 ${p}mm・線幅 ${sw}mm`;
      break;
    }
    case 'chidori': {
      const p = Math.max(8, Math.round(state.primaryMm));
      tileSizeMm = p;
      const u = p / 4;
      body =
        `<polygon points="0,0 ${u * 3},0 ${u * 2},${u} ${u * 2},${u * 2} ${u},${u * 2} 0,${u * 3}" fill="${fg}" />` +
        `<polygon points="${u * 4},0 ${u * 4},${u} ${u * 3},${u * 2} ${u * 2},${u * 2}" fill="${fg}" />` +
        `<polygon points="${u * 2},${u * 2} ${u * 2},${u * 3} ${u},${u * 4} 0,${u * 4}" fill="${fg}" />`;
      sizeDesc = `1リピート ${tileSizeMm}mm`;
      break;
    }
  }

  const svgString =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${tileSizeMm}" height="${tileSizeMm}" viewBox="0 0 ${tileSizeMm} ${tileSizeMm}">` +
    `<rect x="-1" y="-1" width="${tileSizeMm + 2}" height="${tileSizeMm + 2}" fill="${bg}" />` +
    body +
    `</svg>`;

  const bgColorObj = getColorByHex(bg);
  const fgColorObj = getColorByHex(fg);
  const bgColorName = bgColorObj
    ? `${bgColorObj.name} (#${bgColorObj.code})`
    : bg.toUpperCase();
  const patternColorName = fgColorObj
    ? `${fgColorObj.name} (#${fgColorObj.code})`
    : fg.toUpperCase();

  const specSummary = [
    `柄: ${meta.label}（${sizeDesc}）`,
    `地色: ${bgColorName} ${bg.toUpperCase()}`,
    `柄色: ${patternColorName} ${fg.toUpperCase()}`,
  ].join('\n');

  return {
    patternId: state.patternId,
    patternLabel: meta.label,
    svgString,
    svgDataUrl: encodeSvgDataUrl(svgString),
    tileSizeMm,
    bgColor: bg,
    patternColor: fg,
    bgColorName: bgColorObj ? bgColorObj.name : bg.toUpperCase(),
    patternColorName: fgColorObj ? fgColorObj.name : fg.toUpperCase(),
    specSummary,
  };
}

function PatternThumbnail({
  patternId,
  bgColor,
  patternColor,
}: {
  patternId: GeometricPatternId;
  bgColor: string;
  patternColor: string;
}) {
  const thumbUrl = useMemo(() => {
    const thumbSizes: Record<GeometricPatternId, { p: number; s: number }> = {
      ichimatsu: { p: 12, s: 12 },
      stripe_v: { p: 6, s: 6 },
      stripe_h: { p: 6, s: 6 },
      grid: { p: 3, s: 10 },
      polkadot: { p: 7, s: 9 },
      shippo: { p: 20, s: 2 },
      chidori: { p: 16, s: 16 },
    };
    const cfg = thumbSizes[patternId];
    return buildGeometricPatternOutput({
      patternId,
      bgColor,
      patternColor,
      primaryMm: cfg.p,
      secondaryMm: cfg.s,
    }).svgDataUrl;
  }, [patternId, bgColor, patternColor]);

  return (
    <span
      aria-hidden="true"
      className="block h-10 w-full border border-[#26211c]/20"
      style={{
        backgroundColor: bgColor,
        backgroundImage: `url("${thumbUrl}")`,
        backgroundRepeat: 'repeat',
        backgroundSize: patternId === 'shippo' ? '22px 22px' : '16px 16px',
      }}
    />
  );
}

export interface GeometricDesignerPanelProps {
  value: GeometricDesignState;
  onChange: (next: GeometricDesignState) => void;
  heading?: string;
  showRandomize?: boolean;
  colorPickerMaxHeightClass?: string;
}

export default function GeometricDesignerPanel({
  value,
  onChange,
  heading = '柄と配色',
  showRandomize = true,
  colorPickerMaxHeightClass = 'max-h-52',
}: GeometricDesignerPanelProps) {
  const [activeColorSlot, setActiveColorSlot] = useState<'bg' | 'pattern'>('pattern');

  const meta = useMemo(() => getPatternMeta(value.patternId), [value.patternId]);
  const output = useMemo(() => buildGeometricPatternOutput(value), [value]);

  const handleSelectPattern = (patternId: GeometricPatternId) => {
    const nextMeta = getPatternMeta(patternId);
    onChange({
      ...value,
      patternId,
      primaryMm: nextMeta.primaryDefault,
      secondaryMm: nextMeta.secondaryDefault ?? value.secondaryMm,
    });
  };

  const handleSwapColors = () => {
    onChange({
      ...value,
      bgColor: value.patternColor,
      patternColor: value.bgColor,
    });
  };

  const handleRandomizeColors = () => {
    const total = TRADITIONAL_COLORS.length;
    if (total < 2) return;
    const bgIdx = Math.floor(Math.random() * total);
    let fgIdx = Math.floor(Math.random() * total);
    let guard = 0;
    while (fgIdx === bgIdx && guard < 10) {
      fgIdx = Math.floor(Math.random() * total);
      guard += 1;
    }
    onChange({
      ...value,
      bgColor: TRADITIONAL_COLORS[bgIdx].hex,
      patternColor: TRADITIONAL_COLORS[fgIdx].hex,
    });
  };

  const clampedPrimary = Math.min(
    meta.primaryMax,
    Math.max(meta.primaryMin, value.primaryMm)
  );
  const clampedSecondary =
    meta.secondaryMin !== undefined && meta.secondaryMax !== undefined
      ? Math.min(meta.secondaryMax, Math.max(meta.secondaryMin, value.secondaryMm))
      : value.secondaryMm;

  return (
    <div className="space-y-4">
      {/* 1. パターン選択 */}
      <section className="space-y-2 border border-[#c9beaa] bg-[#fbf8f1] p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
            {heading}（{GEOMETRIC_PATTERNS.length}種）
          </h3>
          <span className="text-[10px] tracking-wider text-[#6b6157]">
            1リピート：{output.tileSizeMm}mm 角
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {GEOMETRIC_PATTERNS.map((pattern) => {
            const isSelected = pattern.id === value.patternId;
            return (
              <button
                key={pattern.id}
                type="button"
                onClick={() => handleSelectPattern(pattern.id)}
                aria-pressed={isSelected}
                className={`space-y-1.5 border p-1.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[#8b1e2a] bg-[#f6f1e6] ring-1 ring-[#8b1e2a]'
                    : 'border-[#c9beaa] bg-[#fbf8f1] hover:border-[#26211c]'
                }`}
              >
                <PatternThumbnail
                  patternId={pattern.id}
                  bgColor={value.bgColor}
                  patternColor={value.patternColor}
                />
                <div className="flex items-baseline justify-between gap-1 px-0.5">
                  <span
                    className={`text-xs font-semibold ${
                      isSelected ? 'text-[#8b1e2a]' : 'text-[#26211c]'
                    }`}
                  >
                    {pattern.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. サイズ調整（mm） */}
      <section className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
            寸法調整（mm）
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                primaryMm: meta.primaryDefault,
                secondaryMm: meta.secondaryDefault ?? value.secondaryMm,
              })
            }
            className="text-[10px] tracking-wider text-[#6b6157] underline underline-offset-2 hover:text-[#26211c]"
          >
            標準サイズに戻す
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor={`primary-mm-${value.patternId}`}
              className="text-[#26211c]"
            >
              {meta.primaryLabel}
            </label>
            <span className="font-mono text-xs font-semibold text-[#8b1e2a]">
              {clampedPrimary} mm
            </span>
          </div>
          <input
            id={`primary-mm-${value.patternId}`}
            type="range"
            min={meta.primaryMin}
            max={meta.primaryMax}
            step={meta.primaryStep}
            value={clampedPrimary}
            onChange={(e) =>
              onChange({ ...value, primaryMm: Number(e.target.value) })
            }
            className="w-full accent-[#8b1e2a]"
          />
          <div className="flex justify-between text-[10px] text-[#6b6157]">
            <span>{meta.primaryMin}mm</span>
            <span>{meta.primaryMax}mm</span>
          </div>
        </div>

        {meta.secondaryLabel &&
          meta.secondaryMin !== undefined &&
          meta.secondaryMax !== undefined && (
            <div className="space-y-1.5 border-t border-[#c9beaa]/50 pt-2.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`secondary-mm-${value.patternId}`}
                  className="text-[#26211c]"
                >
                  {meta.secondaryLabel}
                </label>
                <span className="font-mono text-xs font-semibold text-[#8b1e2a]">
                  {clampedSecondary} mm
                </span>
              </div>
              <input
                id={`secondary-mm-${value.patternId}`}
                type="range"
                min={meta.secondaryMin}
                max={meta.secondaryMax}
                step={meta.secondaryStep ?? 1}
                value={clampedSecondary}
                onChange={(e) =>
                  onChange({ ...value, secondaryMm: Number(e.target.value) })
                }
                className="w-full accent-[#8b1e2a]"
              />
              <div className="flex justify-between text-[10px] text-[#6b6157]">
                <span>{meta.secondaryMin}mm</span>
                <span>{meta.secondaryMax}mm</span>
              </div>
            </div>
          )}
      </section>

      {/* 3. 地色・柄色の選択 */}
      <section className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveColorSlot('bg')}
            className={`flex items-center gap-2 border p-2 text-left transition-colors ${
              activeColorSlot === 'bg'
                ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                : 'border-[#c9beaa] bg-[#fbf8f1] text-[#26211c] hover:border-[#26211c]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-6 w-6 shrink-0 border ${
                isLightColor(value.bgColor)
                  ? 'border-[#b5a892]'
                  : 'border-white/30'
              }`}
              style={{ backgroundColor: value.bgColor }}
            />
            <span className="min-w-0 leading-tight">
              <span className="block text-[10px] opacity-80">地色（ベース）</span>
              <span className="block truncate text-xs font-semibold">
                {output.bgColorName}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveColorSlot('pattern')}
            className={`flex items-center gap-2 border p-2 text-left transition-colors ${
              activeColorSlot === 'pattern'
                ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                : 'border-[#c9beaa] bg-[#fbf8f1] text-[#26211c] hover:border-[#26211c]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-6 w-6 shrink-0 border ${
                isLightColor(value.patternColor)
                  ? 'border-[#b5a892]'
                  : 'border-white/30'
              }`}
              style={{ backgroundColor: value.patternColor }}
            />
            <span className="min-w-0 leading-tight">
              <span className="block text-[10px] opacity-80">柄色（模様）</span>
              <span className="block truncate text-xs font-semibold">
                {output.patternColorName}
              </span>
            </span>
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSwapColors}
            className="flex-1 border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1.5 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#26211c] hover:bg-[#ede5d4]"
          >
            ⇄ 地色・柄色を入れ替え
          </button>
          {showRandomize && (
            <button
              type="button"
              onClick={handleRandomizeColors}
              className="flex-1 border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1.5 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#8b1e2a] hover:text-[#8b1e2a]"
            >
              おまかせ配色
            </button>
          )}
        </div>

        <ColorPalettePicker
          label={activeColorSlot === 'bg' ? '地色を選択' : '柄色を選択'}
          value={activeColorSlot === 'bg' ? value.bgColor : value.patternColor}
          onChange={(hex) => {
            if (activeColorSlot === 'bg') {
              onChange({ ...value, bgColor: hex });
            } else {
              onChange({ ...value, patternColor: hex });
            }
          }}
          compact
          maxHeightClass={colorPickerMaxHeightClass}
          showCustomColor
        />
      </section>
    </div>
  );
}

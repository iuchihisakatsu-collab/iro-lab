'use client';

import React, { useMemo, useState } from 'react';
import {
  COLOR_CATEGORIES,
  ColorCategoryId,
  TRADITIONAL_COLORS,
  TraditionalColor,
  getColorByHex,
  isLightColor,
} from '../lib/colors';

export interface ColorPalettePickerProps {
  label?: string;
  value: string;
  onChange: (hex: string, color?: TraditionalColor) => void;
  presets?: TraditionalColor[];
  presetsLabel?: string;
  defaultCategory?: ColorCategoryId | 'all';
  compact?: boolean;
  maxHeightClass?: string;
  showSearch?: boolean;
  showCustomColor?: boolean;
}

export default function ColorPalettePicker({
  label,
  value,
  onChange,
  presets,
  presetsLabel = '定番色',
  defaultCategory = 'all',
  compact = false,
  maxHeightClass = 'max-h-56',
  showSearch = true,
  showCustomColor = false,
}: ColorPalettePickerProps) {
  const [category, setCategory] = useState<ColorCategoryId | 'all'>(defaultCategory);
  const [query, setQuery] = useState('');

  const normalizedValue = value.trim().toLowerCase();
  const selectedColor = useMemo(() => getColorByHex(value), [value]);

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

  const renderSwatch = (color: TraditionalColor, isPreset = false) => {
    const isSelected = color.hex.toLowerCase() === normalizedValue;
    const isLight = isLightColor(color.hex);

    return (
      <button
        key={isPreset ? `preset-${color.id}` : color.id}
        type="button"
        onClick={() => onChange(color.hex, color)}
        title={`${color.code} ${color.name}（${color.yomi}） ${color.hex.toUpperCase()}`}
        aria-label={`${color.name} ${color.hex}`}
        aria-pressed={isSelected}
        className={`group relative flex aspect-square w-full items-center justify-center border transition-transform hover:z-10 hover:scale-105 focus:z-10 focus:outline-none focus:ring-2 focus:ring-[#8b1e2a] ${
          isSelected
            ? 'z-10 border-[#26211c] ring-2 ring-[#8b1e2a] ring-offset-1 ring-offset-[#fbf8f1]'
            : isLight
              ? 'border-[#b5a892]'
              : 'border-black/15'
        }`}
        style={{ backgroundColor: color.hex }}
      >
        {isSelected && (
          <svg
            viewBox="0 0 16 16"
            className={`h-3.5 w-3.5 ${isLight ? 'text-[#26211c]' : 'text-[#fbf8f1]'}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="square"
            aria-hidden="true"
          >
            <path d="M3 8.5L6.5 12L13 4.5" />
          </svg>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-2.5 border border-[#c9beaa] bg-[#fbf8f1] p-3">
      {/* 現在の選択色 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`h-8 w-8 shrink-0 border ${
              isLightColor(value) ? 'border-[#b5a892]' : 'border-black/20'
            }`}
            style={{ backgroundColor: value }}
          />
          <div className="min-w-0">
            {label && (
              <div className="text-[11px] font-medium tracking-wider text-[#6b6157]">
                {label}
              </div>
            )}
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-tight">
              <span className="truncate text-sm font-semibold text-[#26211c]">
                {selectedColor ? selectedColor.name : 'カスタム色'}
              </span>
              {selectedColor && (
                <span className="text-[10px] text-[#6b6157]">
                  #{selectedColor.code} / {selectedColor.yomi}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#6b6157]">
            {value}
          </span>
          {showCustomColor && (
            <label
              title="任意のHEX色を選ぶ"
              className="relative flex h-6 w-6 cursor-pointer items-center justify-center border border-[#c9beaa] bg-[#f6f1e6] text-[10px] text-[#26211c] hover:border-[#26211c]"
            >
              <span>調</span>
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#26211c'}
                onChange={(e) => onChange(e.target.value, getColorByHex(e.target.value))}
                className="sr-only"
              />
            </label>
          )}
        </div>
      </div>

      {/* 定番ピックアップ（草履の鼻緒裏・ツボなど） */}
      {presets && presets.length > 0 && (
        <div className="space-y-1.5 border-t border-[#c9beaa]/60 pt-2">
          <div className="flex items-center justify-between text-[10px] tracking-wider text-[#6b6157]">
            <span>{presetsLabel}</span>
            <span>{presets.length}色</span>
          </div>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {presets.map((color) => renderSwatch(color, true))}
          </div>
        </div>
      )}

      {/* 検索 */}
      {showSearch && (
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="色名・よみ・番号・HEXで検索（例：藍 / 082）"
            className="w-full border border-[#c9beaa] bg-[#f6f1e6]/70 px-2.5 py-1.5 pr-7 text-xs text-[#26211c] placeholder:text-[#6b6157]/70 focus:border-[#26211c] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="検索をクリア"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1 text-xs text-[#6b6157] hover:text-[#26211c]"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* カテゴリ絞り込み */}
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => {
            setCategory('all');
            setQuery('');
          }}
          className={`border px-2 py-0.5 text-[11px] transition-colors ${
            !trimmedQuery && category === 'all'
              ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
              : 'border-[#c9beaa] bg-[#f6f1e6]/60 text-[#6b6157] hover:border-[#26211c] hover:text-[#26211c]'
          }`}
        >
          全{TRADITIONAL_COLORS.length}色
        </button>
        {COLOR_CATEGORIES.map((cat) => {
          const isActive = !trimmedQuery && category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                setQuery('');
              }}
              className={`border px-2 py-0.5 text-[11px] transition-colors ${
                isActive
                  ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                  : 'border-[#c9beaa] bg-[#f6f1e6]/60 text-[#6b6157] hover:border-[#26211c] hover:text-[#26211c]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* カラーチップ一覧 */}
      <div className={`overflow-y-auto pr-1 ${maxHeightClass}`}>
        {filteredColors.length > 0 ? (
          <div
            className={`grid gap-1.5 ${
              compact ? 'grid-cols-6 sm:grid-cols-8' : 'grid-cols-6 sm:grid-cols-9'
            }`}
          >
            {filteredColors.map((color) => renderSwatch(color))}
          </div>
        ) : (
          <div className="border border-dashed border-[#c9beaa] py-4 text-center text-xs text-[#6b6157]">
            「{query}」に一致する伝統色が見つかりませんでした。
          </div>
        )}
      </div>

      {/* 下部ステータス */}
      <div className="flex items-center justify-between border-t border-[#c9beaa]/50 pt-1.5 text-[10px] text-[#6b6157]">
        <span>
          {trimmedQuery
            ? `全色から検索結果：${filteredColors.length}色`
            : `${filteredColors.length}色表示中`}
        </span>
        {selectedColor && (
          <span className="truncate pl-2">
            選択中：{selectedColor.name}（{selectedColor.code}）
          </span>
        )}
      </div>
    </div>
  );
}

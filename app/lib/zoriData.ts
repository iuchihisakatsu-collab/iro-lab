// app/lib/zoriData.ts
import { TraditionalColor, getColorById } from './colors';

export interface ZoriDaiOption {
  id: string;
  code: string;
  name: string;
  image: string;
  swatchHex?: string;
}

export interface ZoriSizeOption {
  id: 'S' | 'M' | 'L' | 'LL';
  label: string;
  footRangeCm: string;
  daiLengthCm: string;
  priceDiffYen: number;
}

export const ZORI_BASE_IMAGES = {
  hanao: '/zori/hanao_base.png',
  ura: '/zori/ura_base.png',
  tsubo: '/zori/tsubo_base.png',
} as const;

// 実売の税込基本価格（例: 19800）が決まり次第、数値を入力
export const ZORI_BASE_PRICE_YEN: number | null = null;

// 正式な台カラー名・スウォッチ色は必要に応じて後から差し替え可
export const ZORI_DAI_OPTIONS: ZoriDaiOption[] = [
  { id: 'dai_01', code: '01', name: '台 01', image: '/zori/dai_01.png' },
  { id: 'dai_03', code: '03', name: '台 03', image: '/zori/dai_03.png' },
  { id: 'dai_04', code: '04', name: '台 04', image: '/zori/dai_04.png' },
  { id: 'dai_06', code: '06', name: '台 06', image: '/zori/dai_06.png' },
  { id: 'dai_07', code: '07', name: '台 07', image: '/zori/dai_07.png' },
  { id: 'dai_08', code: '08', name: '台 08', image: '/zori/dai_08.png' },
  { id: 'dai_09', code: '09', name: '台 09', image: '/zori/dai_09.png' },
  { id: 'dai_10', code: '10', name: '台 10', image: '/zori/dai_10.png' },
  { id: 'dai_12', code: '12', name: '台 12', image: '/zori/dai_12.png' },
  { id: 'dai_13', code: '13', name: '台 13', image: '/zori/dai_13.png' },
  { id: 'dai_16', code: '16', name: '台 16', image: '/zori/dai_16.png' },
  { id: 'dai_18', code: '18', name: '台 18', image: '/zori/dai_18.png' },
  { id: 'dai_25', code: '25', name: '台 25', image: '/zori/dai_25.png' },
  { id: 'dai_29', code: '29', name: '台 29', image: '/zori/dai_29.png' },
  { id: 'dai_31', code: '31', name: '台 31', image: '/zori/dai_31.png' },
];

// 実際の取り扱いサイズ・寸法・価格差に合わせて後から調整可
export const ZORI_SIZE_OPTIONS: ZoriSizeOption[] = [
  { id: 'S', label: 'S', footRangeCm: '21.5〜22.5cm 目安', daiLengthCm: '約22.5cm', priceDiffYen: 0 },
  { id: 'M', label: 'M', footRangeCm: '22.5〜23.5cm 目安', daiLengthCm: '約23.5cm', priceDiffYen: 0 },
  { id: 'L', label: 'L', footRangeCm: '23.5〜24.5cm 目安', daiLengthCm: '約24.5cm', priceDiffYen: 0 },
  { id: 'LL', label: 'LL', footRangeCm: '24.5〜25.5cm 目安', daiLengthCm: '約25.5cm', priceDiffYen: 0 },
];

// 鼻緒裏・ツボの定番ピックアップ（114色マスターから参照）
export const ZORI_URA_PRESET_IDS: string[] = [
  'shironeri',
  'kinari',
  'shikkoku',
  'sumi',
  'enji',
  'akane',
  'kon',
  'aiiro',
  'kogecha',
  'ebicha',
  'edomurasaki',
  'ginnezumi',
];

export const ZORI_TSUBO_PRESET_IDS: string[] = [
  'kurenai',
  'shinku',
  'enji',
  'shikkoku',
  'shironeri',
  'kiniro',
  'karashi',
  'kon',
  'asagi',
  'fukamidori',
  'edomurasaki',
  'tokiiro',
];

export function getZoriDaiById(id: string): ZoriDaiOption | undefined {
  return ZORI_DAI_OPTIONS.find((item) => item.id === id);
}

export function getZoriSizeById(id: string): ZoriSizeOption | undefined {
  return ZORI_SIZE_OPTIONS.find((item) => item.id === id);
}

export function resolveColorPresets(ids: string[]): TraditionalColor[] {
  return ids
    .map((id) => getColorById(id))
    .filter((color): color is TraditionalColor => Boolean(color));
}

import {
  generateCheckerSvg,
  generateDotSvg,
  generateGinghamSvg,
  generateGridSvg,
  generateStripeSvg,
} from '../utils/geometricPatterns';
import type { SharedPatternState } from './sharedPattern';

export type PrintItemId = 'obiage' | 'haneri' | 'hanao';
export type PrintStampPosition = 'bottom' | 'top';
export type PrintStampTheme = 'light' | 'dark' | 'auto';

export interface PrintSpec {
  id: PrintItemId;
  label: string;
  widthCm: number;
  heightCm: number;
  dpi: number;
  note: string;
}

export interface PrintDimensions {
  widthCm: number;
  heightCm: number;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  dpi: number;
  megapixels: number;
}

export interface ObiageTricolorPrintInput {
  mode: 'single' | 'tricolor';
  single?: SharedPatternState;
  sideA?: SharedPatternState;
  center?: SharedPatternState;
  sideB?: SharedPatternState;
}

export interface PatternTileInfo {
  svgString: string;
  svgDataUrl: string;
  tileSizeMm: number;
}

export interface PrintStampOptions {
  /** false を渡すと刻印をスキップ（未指定時は obiage / haneri で自動刻印） */
  enabled?: boolean;
  /** 正式シリアル番号（例: "202701-001"）。未指定時は export 関数の serialNumber を使用 */
  formalSerial?: string;
  /** 作品名・配色のタイトル（例: "カスタム帯揚げ"） */
  title?: string;
  /** 製作／発送年月（例: "2027.02"）。未指定時は誤印字防止のため日付を省略 */
  prodYearMonth?: string;
  /** 上段ブランド表記（初期値: "IRO-LAB / GOFUKUYASAN"） */
  brandLabel?: string;
  /** 下段産地表記（初期値: "NIIGATA, JAPAN"） */
  originLabel?: string;
  /** 配置端（初期値: "bottom"＝下端側 / 帯揚げトリコロールでは端B側） */
  position?: PrintStampPosition;
  /** 配色テーマ（初期値: "light"＝生成白地＋墨二重枠 / "dark"＝墨地＋生成白枠 / "auto"＝端の色で自動反転） */
  theme?: PrintStampTheme;
  /** プレート横幅 cm（初期値: 帯揚げ 13.0 / 半衿 10.0） */
  widthCm?: number;
  /** プレート縦幅 cm（初期値: 帯揚げ 3.6 / 半衿 2.8） */
  heightCm?: number;
  /** 短辺（端）からの安全余白 cm（初期値: 3.0） */
  marginEndCm?: number;
}

interface ResolvedStampConfig {
  brandLine: string;
  mainLine: string;
  metaLine: string;
  position: PrintStampPosition;
  bgColor: string;
  fgColor: string;
  widthMm: number;
  heightMm: number;
  marginEndMm: number;
}

export const CM_PER_INCH = 2.54;
export const MM_PER_INCH = 25.4;

export const OBIAGE_DEFAULT_END_HEX = '#f6f5ec'; // 生成

export const OBIAGE_TRICOLOR_CM = {
  sideA: 40,
  center: 100,
  sideB: 40,
} as const;

export const DEFAULT_STAMP_BRAND_LABEL = 'IRO-LAB / GOFUKUYASAN';
export const DEFAULT_STAMP_ORIGIN_LABEL = 'NIIGATA, JAPAN';

// 帯揚げ（幅27cm）の標準落款プレート寸法
export const DEFAULT_STAMP_WIDTH_CM = 13.0;
export const DEFAULT_STAMP_HEIGHT_CM = 3.6;
export const DEFAULT_STAMP_MARGIN_END_CM = 3.0;

// 半衿（幅16cm）用の小ぶり落款プレート寸法（左右・端とも 3.0cm 余白）
export const HANERI_STAMP_WIDTH_CM = 10.0;
export const HANERI_STAMP_HEIGHT_CM = 2.8;
export const HANERI_STAMP_MARGIN_END_CM = 3.0;

// 完全な白・黒より生地に馴染む落款プレート配色
const STAMP_PAPER_HEX = '#faf9f5';
const STAMP_INK_HEX = '#17161a';
const STAMP_LATIN_FONT =
  '"Helvetica Neue", Arial, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
const STAMP_JP_FONT =
  '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans CJK JP", "Meiryo", "Helvetica Neue", Arial, sans-serif';

export const PRINT_SPECS: Record<PrintItemId, PrintSpec> = {
  obiage: {
    id: 'obiage',
    label: '帯揚げ',
    widthCm: 27,
    heightCm: 180,
    dpi: 150,
    note: '縦長 / 40 : 100 : 40 cm',
  },
  haneri: {
    id: 'haneri',
    label: '半衿',
    widthCm: 16,
    heightCm: 110,
    dpi: 150,
    note: '縦長 / 全面柄',
  },
  hanao: {
    id: 'hanao',
    label: '鼻緒',
    widthCm: 10,
    heightCm: 50,
    dpi: 150,
    note: '縦長 / 1枚で1足分',
  },
};

export function getDefaultStampDimensions(itemId: 'obiage' | 'haneri'): {
  widthCm: number;
  heightCm: number;
  marginEndCm: number;
} {
  if (itemId === 'haneri') {
    return {
      widthCm: HANERI_STAMP_WIDTH_CM,
      heightCm: HANERI_STAMP_HEIGHT_CM,
      marginEndCm: HANERI_STAMP_MARGIN_END_CM,
    };
  }
  return {
    widthCm: DEFAULT_STAMP_WIDTH_CM,
    heightCm: DEFAULT_STAMP_HEIGHT_CM,
    marginEndCm: DEFAULT_STAMP_MARGIN_END_CM,
  };
}

export function createPlainSharedPattern(
  bgColor: string = OBIAGE_DEFAULT_END_HEX
): SharedPatternState {
  return {
    patternType: 'plain',
    stripeDir: 'vertical',
    dotLayout: 'staggered',
    bgColor,
    patternColor: '#163b5c',
    primaryMm: 10,
    secondaryMm: 10,
  };
}

export function getPrintDimensions(
  itemId: PrintItemId,
  dpiOverride?: number
): PrintDimensions {
  const spec = PRINT_SPECS[itemId];
  const dpi = Math.max(36, Math.min(600, Math.round(dpiOverride ?? spec.dpi)));
  const widthPx = Math.round((spec.widthCm * dpi) / CM_PER_INCH);
  const heightPx = Math.round((spec.heightCm * dpi) / CM_PER_INCH);
  return {
    widthCm: spec.widthCm,
    heightCm: spec.heightCm,
    widthMm: spec.widthCm * 10,
    heightMm: spec.heightCm * 10,
    widthPx,
    heightPx,
    dpi,
    megapixels: Math.round((widthPx * heightPx) / 10000) / 100,
  };
}

/** 正式シリアル番号を組み立てる（例: formatFormalSerial("2027-01", 1) -> "202701-001"） */
export function formatFormalSerial(yearMonth: string, sequence: number): string {
  const ymDigits = yearMonth.replace(/\D+/g, '').slice(0, 6);
  const seqNum = Math.max(1, Math.floor(sequence));
  const seqPad = String(seqNum).padStart(3, '0');
  return ymDigits ? ymDigits + '-' + seqPad : seqPad;
}

export function generateHoundstoothSvg(params: {
  blockSize: number;
  bgColor: string;
  patternColor: string;
}): string {
  // 100×100座標系で濃淡50%・シームレスのクラシック千鳥格子（1リピート＝blockSize×2 mm）
  // 縮小ラスタライズによるボヤけを防ぐため出力サイズは 200〜400px に固定
  const px = Math.max(200, Math.min(400, Math.round(params.blockSize * 4)));
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    String(px) +
    '" height="' +
    String(px) +
    '" viewBox="0 0 100 100">' +
    '<rect width="100" height="100" fill="' +
    params.bgColor +
    '"/>' +
    '<path fill="' +
    params.patternColor +
    '" d="M0 0H75L50 25V50L0 100V75L25 50H0ZM100 0V25L75 50H50ZM50 75V100H25Z"/>' +
    '</svg>'
  );
}

export function buildPatternTile(pattern: SharedPatternState): PatternTileInfo {
  const primaryMm = Math.max(0.5, pattern.primaryMm);
  const secondaryMm = Math.max(0, pattern.secondaryMm);
  const period = primaryMm + secondaryMm;
  let svgString = '';
  let tileSizeMm = 20;

  if (pattern.patternType === 'plain') {
    svgString =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">' +
      '<rect width="100" height="100" fill="' +
      pattern.bgColor +
      '"/></svg>';
    tileSizeMm = 100;
  } else if (pattern.patternType === 'stripe') {
    svgString = generateStripeSvg({
      direction: pattern.stripeDir,
      lineWidth: primaryMm,
      gap: secondaryMm,
      bgColor: pattern.bgColor,
      stripeColor: pattern.patternColor,
    });
    tileSizeMm = pattern.stripeDir === 'diagonal' ? period * 2 : period;
  } else if (pattern.patternType === 'dot') {
    svgString = generateDotSvg({
      layout: pattern.dotLayout,
      radius: primaryMm,
      gap: secondaryMm,
      bgColor: pattern.bgColor,
      dotColor: pattern.patternColor,
    });
    tileSizeMm = primaryMm * 2 + secondaryMm;
  } else if (pattern.patternType === 'grid') {
    svgString = generateGridSvg({
      lineWidth: primaryMm,
      gap: secondaryMm,
      bgColor: pattern.bgColor,
      gridColor: pattern.patternColor,
    });
    tileSizeMm = period;
  } else if (pattern.patternType === 'gingham') {
    svgString = generateGinghamSvg({
      lineWidth: primaryMm,
      gap: secondaryMm,
      bgColor: pattern.bgColor,
      checkColor: pattern.patternColor,
    });
    tileSizeMm = period;
  } else if (pattern.patternType === 'houndstooth') {
    svgString = generateHoundstoothSvg({
      blockSize: primaryMm,
      bgColor: pattern.bgColor,
      patternColor: pattern.patternColor,
    });
    tileSizeMm = primaryMm * 2;
  } else {
    svgString = generateCheckerSvg({
      blockSize: primaryMm,
      bgColor: pattern.bgColor,
      checkColor: pattern.patternColor,
    });
    tileSizeMm = primaryMm * 2;
  }

  const safeTileMm = Math.max(0.5, tileSizeMm);
  return {
    svgString,
    svgDataUrl:
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString),
    tileSizeMm: safeTileMm,
  };
}

function fmtNum(val: number): string {
  return String(Number(val.toFixed(3)));
}

function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'IRO-LAB';
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRgbLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 240;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function clampValue(
  value: number | undefined,
  min: number,
  max: number,
  fallback: number
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function isStampTargetItem(itemId: PrintItemId): itemId is 'obiage' | 'haneri' {
  // 鼻緒（hanao）は裁断して芯材に巻き込むため刻印対象外
  return itemId === 'obiage' || itemId === 'haneri';
}

function resolveStampConfig(
  itemId: PrintItemId,
  serialNumber: string,
  targetBandBgColor: string,
  options?: PrintStampOptions
): ResolvedStampConfig | null {
  if (!isStampTargetItem(itemId)) return null;
  if (options?.enabled === false) return null;

  const rawSerial = (options?.formalSerial ?? serialNumber ?? '').trim();
  const cleanedSerial = rawSerial.replace(/^no\.?\s*/i, '').trim() || 'IRO-LAB';
  const title = (options?.title ?? '').trim().replace(/\s+/g, ' ');
  const brandLine =
    (options?.brandLabel ?? DEFAULT_STAMP_BRAND_LABEL).trim() ||
    DEFAULT_STAMP_BRAND_LABEL;
  const originLabel = (options?.originLabel ?? DEFAULT_STAMP_ORIGIN_LABEL).trim();
  const prodYearMonth = (options?.prodYearMonth ?? '').trim();

  const mainLine = title
    ? 'No. ' + cleanedSerial + '  ·  ' + title
    : 'No. ' + cleanedSerial;
  const metaLine = [prodYearMonth, originLabel].filter(Boolean).join('   ');

  const position: PrintStampPosition =
    options?.position === 'top' ? 'top' : 'bottom';
  const theme: PrintStampTheme =
    options?.theme === 'dark' || options?.theme === 'auto'
      ? options.theme
      : 'light';

  const useDarkPlate =
    theme === 'dark' ||
    (theme === 'auto' && getRgbLuminance(targetBandBgColor) >= 145);

  const defaultDims = getDefaultStampDimensions(itemId);
  const maxWidthCm = itemId === 'haneri' ? 14.0 : 23.0;
  const widthCm = clampValue(
    options?.widthCm,
    7.0,
    maxWidthCm,
    defaultDims.widthCm
  );
  const heightCm = clampValue(
    options?.heightCm,
    2.0,
    6.0,
    defaultDims.heightCm
  );
  const marginEndCm = clampValue(
    options?.marginEndCm,
    1.5,
    15.0,
    defaultDims.marginEndCm
  );

  return {
    brandLine,
    mainLine,
    metaLine,
    position,
    bgColor: useDarkPlate ? STAMP_INK_HEX : STAMP_PAPER_HEX,
    fgColor: useDarkPlate ? STAMP_PAPER_HEX : STAMP_INK_HEX,
    widthMm: widthCm * 10,
    heightMm: heightCm * 10,
    marginEndMm: marginEndCm * 10,
  };
}

function drawTrackedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  maxWidthPx: number,
  baseFontPx: number,
  minFontPx: number,
  trackingPx: number,
  fontFamily: string
): void {
  const chars = Array.from(text);
  if (chars.length === 0) return;

  let fontPx = baseFontPx;
  ctx.font = '700 ' + String(fontPx) + 'px ' + fontFamily;

  const measureChars = (): number[] => chars.map((ch) => ctx.measureText(ch).width);
  let widths = measureChars();
  let sumW = widths.reduce((acc, w) => acc + w, 0);
  let activeTracking = trackingPx;
  let totalW = sumW + activeTracking * Math.max(0, chars.length - 1);

  if (totalW > maxWidthPx) {
    activeTracking = 0;
    totalW = sumW;
  }

  if (totalW > maxWidthPx && sumW > 0) {
    fontPx = Math.max(minFontPx, Math.floor((baseFontPx * maxWidthPx) / sumW));
    ctx.font = '700 ' + String(fontPx) + 'px ' + fontFamily;
    widths = measureChars();
    sumW = widths.reduce((acc, w) => acc + w, 0);
    totalW = sumW;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let cursorX = centerX - totalW / 2;
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursorX, centerY);
    cursorX += widths[i] + activeTracking;
  }
}

function drawFittedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  maxWidthPx: number,
  baseFontPx: number,
  minFontPx: number,
  fontFamily: string
): void {
  if (!text) return;
  let fontPx = baseFontPx;
  ctx.font = '700 ' + String(fontPx) + 'px ' + fontFamily;
  const measured = ctx.measureText(text).width;
  if (measured > maxWidthPx && measured > 0) {
    fontPx = Math.max(minFontPx, Math.floor((baseFontPx * maxWidthPx) / measured));
    ctx.font = '700 ' + String(fontPx) + 'px ' + fontFamily;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, centerX, centerY, maxWidthPx);
}

function renderStampPlateOnCanvas(
  ctx: CanvasRenderingContext2D,
  plateX: number,
  plateY: number,
  plateW: number,
  plateH: number,
  pxPerMm: number,
  config: ResolvedStampConfig
): void {
  const scaleY = config.heightMm / (DEFAULT_STAMP_HEIGHT_CM * 10);
  const frameScale = Math.min(1, scaleY);
  const outerStroke = Math.max(2, Math.round(0.55 * frameScale * pxPerMm));
  const frameGap = Math.max(2, Math.round(1.0 * frameScale * pxPerMm));
  const innerStroke = Math.max(1, Math.round(0.28 * frameScale * pxPerMm));
  const innerInset = outerStroke + frameGap;
  const padX = innerInset + innerStroke + Math.round(4.0 * frameScale * pxPerMm);
  const maxTextW = Math.max(40, plateW - padX * 2);
  const centerX = plateX + plateW / 2;

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // 背景ベタ塗り（千鳥格子や水玉など柄の上でも文字を読みやすく保つ）
  ctx.fillStyle = config.bgColor;
  ctx.fillRect(plateX, plateY, plateW, plateH);

  // 外枠（やや太め・strokeRect のはみ出し防止のため線幅半分を内側へ補正）
  ctx.strokeStyle = config.fgColor;
  ctx.lineWidth = outerStroke;
  ctx.strokeRect(
    plateX + outerStroke / 2,
    plateY + outerStroke / 2,
    plateW - outerStroke,
    plateH - outerStroke
  );

  // 内枠（細めの二重線）
  ctx.lineWidth = innerStroke;
  ctx.strokeRect(
    plateX + innerInset + innerStroke / 2,
    plateY + innerInset + innerStroke / 2,
    plateW - (innerInset + innerStroke / 2) * 2,
    plateH - (innerInset + innerStroke / 2) * 2
  );

  ctx.fillStyle = config.fgColor;

  const line1Px = Math.max(11, Math.round(3.3 * pxPerMm * scaleY));
  const line2Px = Math.max(14, Math.round(4.8 * pxPerMm * scaleY));
  const line3Px = Math.max(11, Math.round(3.3 * pxPerMm * scaleY));
  const minSmallPx = Math.max(9, Math.round(2.4 * pxPerMm * scaleY));
  const minMainPx = Math.max(11, Math.round(3.0 * pxPerMm * scaleY));
  const trackingPx = Math.max(0.4, 0.45 * pxPerMm * scaleY);

  if (config.metaLine) {
    drawTrackedCenteredText(
      ctx,
      config.brandLine,
      centerX,
      plateY + plateH * 0.245,
      maxTextW,
      line1Px,
      minSmallPx,
      trackingPx,
      STAMP_LATIN_FONT
    );
    drawFittedCenteredText(
      ctx,
      config.mainLine,
      centerX,
      plateY + plateH * 0.5,
      maxTextW,
      line2Px,
      minMainPx,
      STAMP_JP_FONT
    );
    drawTrackedCenteredText(
      ctx,
      config.metaLine,
      centerX,
      plateY + plateH * 0.755,
      maxTextW,
      line3Px,
      minSmallPx,
      trackingPx * 0.8,
      STAMP_LATIN_FONT
    );
  } else {
    drawTrackedCenteredText(
      ctx,
      config.brandLine,
      centerX,
      plateY + plateH * 0.35,
      maxTextW,
      line1Px,
      minSmallPx,
      trackingPx,
      STAMP_LATIN_FONT
    );
    drawFittedCenteredText(
      ctx,
      config.mainLine,
      centerX,
      plateY + plateH * 0.66,
      maxTextW,
      line2Px,
      minMainPx,
      STAMP_JP_FONT
    );
  }

  ctx.restore();
}

function drawPrintStampOnCanvas(
  ctx: CanvasRenderingContext2D,
  dims: PrintDimensions,
  config: ResolvedStampConfig
): void {
  const pxPerMm = dims.dpi / MM_PER_INCH;
  const plateW = Math.round(config.widthMm * pxPerMm);
  const plateH = Math.round(config.heightMm * pxPerMm);
  const marginEndPx = Math.round(config.marginEndMm * pxPerMm);
  const plateX = Math.round((dims.widthPx - plateW) / 2);
  const plateY =
    config.position === 'top'
      ? marginEndPx
      : dims.heightPx - marginEndPx - plateH;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderStampPlateOnCanvas(ctx, plateX, plateY, plateW, plateH, pxPerMm, config);
  ctx.restore();
}

/** UI上のプレビュー確認用：落款プレート単体のPNG Data URLを生成（ブラウザ環境のみ） */
export function renderPrintStampPreviewDataUrl(params: {
  itemId: 'obiage' | 'haneri';
  serialNumber: string;
  targetBandBgColor?: string;
  stamp?: PrintStampOptions;
  previewDpi?: number;
}): string | null {
  if (typeof document === 'undefined') return null;
  const config = resolveStampConfig(
    params.itemId,
    params.serialNumber,
    params.targetBandBgColor ?? OBIAGE_DEFAULT_END_HEX,
    params.stamp
  );
  if (!config) return null;

  const dpi = Math.max(72, Math.min(300, Math.round(params.previewDpi ?? 150)));
  const pxPerMm = dpi / MM_PER_INCH;
  const plateW = Math.round(config.widthMm * pxPerMm);
  const plateH = Math.round(config.heightMm * pxPerMm);
  const canvas = document.createElement('canvas');
  canvas.width = plateW;
  canvas.height = plateH;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    renderStampPlateOnCanvas(ctx, 0, 0, plateW, plateH, pxPerMm, config);
    return canvas.toDataURL('image/png');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function estimateSvgTextWidthMm(
  text: string,
  fontSizeMm: number,
  letterSpacingMm: number
): number {
  let width = 0;
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 1) {
    const code = chars[i].charCodeAt(0);
    // 全角文字はおよそ 1.0em、半角英数・記号はおよそ 0.62em で見積もり
    width += code > 0x7f ? fontSizeMm : fontSizeMm * 0.62;
  }
  return width + letterSpacingMm * Math.max(0, chars.length - 1);
}

function buildPrintStampSvg(
  widthMm: number,
  heightMm: number,
  config: ResolvedStampConfig
): string {
  const plateX = (widthMm - config.widthMm) / 2;
  const plateY =
    config.position === 'top'
      ? config.marginEndMm
      : heightMm - config.marginEndMm - config.heightMm;

  const scaleY = config.heightMm / (DEFAULT_STAMP_HEIGHT_CM * 10);
  const frameScale = Math.min(1, scaleY);
  const outerStroke = 0.55 * frameScale;
  const frameGap = 1.0 * frameScale;
  const innerStroke = 0.28 * frameScale;
  const innerInset = outerStroke + frameGap;
  const maxTextW = Math.max(
    10,
    config.widthMm - (innerInset + innerStroke + 4.0 * frameScale) * 2
  );
  const cx = plateX + config.widthMm / 2;

  const f1 = 3.3 * scaleY;
  const f2 = 4.8 * scaleY;
  const f3 = 3.3 * scaleY;
  const ls1 = 0.45 * scaleY;
  const ls3 = 0.36 * scaleY;

  const makeTextNode = (
    text: string,
    y: number,
    fontSize: number,
    fontFamily: string,
    letterSpacing: number
  ): string => {
    const safeXml = escapeXml(text).replace(/ /g, '&#160;');
    const estW = estimateSvgTextWidthMm(text, fontSize, letterSpacing);
    const fitAttr =
      estW > maxTextW
        ? ' textLength="' + fmtNum(maxTextW) + '" lengthAdjust="spacingAndGlyphs"'
        : '';
    const lsAttr =
      letterSpacing > 0 && estW <= maxTextW
        ? ' letter-spacing="' + fmtNum(letterSpacing) + '"'
        : '';
    return (
      '<text x="' +
      fmtNum(cx) +
      '" y="' +
      fmtNum(y) +
      '" dy="0.35em" text-anchor="middle" font-family="' +
      escapeXml(fontFamily) +
      '" font-size="' +
      fmtNum(fontSize) +
      '" font-weight="700" fill="' +
      config.fgColor +
      '"' +
      lsAttr +
      fitAttr +
      '>' +
      safeXml +
      '</text>'
    );
  };

  const texts = config.metaLine
    ? [
        makeTextNode(
          config.brandLine,
          plateY + config.heightMm * 0.245,
          f1,
          STAMP_LATIN_FONT,
          ls1
        ),
        makeTextNode(
          config.mainLine,
          plateY + config.heightMm * 0.5,
          f2,
          STAMP_JP_FONT,
          0
        ),
        makeTextNode(
          config.metaLine,
          plateY + config.heightMm * 0.755,
          f3,
          STAMP_LATIN_FONT,
          ls3
        ),
      ]
    : [
        makeTextNode(
          config.brandLine,
          plateY + config.heightMm * 0.35,
          f1,
          STAMP_LATIN_FONT,
          ls1
        ),
        makeTextNode(
          config.mainLine,
          plateY + config.heightMm * 0.66,
          f2,
          STAMP_JP_FONT,
          0
        ),
      ];

  return (
    '<!-- 落款プレート（工場プリント本番はフォント差の起きない150dpi原寸PNG出力を推奨） -->\n' +
    '<g id="iro-lab-serial-stamp">\n' +
    '  <rect x="' +
    fmtNum(plateX) +
    '" y="' +
    fmtNum(plateY) +
    '" width="' +
    fmtNum(config.widthMm) +
    '" height="' +
    fmtNum(config.heightMm) +
    '" fill="' +
    config.bgColor +
    '"/>\n' +
    '  <rect x="' +
    fmtNum(plateX + outerStroke / 2) +
    '" y="' +
    fmtNum(plateY + outerStroke / 2) +
    '" width="' +
    fmtNum(config.widthMm - outerStroke) +
    '" height="' +
    fmtNum(config.heightMm - outerStroke) +
    '" fill="none" stroke="' +
    config.fgColor +
    '" stroke-width="' +
    fmtNum(outerStroke) +
    '"/>\n' +
    '  <rect x="' +
    fmtNum(plateX + innerInset + innerStroke / 2) +
    '" y="' +
    fmtNum(plateY + innerInset + innerStroke / 2) +
    '" width="' +
    fmtNum(config.widthMm - (innerInset + innerStroke / 2) * 2) +
    '" height="' +
    fmtNum(config.heightMm - (innerInset + innerStroke / 2) * 2) +
    '" fill="none" stroke="' +
    config.fgColor +
    '" stroke-width="' +
    fmtNum(innerStroke) +
    '"/>\n  ' +
    texts.join('\n  ') +
    '\n</g>'
  );
}

function loadSvgTileImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('柄タイルの読み込みに失敗しました。'));
    img.src = dataUrl;
  });
}

async function createRasterTileCanvas(
  tile: PatternTileInfo,
  bgColor: string,
  tilePx: number
): Promise<HTMLCanvasElement> {
  const img = await loadSvgTileImage(tile.svgDataUrl);
  const size = Math.max(128, Math.min(2048, Math.ceil(tilePx * 2)));
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) {
    throw new Error('柄タイル用キャンバスの初期化に失敗しました。');
  }
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);
  return c;
}

async function drawPrintBandOnCanvas(
  ctx: CanvasRenderingContext2D,
  widthPx: number,
  yPx: number,
  bandHeightPx: number,
  pattern: SharedPatternState,
  dpi: number
): Promise<void> {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, yPx, widthPx, bandHeightPx);
  ctx.clip();

  ctx.fillStyle = pattern.bgColor;
  ctx.fillRect(0, yPx, widthPx, bandHeightPx);

  if (pattern.patternType !== 'plain') {
    const tile = buildPatternTile(pattern);
    const tilePx = Math.max(1, (tile.tileSizeMm * dpi) / MM_PER_INCH);
    const tileCanvas = await createRasterTileCanvas(
      tile,
      pattern.bgColor,
      tilePx
    );
    try {
      const canvasPattern = ctx.createPattern(tileCanvas, 'repeat');
      if (canvasPattern) {
        const scale = tilePx / tileCanvas.width;
        const halfW = widthPx / (2 * scale);
        const halfH = bandHeightPx / (2 * scale);
        const pad = tileCanvas.width;

        ctx.translate(widthPx / 2, yPx + bandHeightPx / 2);
        ctx.scale(scale, scale);
        ctx.translate(-tileCanvas.width / 2, -tileCanvas.height / 2);
        ctx.fillStyle = canvasPattern;
        ctx.fillRect(
          -halfW - pad,
          -halfH - pad,
          halfW * 2 + pad * 2,
          halfH * 2 + pad * 2
        );
      }
    } finally {
      tileCanvas.width = 0;
      tileCanvas.height = 0;
    }
  }

  ctx.restore();
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, start: number, length: number): number {
  let c = 0xffffffff;
  const end = start + length;
  for (let i = start; i < end; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function injectPngDpiChunk(blob: Blob, dpi: number): Promise<Blob> {
  try {
    const srcBuf = await blob.arrayBuffer();
    const src = new Uint8Array(srcBuf);
    if (src.length < 45) return blob;

    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < sig.length; i += 1) {
      if (src[i] !== sig[i]) return blob;
    }
    if (
      src[12] !== 0x49 ||
      src[13] !== 0x48 ||
      src[14] !== 0x44 ||
      src[15] !== 0x52
    ) {
      return blob;
    }
    if (
      src[37] === 0x70 &&
      src[38] === 0x48 &&
      src[39] === 0x59 &&
      src[40] === 0x73
    ) {
      return blob;
    }

    const ppm = Math.round(dpi / 0.0254);
    const phys = new Uint8Array(21);
    const physView = new DataView(phys.buffer);
    physView.setUint32(0, 9, false);
    phys[4] = 0x70;
    phys[5] = 0x48;
    phys[6] = 0x59;
    phys[7] = 0x73;
    physView.setUint32(8, ppm, false);
    physView.setUint32(12, ppm, false);
    phys[16] = 1;
    physView.setUint32(17, crc32(phys, 4, 13), false);

    const outBuf = new ArrayBuffer(src.length + 21);
    const out = new Uint8Array(outBuf);
    out.set(src.subarray(0, 33), 0);
    out.set(phys, 33);
    out.set(src.subarray(33), 54);
    return new Blob([outBuf], { type: 'image/png' });
  } catch {
    return blob;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10000);
}

interface ParsedSvgTile {
  minX: number;
  minY: number;
  vbW: number;
  vbH: number;
  inner: string;
}

function parseSvgTile(svgString: string, idPrefix: string): ParsedSvgTile {
  const match = svgString.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
  if (!match) {
    return { minX: 0, minY: 0, vbW: 100, vbH: 100, inner: '' };
  }
  const attrs = match[1];
  const rawInner = match[2];

  let minX = 0;
  let minY = 0;
  let vbW = 100;
  let vbH = 100;

  const vbMatch = attrs.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vbMatch) {
    const nums = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map((n) => Number(n));
    if (
      nums.length === 4 &&
      nums.every((n) => Number.isFinite(n)) &&
      nums[2] > 0 &&
      nums[3] > 0
    ) {
      minX = nums[0];
      minY = nums[1];
      vbW = nums[2];
      vbH = nums[3];
    }
  } else {
    const wMatch = attrs.match(/\bwidth\s*=\s*["']([0-9.]+)/i);
    const hMatch = attrs.match(/\bheight\s*=\s*["']([0-9.]+)/i);
    const w = wMatch ? Number(wMatch[1]) : 100;
    const h = hMatch ? Number(hMatch[1]) : 100;
    if (Number.isFinite(w) && w > 0) vbW = w;
    if (Number.isFinite(h) && h > 0) vbH = h;
  }

  const idMap = new Map<string, string>();
  const innerWithIds = rawInner.replace(
    /\bid\s*=\s*["']([^"']+)["']/gi,
    (_m, id: string) => {
      const nextId = idPrefix + '-' + id;
      idMap.set(id, nextId);
      return 'id="' + nextId + '"';
    }
  );

  let inner = innerWithIds;
  if (idMap.size > 0) {
    inner = inner.replace(/url\(#([^)]+)\)/gi, (full, refId: string) => {
      const mapped = idMap.get(refId.trim());
      return mapped ? 'url(#' + mapped + ')' : full;
    });
    inner = inner.replace(
      /((?:xlink:)?href\s*=\s*["'])#([^"']+)(["'])/gi,
      (full, pre: string, refId: string, post: string) => {
        const mapped = idMap.get(refId.trim());
        return mapped ? pre + '#' + mapped + post : full;
      }
    );
  }

  return { minX, minY, vbW, vbH, inner };
}

function buildPrintBandsSvg(
  widthMm: number,
  heightMm: number,
  bands: Array<{ yMm: number; heightMm: number; pattern: SharedPatternState }>,
  stampConfig?: ResolvedStampConfig | null
): string {
  const defs: string[] = [];
  const bodies: string[] = [];

  for (let i = 0; i < bands.length; i += 1) {
    const band = bands[i];
    const clipId = 'clip-' + String(i);
    defs.push(
      '<clipPath id="' +
        clipId +
        '"><rect x="0" y="' +
        fmtNum(band.yMm) +
        '" width="' +
        fmtNum(widthMm) +
        '" height="' +
        fmtNum(band.heightMm) +
        '"/></clipPath>'
    );

    bodies.push(
      '<rect x="0" y="' +
        fmtNum(band.yMm) +
        '" width="' +
        fmtNum(widthMm) +
        '" height="' +
        fmtNum(band.heightMm) +
        '" fill="' +
        band.pattern.bgColor +
        '"/>'
    );

    if (band.pattern.patternType !== 'plain') {
      const tile = buildPatternTile(band.pattern);
      const parsed = parseSvgTile(tile.svgString, 't' + String(i));
      const sx = tile.tileSizeMm / parsed.vbW;
      const sy = tile.tileSizeMm / parsed.vbH;
      const cx = widthMm / 2;
      const cy = band.yMm + band.heightMm / 2;
      const patX = cx - tile.tileSizeMm / 2;
      const patY = cy - tile.tileSizeMm / 2;
      const patId = 'pat-' + String(i);

      const tx = -parsed.minX * sx;
      const ty = -parsed.minY * sy;
      const transform =
        Math.abs(tx) > 0.0001 || Math.abs(ty) > 0.0001
          ? 'translate(' +
            fmtNum(tx) +
            ' ' +
            fmtNum(ty) +
            ') scale(' +
            fmtNum(sx) +
            ' ' +
            fmtNum(sy) +
            ')'
          : 'scale(' + fmtNum(sx) + ' ' + fmtNum(sy) + ')';

      defs.push(
        '<pattern id="' +
          patId +
          '" patternUnits="userSpaceOnUse" x="' +
          fmtNum(patX) +
          '" y="' +
          fmtNum(patY) +
          '" width="' +
          fmtNum(tile.tileSizeMm) +
          '" height="' +
          fmtNum(tile.tileSizeMm) +
          '">' +
          '<rect width="' +
          fmtNum(tile.tileSizeMm) +
          '" height="' +
          fmtNum(tile.tileSizeMm) +
          '" fill="' +
          band.pattern.bgColor +
          '"/>' +
          '<g transform="' +
          transform +
          '">' +
          parsed.inner +
          '</g></pattern>'
      );

      bodies.push(
        '<rect x="0" y="' +
          fmtNum(band.yMm) +
          '" width="' +
          fmtNum(widthMm) +
          '" height="' +
          fmtNum(band.heightMm) +
          '" fill="url(#' +
          patId +
          ')" clip-path="url(#' +
          clipId +
          ')"/>'
      );
    }
  }

  const stampBlock = stampConfig
    ? '\n' + buildPrintStampSvg(widthMm, heightMm, stampConfig)
    : '';

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    fmtNum(widthMm) +
    'mm" height="' +
    fmtNum(heightMm) +
    'mm" viewBox="0 0 ' +
    fmtNum(widthMm) +
    ' ' +
    fmtNum(heightMm) +
    '">\n' +
    '<defs>' +
    defs.join('') +
    '</defs>\n' +
    bodies.join('\n') +
    stampBlock +
    '\n</svg>'
  );
}

async function renderAndDownloadPrintPng(params: {
  dims: PrintDimensions;
  bands: Array<{ yPx: number; heightPx: number; pattern: SharedPatternState }>;
  filename: string;
  stampConfig?: ResolvedStampConfig | null;
}): Promise<void> {
  const { dims, bands, filename, stampConfig } = params;
  if (typeof document === 'undefined') {
    throw new Error('ブラウザ環境で実行してください。');
  }

  const canvas = document.createElement('canvas');
  canvas.width = dims.widthPx;
  canvas.height = dims.heightPx;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error(
        '原寸キャンバスの作成に失敗しました。PCブラウザでお試しください。'
      );
    }

    for (let i = 0; i < bands.length; i += 1) {
      const band = bands[i];
      await drawPrintBandOnCanvas(
        ctx,
        dims.widthPx,
        band.yPx,
        band.heightPx,
        band.pattern,
        dims.dpi
      );
    }

    if (stampConfig) {
      drawPrintStampOnCanvas(ctx, dims, stampConfig);
    }

    const rawBlob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), 'image/png');
      } catch {
        resolve(null);
      }
    });

    if (!rawBlob) {
      throw new Error(
        '原寸PNGの生成に失敗しました（端末のメモリ上限を超えた可能性があります）。PCブラウザから出力するか、原寸SVGをご利用ください。'
      );
    }

    const finalBlob = await injectPngDpiChunk(rawBlob, dims.dpi);
    triggerBlobDownload(finalBlob, filename);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function exportSinglePrintPng(params: {
  itemId: PrintItemId;
  pattern: SharedPatternState;
  serialNumber: string;
  dpi?: number;
  stamp?: PrintStampOptions;
}): Promise<PrintDimensions> {
  const dims = getPrintDimensions(params.itemId, params.dpi);
  const stampConfig = resolveStampConfig(
    params.itemId,
    params.serialNumber,
    params.pattern.bgColor,
    params.stamp
  );
  const fileSerial = params.stamp?.formalSerial?.trim() || params.serialNumber;
  const name =
    sanitizeFilenamePart(fileSerial) +
    '_' +
    params.itemId +
    '_print_' +
    String(dims.widthCm) +
    'x' +
    String(dims.heightCm) +
    'cm_' +
    String(dims.dpi) +
    'dpi.png';

  await renderAndDownloadPrintPng({
    dims,
    bands: [{ yPx: 0, heightPx: dims.heightPx, pattern: params.pattern }],
    filename: name,
    stampConfig,
  });
  return dims;
}

export function exportSinglePrintSvg(params: {
  itemId: PrintItemId;
  pattern: SharedPatternState;
  serialNumber: string;
  stamp?: PrintStampOptions;
}): PrintDimensions {
  const dims = getPrintDimensions(params.itemId);
  const stampConfig = resolveStampConfig(
    params.itemId,
    params.serialNumber,
    params.pattern.bgColor,
    params.stamp
  );
  const svg = buildPrintBandsSvg(
    dims.widthMm,
    dims.heightMm,
    [{ yMm: 0, heightMm: dims.heightMm, pattern: params.pattern }],
    stampConfig
  );
  const fileSerial = params.stamp?.formalSerial?.trim() || params.serialNumber;
  const name =
    sanitizeFilenamePart(fileSerial) +
    '_' +
    params.itemId +
    '_print_' +
    String(dims.widthCm) +
    'x' +
    String(dims.heightCm) +
    'cm.svg';
  triggerBlobDownload(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    name
  );
  return dims;
}

export async function exportObiagePrintPng(params: {
  input: ObiageTricolorPrintInput;
  serialNumber: string;
  dpi?: number;
  stamp?: PrintStampOptions;
}): Promise<PrintDimensions> {
  const dims = getPrintDimensions('obiage', params.dpi);
  const { input } = params;

  const bands: Array<{
    yPx: number;
    heightPx: number;
    pattern: SharedPatternState;
  }> = [];

  let targetBandBg = OBIAGE_DEFAULT_END_HEX;
  const position: PrintStampPosition =
    params.stamp?.position === 'top' ? 'top' : 'bottom';

  if (input.mode === 'single') {
    const pat = input.single ?? input.center ?? createPlainSharedPattern();
    targetBandBg = pat.bgColor;
    bands.push({ yPx: 0, heightPx: dims.heightPx, pattern: pat });
  } else {
    const y1 = Math.round((OBIAGE_TRICOLOR_CM.sideA * dims.dpi) / CM_PER_INCH);
    const y2 = Math.round(
      ((OBIAGE_TRICOLOR_CM.sideA + OBIAGE_TRICOLOR_CM.center) * dims.dpi) /
        CM_PER_INCH
    );
    const sideA = input.sideA ?? createPlainSharedPattern();
    const center = input.center ?? createPlainSharedPattern();
    const sideB = input.sideB ?? createPlainSharedPattern();
    targetBandBg = position === 'top' ? sideA.bgColor : sideB.bgColor;
    bands.push({ yPx: 0, heightPx: y1, pattern: sideA });
    bands.push({ yPx: y1, heightPx: y2 - y1, pattern: center });
    bands.push({ yPx: y2, heightPx: dims.heightPx - y2, pattern: sideB });
  }

  const stampConfig = resolveStampConfig(
    'obiage',
    params.serialNumber,
    targetBandBg,
    params.stamp
  );
  const fileSerial = params.stamp?.formalSerial?.trim() || params.serialNumber;
  const name =
    sanitizeFilenamePart(fileSerial) +
    '_obiage_' +
    input.mode +
    '_print_' +
    String(dims.widthCm) +
    'x' +
    String(dims.heightCm) +
    'cm_' +
    String(dims.dpi) +
    'dpi.png';

  await renderAndDownloadPrintPng({ dims, bands, filename: name, stampConfig });
  return dims;
}

export function exportObiagePrintSvg(params: {
  input: ObiageTricolorPrintInput;
  serialNumber: string;
  stamp?: PrintStampOptions;
}): PrintDimensions {
  const dims = getPrintDimensions('obiage');
  const { input } = params;

  const bands: Array<{
    yMm: number;
    heightMm: number;
    pattern: SharedPatternState;
  }> = [];

  let targetBandBg = OBIAGE_DEFAULT_END_HEX;
  const position: PrintStampPosition =
    params.stamp?.position === 'top' ? 'top' : 'bottom';

  if (input.mode === 'single') {
    const pat = input.single ?? input.center ?? createPlainSharedPattern();
    targetBandBg = pat.bgColor;
    bands.push({ yMm: 0, heightMm: dims.heightMm, pattern: pat });
  } else {
    const aMm = OBIAGE_TRICOLOR_CM.sideA * 10;
    const cMm = OBIAGE_TRICOLOR_CM.center * 10;
    const bMm = OBIAGE_TRICOLOR_CM.sideB * 10;
    const sideA = input.sideA ?? createPlainSharedPattern();
    const center = input.center ?? createPlainSharedPattern();
    const sideB = input.sideB ?? createPlainSharedPattern();
    targetBandBg = position === 'top' ? sideA.bgColor : sideB.bgColor;
    bands.push({ yMm: 0, heightMm: aMm, pattern: sideA });
    bands.push({ yMm: aMm, heightMm: cMm, pattern: center });
    bands.push({ yMm: aMm + cMm, heightMm: bMm, pattern: sideB });
  }

  const stampConfig = resolveStampConfig(
    'obiage',
    params.serialNumber,
    targetBandBg,
    params.stamp
  );
  const svg = buildPrintBandsSvg(dims.widthMm, dims.heightMm, bands, stampConfig);
  const fileSerial = params.stamp?.formalSerial?.trim() || params.serialNumber;
  const name =
    sanitizeFilenamePart(fileSerial) +
    '_obiage_' +
    input.mode +
    '_print_' +
    String(dims.widthCm) +
    'x' +
    String(dims.heightCm) +
    'cm.svg';
  triggerBlobDownload(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    name
  );
  return dims;
}

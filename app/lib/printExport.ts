import {
  generateCheckerSvg,
  generateDotSvg,
  generateGinghamSvg,
  generateGridSvg,
  generateStripeSvg,
} from '../utils/geometricPatterns';
import type { SharedPatternState } from './sharedPattern';

export type PrintItemId = 'obiage' | 'haneri' | 'hanao';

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

export const CM_PER_INCH = 2.54;
export const MM_PER_INCH = 25.4;

export const OBIAGE_DEFAULT_END_HEX = '#f6f5ec'; // 生成

export const OBIAGE_TRICOLOR_CM = {
  sideA: 40,
  center: 100,
  sideB: 40,
} as const;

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
    label: '半襟',
    widthCm: 27,
    heightCm: 160,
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
  const primaryMm = Math.max(1, pattern.primaryMm);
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
  } else if ((pattern.patternType as string) === 'houndstooth') {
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

  const safeTileMm = Math.max(1, tileSizeMm);
  return {
    svgString,
    svgDataUrl: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString),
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

    // PNG シグネチャと先頭 IHDR チャンクの確認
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
    // すでに pHYs があれば二重付与しない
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
    phys[4] = 0x70; // p
    phys[5] = 0x48; // H
    phys[6] = 0x59; // Y
    phys[7] = 0x73; // s
    physView.setUint32(8, ppm, false);
    physView.setUint32(12, ppm, false);
    phys[16] = 1; // meter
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
  bands: Array<{ yMm: number; heightMm: number; pattern: SharedPatternState }>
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
    '\n</svg>'
  );
}

async function renderAndDownloadPrintPng(params: {
  dims: PrintDimensions;
  bands: Array<{ yPx: number; heightPx: number; pattern: SharedPatternState }>;
  filename: string;
}): Promise<void> {
  const { dims, bands, filename } = params;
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
}): Promise<PrintDimensions> {
  const dims = getPrintDimensions(params.itemId, params.dpi);
  const name =
    sanitizeFilenamePart(params.serialNumber) +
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
  });
  return dims;
}

export function exportSinglePrintSvg(params: {
  itemId: PrintItemId;
  pattern: SharedPatternState;
  serialNumber: string;
}): PrintDimensions {
  const dims = getPrintDimensions(params.itemId);
  const svg = buildPrintBandsSvg(dims.widthMm, dims.heightMm, [
    { yMm: 0, heightMm: dims.heightMm, pattern: params.pattern },
  ]);
  const name =
    sanitizeFilenamePart(params.serialNumber) +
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
}): Promise<PrintDimensions> {
  const dims = getPrintDimensions('obiage', params.dpi);
  const { input } = params;

  const bands: Array<{
    yPx: number;
    heightPx: number;
    pattern: SharedPatternState;
  }> = [];

  if (input.mode === 'single') {
    bands.push({
      yPx: 0,
      heightPx: dims.heightPx,
      pattern: input.single ?? input.center ?? createPlainSharedPattern(),
    });
  } else {
    const y1 = Math.round((OBIAGE_TRICOLOR_CM.sideA * dims.dpi) / CM_PER_INCH);
    const y2 = Math.round(
      ((OBIAGE_TRICOLOR_CM.sideA + OBIAGE_TRICOLOR_CM.center) * dims.dpi) /
        CM_PER_INCH
    );
    bands.push({
      yPx: 0,
      heightPx: y1,
      pattern: input.sideA ?? createPlainSharedPattern(),
    });
    bands.push({
      yPx: y1,
      heightPx: y2 - y1,
      pattern: input.center ?? createPlainSharedPattern(),
    });
    bands.push({
      yPx: y2,
      heightPx: dims.heightPx - y2,
      pattern: input.sideB ?? createPlainSharedPattern(),
    });
  }

  const name =
    sanitizeFilenamePart(params.serialNumber) +
    '_obiage_' +
    input.mode +
    '_print_' +
    String(dims.widthCm) +
    'x' +
    String(dims.heightCm) +
    'cm_' +
    String(dims.dpi) +
    'dpi.png';

  await renderAndDownloadPrintPng({ dims, bands, filename: name });
  return dims;
}

export function exportObiagePrintSvg(params: {
  input: ObiageTricolorPrintInput;
  serialNumber: string;
}): PrintDimensions {
  const dims = getPrintDimensions('obiage');
  const { input } = params;

  const bands: Array<{
    yMm: number;
    heightMm: number;
    pattern: SharedPatternState;
  }> = [];

  if (input.mode === 'single') {
    bands.push({
      yMm: 0,
      heightMm: dims.heightMm,
      pattern: input.single ?? input.center ?? createPlainSharedPattern(),
    });
  } else {
    const aMm = OBIAGE_TRICOLOR_CM.sideA * 10;
    const cMm = OBIAGE_TRICOLOR_CM.center * 10;
    const bMm = OBIAGE_TRICOLOR_CM.sideB * 10;
    bands.push({
      yMm: 0,
      heightMm: aMm,
      pattern: input.sideA ?? createPlainSharedPattern(),
    });
    bands.push({
      yMm: aMm,
      heightMm: cMm,
      pattern: input.center ?? createPlainSharedPattern(),
    });
    bands.push({
      yMm: aMm + cMm,
      heightMm: bMm,
      pattern: input.sideB ?? createPlainSharedPattern(),
    });
  }

  const svg = buildPrintBandsSvg(dims.widthMm, dims.heightMm, bands);
  const name =
    sanitizeFilenamePart(params.serialNumber) +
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

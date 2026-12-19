// app/lib/orders/confirmSheet.ts
import {
  IRO_LAB_ITEM_SPECS,
  dataUrlToBlob,
  resolveOrderBatchSchedule,
  type IroLabItemType,
} from './makeshop';

export interface ConfirmSheetSpecLine {
  label: string;
  value: string;
}

export interface ConfirmSheetInput {
  itemType: IroLabItemType;
  designId: string;
  title: string;
  layoutLabel?: string;
  dimensions?: string;
  priceTaxIncluded?: string;
  hankoText?: string;
  batchSchedule?: string;
  specLines?: ConfirmSheetSpecLine[];
  /** 立体プレビュー（Canvas / img / ImageBitmap 等） */
  previewSource?: CanvasImageSource | null;
  previewCaption?: string;
  /** 展開図（平面データイメージ） */
  flatSource?: CanvasImageSource | null;
  flatCaption?: string;
  /** 落款見本画像（省略時はテキストから仮プレートを描画） */
  hankoSource?: CanvasImageSource | null;
  hankoCaption?: string;
  note?: string;
  /** 既定 1200（縦は 4:3 の 900 で自動計算） */
  outputWidth?: number;
  /** true の場合は最初から JPEG で軽量出力（既定 false = PNG 優先） */
  preferJpeg?: boolean;
}

export interface ConfirmSheetResult {
  blob: Blob;
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  size: number;
  width: number;
  height: number;
  filename: string;
}

const BASE_WIDTH = 1200;
const BASE_HEIGHT = 900;
const MAX_SHEET_BYTES = Math.floor(3.5 * 1024 * 1024); // upload-blob の 4MB 上限に対して余裕を持たせる
const FONT_SANS =
  '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif';
const FONT_SERIF =
  '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

function formatJstTimestamp(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const find = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  return `${find('year')}/${find('month')}/${find('day')} ${find('hour')}:${find('minute')} JST`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized || maxLines <= 0) return [];

  const paragraphs = normalized.split('\n');
  const result: string[] = [];

  for (let p = 0; p < paragraphs.length; p += 1) {
    const paragraph = paragraphs[p];
    if (!paragraph) {
      if (result.length < maxLines) {
        result.push('');
      }
      continue;
    }

    let current = '';
    for (let i = 0; i < paragraph.length; i += 1) {
      const ch = paragraph[i];
      const next = current + ch;
      if (current && ctx.measureText(next).width > maxWidth) {
        result.push(current);
        if (result.length >= maxLines) {
          const lastIdx = result.length - 1;
          let trimmed = result[lastIdx];
          while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
          }
          result[lastIdx] = `${trimmed}…`;
          return result;
        }
        current = ch;
      } else {
        current = next;
      }
    }

    if (current) {
      result.push(current);
      if (result.length >= maxLines) {
        if (p < paragraphs.length - 1) {
          const lastIdx = result.length - 1;
          let trimmed = result[lastIdx];
          while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
          }
          result[lastIdx] = `${trimmed}…`;
        }
        return result;
      }
    }
  }

  return result;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const lines = wrapTextLines(ctx, text, maxWidth, maxLines);
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  return lines.length;
}

function resolveSourceDimensions(
  source: CanvasImageSource | null | undefined
): { width: number; height: number } {
  if (!source) return { width: 0, height: 0 };

  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return {
      width: source.naturalWidth || source.width || 0,
      height: source.naturalHeight || source.height || 0,
    };
  }
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return {
      width: source.videoWidth || source.width || 0,
      height: source.videoHeight || source.height || 0,
    };
  }
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    return {
      width: source.width || 0,
      height: source.height || 0,
    };
  }
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    return {
      width: source.width || 0,
      height: source.height || 0,
    };
  }

  const candidate = source as { width?: unknown; height?: unknown };
  const width = typeof candidate.width === 'number' ? candidate.width : 0;
  const height = typeof candidate.height === 'number' ? candidate.height : 0;
  return { width, height };
}

function drawSourceContained(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource | null | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  pad = 8
): boolean {
  const dims = resolveSourceDimensions(source);
  if (!source || dims.width <= 0 || dims.height <= 0) {
    return false;
  }

  const innerW = Math.max(1, boxW - pad * 2);
  const innerH = Math.max(1, boxH - pad * 2);
  const scale = Math.min(innerW / dims.width, innerH / dims.height);
  const drawW = dims.width * scale;
  const drawH = dims.height * scale;
  const drawX = boxX + (boxW - drawW) / 2;
  const drawY = boxY + (boxH - drawH) / 2;

  try {
    ctx.drawImage(source, drawX, drawY, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

function drawCardFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string
): { contentX: number; contentY: number; contentW: number; contentH: number } {
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#d4d4d8';
  ctx.stroke();

  const headerH = 34;
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.clip();
  ctx.fillStyle = '#f4f4f5';
  ctx.fillRect(x, y, w, headerH);
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(x, y + headerH);
  ctx.lineTo(x + w, y + headerH);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#e4e4e7';
  ctx.stroke();

  ctx.fillStyle = '#27272a';
  ctx.font = `700 14px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 14, y + headerH / 2 + 0.5);

  return {
    contentX: x + 12,
    contentY: y + headerH + 10,
    contentW: w - 24,
    contentH: h - headerH - 20,
  };
}

function drawFallbackHankoPlate(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  itemType: IroLabItemType,
  designId: string,
  hankoText: string
): void {
  if (itemType === 'zori') {
    ctx.fillStyle = '#fafafa';
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 6);
    ctx.fill();
    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#52525b';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('草履（花緒）は落款プレート対象外（自動スキップ）', boxX + boxW / 2, boxY + boxH / 2 - 12);

    ctx.fillStyle = '#71717a';
    ctx.font = `400 12px ${FONT_SANS}`;
    ctx.fillText('裏地・ツボ：オフホワイト #e2ded3 固定', boxX + boxW / 2, boxY + boxH / 2 + 14);
    ctx.textAlign = 'left';
    return;
  }

  // A案プレート比率 13.0 × 3.6 cm（約 3.61 : 1）
  const plateRatio = 13.0 / 3.6;
  let plateW = boxW - 24;
  let plateH = plateW / plateRatio;
  if (plateH > boxH - 28) {
    plateH = boxH - 28;
    plateW = plateH * plateRatio;
  }
  const plateX = boxX + (boxW - plateW) / 2;
  const plateY = boxY + (boxH - plateH) / 2 - 8;

  ctx.fillStyle = '#fdfbf7';
  ctx.fillRect(plateX, plateY, plateW, plateH);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2;
  ctx.strokeRect(plateX, plateY, plateW, plateH);
  ctx.strokeStyle = '#71717a';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(plateX + 4, plateY + 4, plateW - 8, plateH - 8);

  // 朱文落款イメージ（右端）
  const stampSize = Math.max(36, plateH - 22);
  const stampX = plateX + plateW - stampSize - 14;
  const stampY = plateY + (plateH - stampSize) / 2;
  ctx.strokeStyle = '#8b1e2a';
  ctx.lineWidth = 2;
  ctx.strokeRect(stampX, stampY, stampSize, stampSize);
  ctx.fillStyle = '#8b1e2a';
  ctx.font = `700 ${Math.round(stampSize * 0.34)}px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('色室', stampX + stampSize / 2, stampY + stampSize * 0.32);
  ctx.fillText('居内', stampX + stampSize / 2, stampY + stampSize * 0.7);

  // テキストエリア（左側）
  const textX = plateX + 18;
  const textMaxW = Math.max(100, stampX - textX - 14);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.fillStyle = '#18181b';
  ctx.font = `700 18px ${FONT_SERIF}`;
  const mainLabel = hankoText.trim() || 'イロラボ / IRO-LAB';
  const mainLines = wrapTextLines(ctx, mainLabel, textMaxW, 1);
  ctx.fillText(mainLines[0] ?? mainLabel, textX, plateY + plateH * 0.2);

  ctx.fillStyle = '#52525b';
  ctx.font = `500 12px ${FONT_MONO}`;
  const metaLabel = `ID: ${designId}  /  例: 202701-001 (2027.02)`;
  const metaLines = wrapTextLines(ctx, metaLabel, textMaxW, 1);
  ctx.fillText(metaLines[0] ?? metaLabel, textX, plateY + plateH * 0.56);

  // 下部注記
  ctx.fillStyle = '#71717a';
  ctx.font = `400 11px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    '※仮見本（正式シリアル・製作年月は締切後に工場PCの ?print=1 画面で入力）',
    boxX + boxW / 2,
    boxY + boxH - 2
  );
  ctx.textAlign = 'left';
}

function drawPlaceholderMessage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  message: string
): void {
  drawRoundedRect(ctx, x, y, w, h, 6);
  ctx.fillStyle = '#fafafa';
  ctx.fill();
  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#71717a';
  ctx.font = `500 14px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, x + w / 2, y + h / 2);
  ctx.textAlign = 'left';
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }
          try {
            const fallbackUrl = canvas.toDataURL(mimeType, quality);
            resolve(dataUrlToBlob(fallbackUrl));
          } catch (err) {
            reject(err);
          }
        },
        mimeType,
        quality
      );
      return;
    }

    try {
      const fallbackUrl = canvas.toDataURL(mimeType, quality);
      resolve(dataUrlToBlob(fallbackUrl));
    } catch (err) {
      reject(err);
    }
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('確認シート画像の Data URL 変換に失敗しました。'));
      }
    };
    reader.onerror = () => {
      reject(new Error('確認シート画像の読み込みに失敗しました。'));
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * URL または Data URL の画像を HTMLImageElement として読み込むヘルパー
 * （クライアント側専用）
 */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const trimmed = src.trim();
    if (!trimmed) {
      reject(new Error('画像URLが空です。'));
      return;
    }
    const img = new Image();
    const isInlineOrBlob =
      trimmed.startsWith('data:') || trimmed.startsWith('blob:');
    if (!isInlineOrBlob) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`画像の読み込みに失敗しました: ${trimmed.slice(0, 80)}`));
    img.src = trimmed;
  });
}

/**
 * 立体プレビュー＋展開図＋落款見本＋仕様表を1枚にまとめた軽量確認シートを生成する
 * （クライアント側専用：Blob 4MB 制限対策の自動 JPEG フォールバック付き）
 */
export async function buildConfirmSheetImage(
  input: ConfirmSheetInput
): Promise<ConfirmSheetResult> {
  if (typeof document === 'undefined') {
    throw new Error('確認シート画像の生成はブラウザ環境でのみ実行できます。');
  }

  const itemSpec = IRO_LAB_ITEM_SPECS[input.itemType];
  const requestedWidth =
    typeof input.outputWidth === 'number' && Number.isFinite(input.outputWidth)
      ? Math.round(input.outputWidth)
      : BASE_WIDTH;
  const outputWidth = Math.min(1800, Math.max(800, requestedWidth));
  const scale = outputWidth / BASE_WIDTH;
  const outputHeight = Math.round(BASE_HEIGHT * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas コンテキストの初期化に失敗しました。');
  }

  ctx.save();
  ctx.scale(scale, scale);

  // 背景（JPEG変換時も透明が黒くならないよう必ず不透明塗りで初期化）
  ctx.fillStyle = '#f4f4f0';
  ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

  // 上部ヘッダー（高さ 84px）
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, BASE_WIDTH, 84);

  ctx.fillStyle = '#d4af37';
  ctx.font = `700 13px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('イロラボ / IRO-LAB', 28, 17);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillText(`注文確認シート｜${itemSpec.label}`, 28, 38);

  // 右上デザインIDバッジ
  const badgeW = 330;
  const badgeH = 50;
  const badgeX = BASE_WIDTH - badgeW - 28;
  const badgeY = 17;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 6);
  ctx.fillStyle = '#27272a';
  ctx.fill();
  ctx.strokeStyle = '#52525b';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#a1a1aa';
  ctx.font = `700 10px ${FONT_SANS}`;
  ctx.fillText('デザインID（MakeShop照合用）', badgeX + 12, badgeY + 9);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 17px ${FONT_MONO}`;
  ctx.fillText(input.designId.trim(), badgeX + 12, badgeY + 25);

  // メイン2カラム（y: 108〜572、高さ 464px）
  const padX = 28;
  const gapX = 24;
  const colW = (BASE_WIDTH - padX * 2 - gapX) / 2; // 560
  const mainY = 108;
  const mainH = 464;

  // 左：立体プレビュー
  const previewBox = drawCardFrame(
    ctx,
    padX,
    mainY,
    colW,
    mainH,
    input.previewCaption?.trim() || '立体プレビュー'
  );
  const previewDrawn = drawSourceContained(
    ctx,
    input.previewSource,
    previewBox.contentX,
    previewBox.contentY,
    previewBox.contentW,
    previewBox.contentH,
    6
  );
  if (!previewDrawn) {
    drawPlaceholderMessage(
      ctx,
      previewBox.contentX,
      previewBox.contentY,
      previewBox.contentW,
      previewBox.contentH,
      '立体プレビュー画像なし'
    );
  }

  // 右上：展開図（高さ 256px）
  const rightX = padX + colW + gapX;
  const flatH = 256;
  const flatBox = drawCardFrame(
    ctx,
    rightX,
    mainY,
    colW,
    flatH,
    input.flatCaption?.trim() || '展開図（平面データイメージ）'
  );
  const flatDrawn = drawSourceContained(
    ctx,
    input.flatSource,
    flatBox.contentX,
    flatBox.contentY,
    flatBox.contentW,
    flatBox.contentH,
    6
  );
  if (!flatDrawn) {
    drawPlaceholderMessage(
      ctx,
      flatBox.contentX,
      flatBox.contentY,
      flatBox.contentW,
      flatBox.contentH,
      '展開図イメージなし（工場PCの ?print=1 URL で原寸復元）'
    );
  }

  // 右下：落款見本（高さ 190px）
  const hankoY = mainY + flatH + 18;
  const hankoH = mainH - flatH - 18; // 190
  const defaultHankoCaption =
    input.itemType === 'zori'
      ? '落款・仕様メモ'
      : '落款プレート見本（13.0×3.6cm／端から3.0cm内側）';
  const hankoBox = drawCardFrame(
    ctx,
    rightX,
    hankoY,
    colW,
    hankoH,
    input.hankoCaption?.trim() || defaultHankoCaption
  );
  const hankoDrawn =
    input.itemType !== 'zori' &&
    drawSourceContained(
      ctx,
      input.hankoSource,
      hankoBox.contentX,
      hankoBox.contentY,
      hankoBox.contentW,
      hankoBox.contentH,
      4
    );
  if (!hankoDrawn) {
    drawFallbackHankoPlate(
      ctx,
      hankoBox.contentX,
      hankoBox.contentY,
      hankoBox.contentW,
      hankoBox.contentH,
      input.itemType,
      input.designId.trim(),
      input.hankoText ?? ''
    );
  }

  // 下部：仕様サマリー枠（y: 590〜846、高さ 256px）
  const summaryY = mainY + mainH + 18; // 590
  const summaryH = 256;
  const summaryW = BASE_WIDTH - padX * 2;
  const summaryBox = drawCardFrame(
    ctx,
    padX,
    summaryY,
    summaryW,
    summaryH,
    'ご注文仕様・製作バッチ確認'
  );

  const summarySplitX = summaryBox.contentX + 540;
  ctx.beginPath();
  ctx.moveTo(summarySplitX - 16, summaryBox.contentY + 4);
  ctx.lineTo(summarySplitX - 16, summaryBox.contentY + summaryBox.contentH - 4);
  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 1;
  ctx.stroke();

  const dimensions = input.dimensions?.trim() || itemSpec.dimensions;
  const priceLabel = input.priceTaxIncluded?.trim() || itemSpec.priceTaxIncluded;
  const batchSchedule = input.batchSchedule?.trim() || resolveOrderBatchSchedule();
  const titleText = input.title.trim() || `${itemSpec.label}カスタムデザイン`;

  const leftRows: ConfirmSheetSpecLine[] = [
    { label: 'デザイン名', value: titleText },
    { label: '品目 / 寸法', value: `${itemSpec.label}（${dimensions}）` },
    { label: '価格目安', value: priceLabel },
  ];
  if (input.layoutLabel?.trim()) {
    leftRows.push({ label: '柄配置', value: input.layoutLabel.trim() });
  }
  if (input.hankoText?.trim()) {
    leftRows.push({ label: '落款刻印', value: input.hankoText.trim() });
  }
  leftRows.push({ label: '発送枠目安', value: batchSchedule });

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  let cursorY = summaryBox.contentY + 6;
  for (let i = 0; i < leftRows.length; i += 1) {
    const row = leftRows[i];
    ctx.fillStyle = '#71717a';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillText(row.label, summaryBox.contentX + 4, cursorY);

    ctx.fillStyle = '#18181b';
    ctx.font = `600 13px ${FONT_SANS}`;
    const used = drawWrappedText(
      ctx,
      row.value,
      summaryBox.contentX + 94,
      cursorY - 0.5,
      414,
      18,
      row.label === '発送枠目安' ? 2 : 1
    );
    cursorY += Math.max(1, used) * 19 + 7;
  }

  // 右側：配色・柄などの明細＋生成日時
  const rightDetailX = summarySplitX + 4;
  const rightDetailW = summaryBox.contentX + summaryBox.contentW - rightDetailX - 4;
  let rightY = summaryBox.contentY + 6;

  const specLines = (input.specLines ?? [])
    .map((line) => ({
      label: line.label.trim(),
      value: line.value.trim(),
    }))
    .filter((line) => line.label && line.value)
    .slice(0, 7);

  if (specLines.length > 0) {
    for (let i = 0; i < specLines.length; i += 1) {
      const line = specLines[i];
      ctx.fillStyle = '#71717a';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillText(line.label, rightDetailX, rightY);

      ctx.fillStyle = '#18181b';
      ctx.font = `500 12.5px ${FONT_SANS}`;
      const used = drawWrappedText(
        ctx,
        line.value,
        rightDetailX + 104,
        rightY,
        rightDetailW - 104,
        17,
        1
      );
      rightY += Math.max(1, used) * 18 + 5;
    }
  } else {
    ctx.fillStyle = '#71717a';
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.fillText('詳細パラメータは工場PC用 ?print=1 URL に保持されています。', rightDetailX, rightY);
    rightY += 26;
  }

  if (input.note?.trim()) {
    const noteY = Math.max(rightY + 4, summaryBox.contentY + summaryBox.contentH - 54);
    ctx.fillStyle = '#8b1e2a';
    ctx.font = `700 11.5px ${FONT_SANS}`;
    drawWrappedText(ctx, `備考：${input.note.trim()}`, rightDetailX, noteY, rightDetailW, 16, 2);
  }

  ctx.fillStyle = '#71717a';
  ctx.font = `400 11px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `CREATED: ${formatJstTimestamp()}`,
    summaryBox.contentX + summaryBox.contentW - 4,
    summaryBox.contentY + summaryBox.contentH - 16
  );

  // 最下部フッター（y: 846〜900）
  ctx.fillStyle = '#52525b';
  ctx.font = `500 11.5px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '※本画像は確認用の軽量シートです。締切後に工場PCでメール内の ?print=1 URL を開き、150dpi原寸PNGを書き出してください。',
    BASE_WIDTH / 2,
    874
  );

  ctx.restore();

  // PNG 優先で書き出し、上限超過時は JPEG に自動フォールバック
  let mimeType: 'image/png' | 'image/jpeg' = input.preferJpeg ? 'image/jpeg' : 'image/png';
  let blob: Blob;

  try {
    if (input.preferJpeg) {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
    } else {
      blob = await canvasToBlob(canvas, 'image/png');
      if (blob.size > MAX_SHEET_BYTES) {
        mimeType = 'image/jpeg';
        blob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
      }
    }

    if (blob.size > MAX_SHEET_BYTES) {
      mimeType = 'image/jpeg';
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.72);
    }
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : '';
    throw new Error(
      `確認シート画像の書き出しに失敗しました（外部画像のCORS制限の可能性があります）。${detail ? ` / ${detail}` : ''}`
    );
  }

  if (blob.size > MAX_SHEET_BYTES) {
    throw new Error(
      `確認シート画像のサイズが大きすぎます（${(blob.size / (1024 * 1024)).toFixed(2)}MB）。outputWidth を下げて再試行してください。`
    );
  }

  const dataUrl = await blobToDataUrl(blob);
  const safeId = input.designId
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'png';

  return {
    blob,
    dataUrl,
    mimeType,
    size: blob.size,
    width: outputWidth,
    height: outputHeight,
    filename: `${safeId || `irolab-${input.itemType}`}-sheet.${ext}`,
  };
}

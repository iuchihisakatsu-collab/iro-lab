// app/lib/orders/makeshop.ts
export type IroLabItemType = 'obiage' | 'haneri' | 'zori';

export interface IroLabItemSpec {
  itemType: IroLabItemType;
  label: string;
  fullLabel: string;
  dimensions: string;
  priceTaxIncluded: string;
  priceNumber: number | null;
  idPrefix: string;
  routePath: string;
  blobFolder: string;
}

export const IRO_LAB_ITEM_SPECS: Record<IroLabItemType, IroLabItemSpec> = {
  obiage: {
    itemType: 'obiage',
    label: '帯揚げ',
    fullLabel: '帯揚げ（27×180cm）',
    dimensions: '27×180cm',
    priceTaxIncluded: '7,700円（税込）',
    priceNumber: 7700,
    idPrefix: 'OB',
    routePath: '/obiage',
    blobFolder: 'iro-lab/orders/obiage',
  },
  haneri: {
    itemType: 'haneri',
    label: '半衿',
    fullLabel: '半衿（16×110cm）',
    dimensions: '16×110cm',
    priceTaxIncluded: '4,950円（税込）',
    priceNumber: 4950,
    idPrefix: 'HN',
    routePath: '/haneri',
    blobFolder: 'iro-lab/orders/haneri',
  },
  zori: {
    itemType: 'zori',
    label: '草履',
    fullLabel: '草履（鼻緒：塩瀬／裏地・ツボ：オフホワイト #e2ded3 固定）',
    dimensions: '10×50cm',
    priceTaxIncluded: '22,000円（税込）',
    priceNumber: 22000,
    idPrefix: 'ZR',
    routePath: '/zori',
    blobFolder: 'iro-lab/orders/zori',
  },
};

export interface UploadSheetResult {
  url: string;
  pathname: string;
  contentType: string;
  size: number;
}

export interface SendOrderEmailInput {
  designId: string;
  title: string;
  itemType: IroLabItemType;
  sheetImageUrl: string;
  printUrl?: string;
  printPath?: string;
  specParam?: string;
  specSummary?: string;
  layoutLabel?: string;
  dimensions?: string;
  priceTaxIncluded?: string;
  hankoText?: string;
  note?: string;
  replyTo?: string;
  details?: Record<string, string | number | boolean | null | undefined>;
}

export interface SendOrderEmailResult {
  success: boolean;
  id: string | null;
  designId: string;
  itemType: string;
  batchSchedule: string;
}

export interface SubmitIroLabOrderInput {
  itemType: IroLabItemType;
  title: string;
  /** 確認シートPNG（Data URL または Blob のどちらか必須） */
  sheetDataUrl?: string;
  sheetBlob?: Blob;
  /** 省略時は自動採番（例：IRO-OB-20261219-A3F9K） */
  designId?: string;
  /** 工場PC復元用 ?print=1&spec=... の spec 値 */
  specParam?: string;
  /** 工場PC用URLを直接渡す場合（任意） */
  printUrl?: string;
  /** 工場PC用パスを直接渡す場合（任意） */
  printPath?: string;
  specSummary?: string;
  layoutLabel?: string;
  dimensions?: string;
  priceTaxIncluded?: string;
  hankoText?: string;
  note?: string;
  replyTo?: string;
  details?: Record<string, string | number | boolean | null | undefined>;
  /** MakeShop商品URLを上書きしたい場合（任意） */
  makeshopBaseUrl?: string;
  /** true（既定）のときメール送信に失敗したらエラーで停止 */
  requireEmailSuccess?: boolean;
}

export interface SubmitIroLabOrderResult {
  designId: string;
  sheetImageUrl: string;
  sheetPathname: string;
  printUrl: string;
  makeshopUrl: string;
  makeshopConfigured: boolean;
  emailSent: boolean;
  emailId: string | null;
  emailError: string | null;
  batchSchedule: string;
}

const SAFE_ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function isValidHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function randomCode(length: number): string {
  const result: string[] = [];
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    const values = new Uint32Array(length);
    globalThis.crypto.getRandomValues(values);
    for (let i = 0; i < length; i += 1) {
      result.push(SAFE_ID_CHARS[values[i] % SAFE_ID_CHARS.length]);
    }
    return result.join('');
  }
  for (let i = 0; i < length; i += 1) {
    result.push(SAFE_ID_CHARS[Math.floor(Math.random() * SAFE_ID_CHARS.length)]);
  }
  return result.join('');
}

function getJstDateParts(now = new Date()): {
  year: number;
  month: number;
  day: number;
  yyyymmdd: string;
} {
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const find = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const yearStr = find('year');
  const monthStr = find('month').padStart(2, '0');
  const dayStr = find('day').padStart(2, '0');

  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
    yyyymmdd: `${yearStr}${monthStr}${dayStr}`,
  };
}

/**
 * 確定済みの月次締切・発送予定ルール（JST基準）を返す
 * ・帯揚げ / 半衿：第1回〜2027/1/31 → 2027年2月下旬ごろ順次発送
 * ・草履（納期約2ヶ月）：年内注文 → 2027年2月末ごろ ／ 1月注文 → 2027年3月末ごろ順次発送
 */
export function resolveOrderBatchSchedule(
  now = new Date(),
  itemType?: IroLabItemType
): string {
  const { year, month, day } = getJstDateParts(now);
  const yyyymmdd = year * 10000 + month * 100 + day;

  if (itemType === 'zori') {
    if (yyyymmdd <= 20261231) {
      return '年内ご注文分（〜2026年12月31日 23:59決済完了分）→ 2027年2月末ごろ順次発送予定（納期約2ヶ月）';
    }
    if (yyyymmdd <= 20270131) {
      return '1月ご注文分（2027年1月1日〜1月31日 23:59決済完了分）→ 2027年3月末ごろ順次発送予定（納期約2ヶ月）';
    }

    const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const shipYear = month + 2 > 12 ? year + 1 : year;
    const shipMonth = ((month + 1) % 12) + 1;
    return `${year}年${month}月1日〜${month}月${lastDayOfMonth}日 23:59決済完了分 → ${shipYear}年${shipMonth}月末ごろ順次発送予定（納期約2ヶ月）`;
  }

  if (yyyymmdd <= 20270131) {
    return '第1回：〜2027年1月31日(日) 23:59決済完了分 → 2027年2月下旬ごろ順次発送予定';
  }
  if (yyyymmdd <= 20270228) {
    return '第2回：2027年2月1日(月)〜2月28日(日) 23:59決済完了分 → 2027年4月上旬ごろ順次発送予定';
  }

  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const shipYear = month + 2 > 12 ? year + 1 : year;
  const shipMonth = ((month + 1) % 12) + 1;
  const isSlideMonth = shipMonth === 1 || shipMonth === 5;
  const timingLabel = isSlideMonth ? '中旬ごろ（年末年始・GWスライド）' : '上旬ごろ';

  return `${year}年${month}月1日〜${month}月${lastDayOfMonth}日 23:59決済完了分 → ${shipYear}年${shipMonth}月${timingLabel}順次発送予定`;
}

/**
 * 品目ごとの月次締切・発送予定ルールを返す
 */
export function resolveItemBatchSchedule(
  itemType: IroLabItemType,
  now = new Date()
): string {
  return resolveOrderBatchSchedule(now, itemType);
}

/**
 * 名入れ欄（#namePrint）および工房照合に使うデザインIDを生成する
 * 例：IRO-OB-20261219-A3F9K
 */
export function generateDesignId(itemType: IroLabItemType, now = new Date()): string {
  const spec = IRO_LAB_ITEM_SPECS[itemType];
  const { yyyymmdd } = getJstDateParts(now);
  const suffix = randomCode(5);
  return `IRO-${spec.idPrefix}-${yyyymmdd}-${suffix}`;
}

/**
 * iro-lab の基準URL（環境変数優先、なければ現在のブラウザorigin）を返す
 */
export function getIroLabBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_IRO_LAB_BASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  if (configured && isValidHttpUrl(configured)) {
    return configured;
  }
  if (typeof window !== 'undefined' && isValidHttpUrl(window.location.origin)) {
    return window.location.origin;
  }
  return '';
}

/**
 * MakeShop商品ページの基本URLを環境変数から取得する
 * （Next.js のクライアント埋め込みに対応するため個別参照）
 */
export function getMakeshopProductBaseUrl(itemType: IroLabItemType): string {
  let raw = '';
  if (itemType === 'obiage') {
    raw = (process.env.NEXT_PUBLIC_MAKESHOP_OBIAGE_URL ?? '').trim();
  } else if (itemType === 'haneri') {
    raw = (process.env.NEXT_PUBLIC_MAKESHOP_HANERI_URL ?? '').trim();
  } else if (itemType === 'zori') {
    raw = (process.env.NEXT_PUBLIC_MAKESHOP_ZORI_URL ?? '').trim();
  }
  return isValidHttpUrl(raw) ? raw : '';
}

/**
 * 工場PC用 ?print=1&spec=... URL を組み立てる
 */
export function buildFactoryPrintUrl(
  itemType: IroLabItemType,
  specParam: string,
  originOverride?: string
): string {
  const trimmedSpec = specParam.trim();
  if (!trimmedSpec) return '';
  const origin = (originOverride ?? getIroLabBaseUrl()).trim().replace(/\/+$/, '');
  const path = IRO_LAB_ITEM_SPECS[itemType].routePath;
  const query = `?print=1&spec=${encodeURIComponent(trimmedSpec)}`;
  return origin && isValidHttpUrl(origin) ? `${origin}${path}${query}` : `${path}${query}`;
}

/**
 * MakeShop遷移URLを組み立てる
 * 既存のクエリパラメータを維持したまま design_id / title / image_url / item_type を付与する
 */
export function buildMakeshopRedirectUrl(params: {
  itemType: IroLabItemType;
  designId: string;
  title: string;
  imageUrl: string;
  baseUrlOverride?: string;
}): { url: string; configured: boolean } {
  const baseUrl = (params.baseUrlOverride ?? '').trim() || getMakeshopProductBaseUrl(params.itemType);
  if (!baseUrl || !isValidHttpUrl(baseUrl)) {
    return { url: '', configured: false };
  }

  const target = new URL(baseUrl);
  target.searchParams.set('design_id', params.designId.trim());
  target.searchParams.set('title', (params.title.trim() || '無題デザイン').slice(0, 100));
  if (params.imageUrl.trim() && isValidHttpUrl(params.imageUrl.trim())) {
    target.searchParams.set('image_url', params.imageUrl.trim());
  }
  target.searchParams.set('item_type', params.itemType);

  return { url: target.toString(), configured: true };
}

/**
 * Data URL（data:image/png;base64,...）を Blob に変換する（ブラウザ安全）
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const trimmed = dataUrl.trim();
  const match = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) {
    throw new Error('確認シート画像の形式が不正です（Data URL を確認してください）。');
  }

  const mimeType = match[1].trim().toLowerCase() || 'image/png';
  const base64Body = match[2].replace(/\s+/g, '');
  const binary = atob(base64Body);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Blob([buffer], { type: mimeType });
}

function getExtensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower === 'image/jpeg' || lower === 'image/jpg') return 'jpg';
  if (lower === 'image/webp') return 'webp';
  return 'png';
}

async function parseJsonResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  const rawText = await res.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const serverError =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : '';
    throw new Error(serverError || `${fallbackMessage}（HTTP ${res.status}）`);
  }

  if (parsed === null) {
    throw new Error(`${fallbackMessage}（応答のJSON解析に失敗しました）`);
  }

  return parsed as T;
}

/**
 * 確認シート画像を /api/upload-blob へ multipart/form-data でアップロードする
 */
export async function uploadOrderSheetToBlob(params: {
  itemType: IroLabItemType;
  designId: string;
  sheetBlob?: Blob;
  sheetDataUrl?: string;
  filename?: string;
}): Promise<UploadSheetResult> {
  const spec = IRO_LAB_ITEM_SPECS[params.itemType];
  let blob: Blob;

  if (params.sheetBlob) {
    blob = params.sheetBlob;
  } else if (params.sheetDataUrl) {
    blob = dataUrlToBlob(params.sheetDataUrl);
  } else {
    throw new Error('確認シート画像データがありません。');
  }

  const mimeType = blob.type || 'image/png';
  const ext = getExtensionFromMime(mimeType);
  const safeBaseName = (params.filename || `${params.designId}-sheet`).replace(/\.[^/.]+$/, '');
  const filename = `${safeBaseName}.${ext}`;
  const file = new File([blob], filename, { type: mimeType });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('filename', filename);
  formData.append('folder', spec.blobFolder);

  const res = await fetch('/api/upload-blob', {
    method: 'POST',
    body: formData,
  });

  return parseJsonResponse<UploadSheetResult>(
    res,
    '確認シート画像の保存に失敗しました'
  );
}

/**
 * /api/send-email へ工房宛の注文確認メール送信リクエストを送る
 */
export async function sendOrderNotificationEmail(
  input: SendOrderEmailInput
): Promise<SendOrderEmailResult> {
  const spec = IRO_LAB_ITEM_SPECS[input.itemType];
  const cleanedDetails: Record<string, string | number | boolean> = {};
  if (input.details) {
    for (const [key, value] of Object.entries(input.details)) {
      if (value !== null && value !== undefined && value !== '') {
        cleanedDetails[key] = value;
      }
    }
  }

  const payload = {
    designId: input.designId,
    title: input.title.trim() || '無題デザイン',
    itemType: input.itemType,
    imageUrl: input.sheetImageUrl,
    sheetImageUrl: input.sheetImageUrl,
    printUrl: input.printUrl ?? '',
    printPath: input.printPath ?? '',
    specParam: input.specParam ?? '',
    specSummary: input.specSummary ?? '',
    layoutLabel: input.layoutLabel ?? '',
    dimensions: input.dimensions ?? spec.dimensions,
    priceTaxIncluded: input.priceTaxIncluded ?? spec.priceTaxIncluded,
    hankoText: input.hankoText ?? '',
    note: input.note ?? '',
    replyTo: input.replyTo ?? '',
    details: cleanedDetails,
  };

  const res = await fetch('/api/send-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  return parseJsonResponse<SendOrderEmailResult>(
    res,
    '工房への確認メール送信に失敗しました'
  );
}

/**
 * 注文ボタン押下時の一連の処理をまとめて実行する
 * 1. デザインID採番
 * 2. 確認シートPNGを Vercel Blob（Public）へ保存
 * 3. /api/send-email で工房へメール送信
 * 4. MakeShop遷移URLを組み立てて返す
 */
export async function submitIroLabOrder(
  input: SubmitIroLabOrderInput
): Promise<SubmitIroLabOrderResult> {
  const spec = IRO_LAB_ITEM_SPECS[input.itemType];
  const designId = (input.designId ?? '').trim() || generateDesignId(input.itemType);
  const title = input.title.trim() || `カスタム${spec.label}`;
  const requireEmailSuccess = input.requireEmailSuccess ?? true;

  const upload = await uploadOrderSheetToBlob({
    itemType: input.itemType,
    designId,
    sheetBlob: input.sheetBlob,
    sheetDataUrl: input.sheetDataUrl,
  });

  const resolvedPrintUrl =
    (input.printUrl ?? '').trim() ||
    (input.specParam ? buildFactoryPrintUrl(input.itemType, input.specParam) : '');

  let emailSent = false;
  let emailId: string | null = null;
  let emailError: string | null = null;
  let batchSchedule = resolveItemBatchSchedule(input.itemType);

  try {
    const emailRes = await sendOrderNotificationEmail({
      designId,
      title,
      itemType: input.itemType,
      sheetImageUrl: upload.url,
      printUrl: resolvedPrintUrl,
      printPath: input.printPath,
      specParam: input.specParam,
      specSummary: input.specSummary,
      layoutLabel: input.layoutLabel,
      dimensions: input.dimensions ?? spec.dimensions,
      priceTaxIncluded: input.priceTaxIncluded ?? spec.priceTaxIncluded,
      hankoText: input.hankoText,
      note: input.note,
      replyTo: input.replyTo,
      details: input.details,
    });
    emailSent = Boolean(emailRes.success);
    emailId = emailRes.id ?? null;
    if (emailRes.batchSchedule && input.itemType !== 'zori') {
      batchSchedule = emailRes.batchSchedule;
    }
  } catch (err: unknown) {
    emailError =
      err instanceof Error ? err.message : '工房への確認メール送信に失敗しました。';
    if (requireEmailSuccess) {
      throw new Error(emailError);
    }
  }

  const makeshop = buildMakeshopRedirectUrl({
    itemType: input.itemType,
    designId,
    title,
    imageUrl: upload.url,
    baseUrlOverride: input.makeshopBaseUrl,
  });

  return {
    designId,
    sheetImageUrl: upload.url,
    sheetPathname: upload.pathname,
    printUrl: resolvedPrintUrl,
    makeshopUrl: makeshop.url,
    makeshopConfigured: makeshop.configured,
    emailSent,
    emailId,
    emailError,
    batchSchedule,
  };
}

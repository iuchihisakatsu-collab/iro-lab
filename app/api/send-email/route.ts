// app/api/send-email/route.ts
import { NextResponse } from 'next/server';
import { Resend } from 'resend';

export const runtime = 'nodejs';

type ItemType =
  | 'obiage'
  | 'haneri'
  | 'zori'
  | 'hanhaba'
  | 'kyobukuro'
  | 'kimono_hitoe'
  | 'kimono_awase'
  | string;

interface SendOrderEmailPayload {
  designId?: unknown;
  komonId?: unknown;
  title?: unknown;
  itemType?: unknown;
  imageUrl?: unknown;
  sheetImageUrl?: unknown;
  printUrl?: unknown;
  printPath?: unknown;
  specParam?: unknown;
  specSummary?: unknown;
  layoutLabel?: unknown;
  dimensions?: unknown;
  priceTaxIncluded?: unknown;
  hankoText?: unknown;
  note?: unknown;
  replyTo?: unknown;
  details?: unknown;
}

const ITEM_TYPE_LABEL_MAP: Record<string, string> = {
  obiage: '帯揚げ（27×180cm）',
  haneri: '半衿（16×110cm）',
  zori: '草履（鼻緒：塩瀬／裏地・ツボ：オフホワイト #e2ded3 固定）',
  hanhaba: '半幅帯・角帯（随時受注生産・納期約2ヶ月）',
  kyobukuro: '京袋帯（随時受注生産・納期約2ヶ月）',
  kimono_hitoe: '単衣着物・浴衣（木綿／東レ セオα・随時受注生産・納期約3ヶ月）',
  kimono_awase: '袷着物（東レ シルジェリー・随時受注生産・納期約3ヶ月）',
};

const ITEM_DEFAULT_PRICE_MAP: Record<string, string> = {
  obiage: '7,700円（税込）',
  haneri: '4,950円（税込）',
  zori: '22,000円（税込）',
  hanhaba: '16,500円（税込）',
  kyobukuro: '28,600円（税込）',
  kimono_hitoe: '49,500円（税込）',
  kimono_awase: '66,000円（税込）',
};

const TEXTILE_MASTER_ITEMS = new Set([
  'hanhaba',
  'kyobukuro',
  'kimono_hitoe',
  'kimono_awase',
]);

function asTrimmedString(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeEmailList(rawEnv: string | undefined): string[] {
  if (!rawEnv) return [];
  return rawEnv
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry.includes('@'));
}

function getRequestOrigin(req: Request): string {
  const configured = asTrimmedString(process.env.IRO_LAB_BASE_URL, 300).replace(/\/+$/, '');
  if (configured && isSafeHttpUrl(configured)) {
    return configured;
  }
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  if (host) {
    const candidate = `${proto}://${host}`;
    if (isSafeHttpUrl(candidate)) return candidate;
  }
  return '';
}

function resolvePrintUrl(
  req: Request,
  itemType: ItemType,
  rawPrintUrl: string,
  rawPrintPath: string,
  rawSpecParam: string
): string {
  if (rawPrintUrl && isSafeHttpUrl(rawPrintUrl)) {
    return rawPrintUrl;
  }

  const origin = getRequestOrigin(req);
  if (!origin) return '';

  if (rawPrintPath) {
    const safePath = rawPrintPath.startsWith('/') ? rawPrintPath : `/${rawPrintPath}`;
    const candidate = `${origin}${safePath}`;
    return isSafeHttpUrl(candidate) ? candidate : '';
  }

  if (rawSpecParam) {
    const routePath =
      itemType === 'haneri'
        ? '/haneri'
        : itemType === 'zori'
          ? '/zori'
          : itemType === 'kimono_hitoe' || itemType === 'kimono_awase'
            ? '/kimono'
            : itemType === 'hanhaba' || itemType === 'kyobukuro'
              ? '/'
              : '/obiage';
    const candidate = `${origin}${routePath}?print=1&spec=${encodeURIComponent(rawSpecParam)}`;
    return isSafeHttpUrl(candidate) ? candidate : '';
  }

  return '';
}

function getJstDateParts(now = new Date()): {
  year: number;
  month: number;
  day: number;
  formatted: string;
} {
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

  const year = Number(find('year'));
  const month = Number(find('month'));
  const day = Number(find('day'));
  const hour = find('hour');
  const minute = find('minute');

  return {
    year,
    month,
    day,
    formatted: `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')} ${hour}:${minute} JST`,
  };
}

function resolveBatchSchedule(
  year: number,
  month: number,
  day: number,
  itemType: ItemType
): string {
  if (itemType === 'hanhaba' || itemType === 'kyobukuro') {
    return '随時受注生産（ご注文確定から約2ヶ月でお届け予定）';
  }
  if (itemType === 'kimono_hitoe' || itemType === 'kimono_awase') {
    return '随時受注生産（ご注文確定から約3ヶ月でお届け予定）';
  }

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

function formatDetailEntries(details: unknown): Array<{ key: string; value: string }> {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    return [];
  }
  const entries: Array<{ key: string; value: string }> = [];
  for (const [rawKey, rawValue] of Object.entries(details as Record<string, unknown>)) {
    const key = asTrimmedString(rawKey, 80);
    if (!key) continue;
    let value = '';
    if (typeof rawValue === 'string') {
      value = asTrimmedString(rawValue, 500);
    } else if (typeof rawValue === 'number' || typeof rawValue === 'boolean') {
      value = String(rawValue);
    }
    if (value) {
      entries.push({ key, value });
    }
  }
  return entries.slice(0, 30);
}

export async function POST(req: Request) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          'RESEND_API_KEY が設定されていません。Vercel の Environment Variables（Production / Preview）に追加してください。',
      },
      { status: 500 }
    );
  }

  const toList = normalizeEmailList(
    process.env.ORDER_EMAIL_TO || process.env.WORKSHOP_EMAIL_TO
  );
  if (toList.length === 0) {
    return NextResponse.json(
      {
        error:
          '送信先メールアドレス（ORDER_EMAIL_TO）が設定されていません。Vercel の Environment Variables に追加してください。',
      },
      { status: 500 }
    );
  }

  const fromAddress =
    process.env.ORDER_EMAIL_FROM?.trim() || 'iro-lab <onboarding@resend.dev>';

  try {
    const body = (await req.json()) as SendOrderEmailPayload;

    const designId =
      asTrimmedString(body.designId, 120) || asTrimmedString(body.komonId, 120);
    if (!designId) {
      return NextResponse.json(
        { error: 'デザインID（designId）が指定されていません。' },
        { status: 400 }
      );
    }

    const itemType = asTrimmedString(body.itemType, 40) || 'obiage';
    const isTextileMaster = TEXTILE_MASTER_ITEMS.has(itemType);
    const itemLabel = ITEM_TYPE_LABEL_MAP[itemType] || itemType;
    const title = asTrimmedString(body.title, 200) || '（無題）';
    const imageUrl =
      asTrimmedString(body.sheetImageUrl, 2000) || asTrimmedString(body.imageUrl, 2000);
    const safeImageUrl = isSafeHttpUrl(imageUrl) ? imageUrl : '';

    const rawPrintUrl = asTrimmedString(body.printUrl, 4000);
    const rawPrintPath = asTrimmedString(body.printPath, 4000);
    const rawSpecParam = asTrimmedString(body.specParam, 3500);
    const resolvedPrintUrl = resolvePrintUrl(
      req,
      itemType,
      rawPrintUrl,
      rawPrintPath,
      rawSpecParam
    );

    const specSummary = asTrimmedString(body.specSummary, 1500);
    const layoutLabel = asTrimmedString(body.layoutLabel, 120);
    const dimensions = asTrimmedString(body.dimensions, 160);
    const priceLabel =
      asTrimmedString(body.priceTaxIncluded, 80) ||
      ITEM_DEFAULT_PRICE_MAP[itemType] ||
      '未設定';
    const hankoText = asTrimmedString(body.hankoText, 120);
    const note = asTrimmedString(body.note, 1000);
    const replyToRaw = asTrimmedString(body.replyTo, 200);
    const replyTo = replyToRaw && replyToRaw.includes('@') ? replyToRaw : undefined;
    const detailEntries = formatDetailEntries(body.details);

    const jst = getJstDateParts();
    const batchSchedule = resolveBatchSchedule(jst.year, jst.month, jst.day, itemType);

    const subject = `【iro-lab受注確認】${itemLabel} / ${designId}（${title}）`;

    const infoRows: Array<{ label: string; value: string }> = [
      { label: 'デザインID', value: designId },
      { label: '品目', value: itemLabel },
      { label: 'デザイン名', value: title },
      { label: '販売価格目安', value: priceLabel },
      { label: '受信日時', value: jst.formatted },
      { label: isTextileMaster ? '製作・納期目安' : '締切・発送枠目安', value: batchSchedule },
    ];
    if (dimensions) infoRows.push({ label: '寸法・基準', value: dimensions });
    if (layoutLabel) infoRows.push({ label: '柄配置', value: layoutLabel });
    if (hankoText) infoRows.push({ label: '落款指定', value: hankoText });
    if (specSummary) infoRows.push({ label: '仕様メモ', value: specSummary });
    if (note) infoRows.push({ label: '備考', value: note });

    for (const entry of detailEntries) {
      infoRows.push({ label: entry.key, value: entry.value });
    }

    const rowsHtml = infoRows
      .map(
        (row) => `
          <tr>
            <th style="width:170px;text-align:left;padding:8px 10px;border:1px solid #e4e4e7;background:#f4f4f5;font-size:12px;color:#3f3f46;vertical-align:top;">
              ${escapeHtml(row.label)}
            </th>
            <td style="padding:8px 10px;border:1px solid #e4e4e7;font-size:13px;color:#18181b;word-break:break-all;white-space:pre-line;">
              ${escapeHtml(row.value)}
            </td>
          </tr>
        `
      )
      .join('');

    const imageHeading = isTextileMaster
      ? '40cm角マスター原画PNG（400mm×400mm／プリント用原寸データ）'
      : '確認シートPNG（立体プレビュー＋展開図＋落款見本）';

    const imageButtonLabel = isTextileMaster
      ? '40cm角マスター原画PNGを開く / 保存する'
      : '確認シート画像を開く / 保存する';

    const imageSectionHtml = safeImageUrl
      ? `
        <div style="margin:20px 0;padding:16px;border:1px solid #e4e4e7;background:#fafafa;">
          <p style="margin:0 0 10px;font-size:13px;font-weight:bold;color:#18181b;">${escapeHtml(imageHeading)}</p>
          <p style="margin:0 0 12px;">
            <a href="${escapeHtml(safeImageUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 16px;background:#18181b;color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;border-radius:4px;">
              ${escapeHtml(imageButtonLabel)}
            </a>
          </p>
          <img src="${escapeHtml(safeImageUrl)}" alt="デザイン画像" style="max-width:100%;height:auto;border:1px solid #d4d4d8;background:#ffffff;" />
        </div>
      `
      : `
        <div style="margin:20px 0;padding:12px 16px;border:1px solid #fca5a5;background:#fef2f2;color:#991b1b;font-size:12px;">
          デザイン画像のURLが添付されていません。デザインIDと仕様詳細をご確認ください。
        </div>
      `;

    const printSectionHtml = resolvedPrintUrl
      ? `
        <div style="margin:20px 0;padding:16px;border:2px solid #8b1e2a;background:#fffcfc;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:bold;color:#8b1e2a;">【工場PC用】150dpi原寸PNG 書き出しURL</p>
          <p style="margin:0 0 12px;font-size:12px;color:#3f3f46;line-height:1.6;">
            締切後、以下のURLを工場PCで開き、正式シリアル（例：202701-001）と製作年月（例：2027.02）を入力して書き出してください。
          </p>
          <p style="margin:0 0 10px;">
            <a href="${escapeHtml(resolvedPrintUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 16px;background:#8b1e2a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;border-radius:4px;">
              原寸書き出し画面（?print=1）を開く
            </a>
          </p>
          <p style="margin:0;font-size:11px;color:#52525b;word-break:break-all;">
            ${escapeHtml(resolvedPrintUrl)}
          </p>
        </div>
      `
      : isTextileMaster
        ? ''
        : `
        <div style="margin:20px 0;padding:12px 16px;border:1px solid #e4e4e7;background:#fafafa;color:#52525b;font-size:12px;">
          工場PC用 ?print=1 URL は未添付です（次工程で spec パラメータ連携を反映予定）。
        </div>
      `;

    const introText = isTextileMaster
      ? 'iro-lab の注文ボタンが押下されました。MakeShop 側の決済完了（名入れ欄のデザインID一致および選択オプション）を照合のうえ、随時受注生産として製作手配を進めてください。'
      : 'iro-lab の注文ボタンが押下されました。MakeShop 側の決済完了（名入れ欄のデザインID一致）を照合のうえ、月次バッチへ組み込んでください。';

    const html = `
      <div style="font-family:sans-serif;max-width:720px;margin:0 auto;color:#18181b;line-height:1.6;">
        <div style="background:#18181b;color:#ffffff;padding:14px 18px;">
          <p style="margin:0;font-size:12px;letter-spacing:1px;">iro-lab × MakeShop 注文確認通知</p>
        </div>
        <div style="padding:20px 18px;border:1px solid #e4e4e7;border-top:none;background:#ffffff;">
          <p style="margin:0 0 16px;font-size:13px;color:#27272a;">
            ${escapeHtml(introText)}
          </p>
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            ${rowsHtml}
          </table>
          ${printSectionHtml}
          ${imageSectionHtml}
        </div>
      </div>
    `;

    const textLines = [
      'iro-lab × MakeShop 注文確認通知',
      '',
      ...infoRows.map((row) => `${row.label}: ${row.value}`),
      '',
      `${isTextileMaster ? '40cm角マスター原画PNG' : '確認シートPNG'}: ${safeImageUrl || '未添付'}`,
      ...(resolvedPrintUrl ? [`工場PC用 ?print=1 URL: ${resolvedPrintUrl}`] : []),
    ];

    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: toList,
      subject,
      html,
      text: textLines.join('\n'),
      ...(replyTo ? { replyTo } : {}),
    });

    if (error) {
      console.error('[send-email] Resend API error:', error);
      return NextResponse.json(
        { error: error.message || 'メール送信に失敗しました。' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      id: data?.id ?? null,
      designId,
      itemType,
      batchSchedule,
    });
  } catch (err: unknown) {
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: 'リクエストJSONの形式が不正です。' },
        { status: 400 }
      );
    }
    console.error('[send-email] unexpected error:', err);
    return NextResponse.json(
      { error: 'メール送信処理中にエラーが発生しました。' },
      { status: 500 }
    );
  }
}

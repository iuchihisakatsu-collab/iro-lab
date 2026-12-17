import { NextResponse } from 'next/server';
import { Resend } from 'resend';

export const dynamic = 'force-dynamic';

const ITEM_LABELS: Record<string, string> = {
  hanhaba: '半幅帯',
  kyobukuro: '京袋帯',
  kimono: '着物',
  zori: '草履',
  haneri: '半襟',
  obiage: '帯揚げ',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    const toEnv = process.env.ORDER_NOTIFY_EMAIL;
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || '色の実験室 <onboarding@resend.dev>';

    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'RESEND_API_KEY が未設定です。' },
        { status: 500 }
      );
    }

    if (!toEnv) {
      return NextResponse.json(
        { success: false, error: 'ORDER_NOTIFY_EMAIL が未設定です。' },
        { status: 500 }
      );
    }

    const toList = toEnv
      .split(',')
      .map((addr) => addr.trim())
      .filter(Boolean);

    if (toList.length === 0) {
      return NextResponse.json(
        { success: false, error: 'ORDER_NOTIFY_EMAIL の値が空です。' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const {
      imageUrl = '',
      komonId = '',
      title = '（無題）',
      itemType = 'hanhaba',
      specSummary = '',
    } = body ?? {};

    if (!komonId) {
      return NextResponse.json(
        { success: false, error: 'komonId が指定されていません。' },
        { status: 400 }
      );
    }

    const itemLabel = ITEM_LABELS[String(itemType)] || String(itemType);
    const safeTitle = String(title || '（無題）');
    const safeKomonId = String(komonId);
    const safeSpec = String(specSummary || '');
    const safeImageUrl =
      typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl)
        ? imageUrl
        : '';

    const subject = `【色の実験室】${itemLabel} データ送信：${safeTitle} (${safeKomonId})`;

    const textLines = [
      '「色の実験室」から制作データが送信されました。',
      '',
      `ID: ${safeKomonId}`,
      `アイテム: ${itemLabel}`,
      `品名: ${safeTitle}`,
    ];
    if (safeSpec) {
      textLines.push('', '【仕様詳細】', safeSpec);
    }
    if (safeImageUrl) {
      textLines.push('', '【保存画像URL】', safeImageUrl);
    }

    const html = `
      <div style="font-family: sans-serif; color: #26211c; line-height: 1.6; max-width: 640px;">
        <h2 style="font-size: 16px; border-bottom: 1px solid #c9beaa; padding-bottom: 8px; margin-bottom: 16px;">
          色の実験室｜制作データ通知
        </h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
          <tr>
            <th style="text-align: left; padding: 6px 8px; border: 1px solid #c9beaa; background: #f6f1e6; width: 120px;">ID</th>
            <td style="padding: 6px 8px; border: 1px solid #c9beaa;">${escapeHtml(safeKomonId)}</td>
          </tr>
          <tr>
            <th style="text-align: left; padding: 6px 8px; border: 1px solid #c9beaa; background: #f6f1e6;">アイテム</th>
            <td style="padding: 6px 8px; border: 1px solid #c9beaa;">${escapeHtml(itemLabel)}</td>
          </tr>
          <tr>
            <th style="text-align: left; padding: 6px 8px; border: 1px solid #c9beaa; background: #f6f1e6;">品名</th>
            <td style="padding: 6px 8px; border: 1px solid #c9beaa;">${escapeHtml(safeTitle)}</td>
          </tr>
        </table>
        ${
          safeSpec
            ? `<div style="margin-bottom: 16px;">
                <p style="font-size: 13px; font-weight: bold; margin: 0 0 6px;">仕様詳細</p>
                <pre style="margin: 0; padding: 10px; background: #fbf8f1; border: 1px solid #c9beaa; font-size: 13px; white-space: pre-wrap; font-family: sans-serif;">${escapeHtml(safeSpec)}</pre>
              </div>`
            : ''
        }
        ${
          safeImageUrl
            ? `<div style="margin-top: 16px;">
                <p style="font-size: 13px; font-weight: bold; margin: 0 0 6px;">保存画像URL</p>
                <p style="font-size: 13px; margin: 0 0 10px; word-break: break-all;">
                  <a href="${escapeHtml(safeImageUrl)}">${escapeHtml(safeImageUrl)}</a>
                </p>
                <img src="${escapeHtml(safeImageUrl)}" alt="${escapeHtml(safeKomonId)}" style="max-width: 100%; border: 1px solid #c9beaa;" />
              </div>`
            : ''
        }
      </div>
    `;

    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: toList,
      subject,
      text: textLines.join('\n'),
      html,
    });

    if (error) {
      console.error('Resend send error:', error);
      return NextResponse.json(
        { success: false, error: error.message || 'メール送信に失敗しました。' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, id: data?.id });
  } catch (error: unknown) {
    console.error('Send email route error:', error);
    const message =
      error instanceof Error ? error.message : 'メール送信処理に失敗しました。';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

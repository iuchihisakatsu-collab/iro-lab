import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { base64Data, filename } = await req.json();

    if (!base64Data) {
      return NextResponse.json({ error: '画像データが空です。' }, { status: 400 });
    }

    let safeFilename = filename;
    if (
      !safeFilename ||
      safeFilename.trim() === '' ||
      safeFilename === '.png' ||
      safeFilename.startsWith('-')
    ) {
      safeFilename = `IRO-${Math.floor(1000 + Math.random() * 9000)}.png`;
    }

    let buffer: Buffer;
    if (/^data:image\/svg\+xml/i.test(base64Data)) {
      const isBase64 = /^data:image\/svg\+xml;base64,/i.test(base64Data);
      const payload = base64Data.replace(/^data:image\/svg\+xml(?:;[^,]*)?,/i, '');
      buffer = isBase64
        ? Buffer.from(payload, 'base64')
        : Buffer.from(decodeURIComponent(payload), 'utf-8');
      safeFilename = safeFilename.replace(/\.png$/i, '.svg');
    } else {
      const cleanBase64 = base64Data.replace(/^data:image\/[^;]+;base64,/i, '');
      buffer = Buffer.from(cleanBase64, 'base64');
    }

    const blob = await put(safeFilename, buffer, {
      access: 'public',
      contentType: safeFilename.toLowerCase().endsWith('.svg')
        ? 'image/svg+xml'
        : 'image/png',
    });

    return NextResponse.json({ url: blob.url });
  } catch (error: any) {
    console.error('Blob upload error:', error);
    return NextResponse.json(
      { error: error?.message || 'アップロード失敗' },
      { status: 500 }
    );
  }
}

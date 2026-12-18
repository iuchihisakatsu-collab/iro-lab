// app/api/upload-blob/route.ts
import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';

export const runtime = 'nodejs';

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4MB（Vercel 4.5MB 制限の手前で明示的に弾く）
const DEFAULT_FOLDER = 'iro-lab/orders';

const ALLOWED_CONTENT_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function normalizeContentType(rawType: string): string {
  const lower = rawType.trim().toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  return lower;
}

function getExtensionFromContentType(contentType: string): string {
  switch (contentType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/png':
    default:
      return 'png';
  }
}

function sanitizeFolder(rawFolder?: string | null): string {
  if (!rawFolder) return DEFAULT_FOLDER;
  const segments = rawFolder
    .split('/')
    .map((segment) =>
      segment
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)
    )
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..');

  return segments.length > 0 ? segments.join('/') : DEFAULT_FOLDER;
}

function sanitizeFilename(rawName: string | undefined | null, contentType: string): string {
  const ext = getExtensionFromContentType(contentType);
  const withoutExt = (rawName ?? '').trim().replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);

  return `${cleaned || `sheet-${Date.now()}`}.${ext}`;
}

function parseBase64Image(input: string): { buffer: Buffer; contentType: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('EMPTY_IMAGE_DATA');
  }

  const dataUrlMatch = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/);
  const contentType = dataUrlMatch
    ? normalizeContentType(dataUrlMatch[1])
    : 'image/png';
  const rawBase64 = (dataUrlMatch ? dataUrlMatch[2] : trimmed).replace(/\s+/g, '');

  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw new Error(`UNSUPPORTED_CONTENT_TYPE:${contentType}`);
  }

  if (!rawBase64) {
    throw new Error('EMPTY_IMAGE_DATA');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('EMPTY_IMAGE_DATA');
  }

  return { buffer, contentType };
}

export async function POST(req: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      {
        error:
          'BLOB_READ_WRITE_TOKEN が設定されていません。Vercel の Storage（Blob / Public）を接続し、再デプロイしてください。',
      },
      { status: 500 }
    );
  }

  try {
    const reqContentType = (req.headers.get('content-type') ?? '').toLowerCase();

    let buffer: Buffer;
    let contentType: string;
    let rawFilename: string | undefined;
    let rawFolder: string | undefined;

    if (reqContentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fileEntry = formData.get('file');
      const filenameEntry = formData.get('filename');
      const folderEntry = formData.get('folder');

      if (!(fileEntry instanceof File)) {
        return NextResponse.json(
          { error: 'file フィールドに画像ファイルを指定してください。' },
          { status: 400 }
        );
      }

      contentType = normalizeContentType(fileEntry.type);
      if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
        return NextResponse.json(
          { error: `非対応の画像形式です（${contentType || '不明'}）。PNG / JPEG / WebP を使用してください。` },
          { status: 400 }
        );
      }

      const arrayBuffer = await fileEntry.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
      rawFilename = typeof filenameEntry === 'string' ? filenameEntry : fileEntry.name;
      rawFolder = typeof folderEntry === 'string' ? folderEntry : undefined;
    } else {
      const body = (await req.json()) as {
        base64Data?: unknown;
        filename?: unknown;
        folder?: unknown;
      };

      if (typeof body.base64Data !== 'string' || !body.base64Data.trim()) {
        return NextResponse.json(
          { error: 'base64Data（画像データ）が指定されていません。' },
          { status: 400 }
        );
      }

      const parsed = parseBase64Image(body.base64Data);
      buffer = parsed.buffer;
      contentType = parsed.contentType;
      rawFilename = typeof body.filename === 'string' ? body.filename : undefined;
      rawFolder = typeof body.folder === 'string' ? body.folder : undefined;
    }

    if (buffer.length === 0) {
      return NextResponse.json(
        { error: '画像データが空です。' },
        { status: 400 }
      );
    }

    if (buffer.length > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          error: `画像サイズが上限（4MB）を超えています（現在約 ${(buffer.length / (1024 * 1024)).toFixed(2)}MB）。確認シートPNGの解像度・画質を下げて再試行してください。`,
        },
        { status: 413 }
      );
    }

    const folder = sanitizeFolder(rawFolder);
    const filename = sanitizeFilename(rawFilename, contentType);
    const pathname = `${folder}/${filename}`;

    const blob = await put(pathname, buffer, {
      access: 'public',
      contentType,
      addRandomSuffix: true,
    });

    return NextResponse.json({
      url: blob.url,
      pathname: blob.pathname,
      contentType,
      size: buffer.length,
    });
  } catch (err: unknown) {
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: 'リクエストJSONの形式が不正です。' },
        { status: 400 }
      );
    }

    if (err instanceof Error) {
      if (err.message === 'EMPTY_IMAGE_DATA') {
        return NextResponse.json(
          { error: '画像データのデコード結果が空でした。' },
          { status: 400 }
        );
      }
      if (err.message.startsWith('UNSUPPORTED_CONTENT_TYPE:')) {
        const badType = err.message.split(':')[1] || '不明';
        return NextResponse.json(
          { error: `非対応の画像形式です（${badType}）。PNG / JPEG / WebP を使用してください。` },
          { status: 400 }
        );
      }
    }

    console.error('[upload-blob] error:', err);
    return NextResponse.json(
      { error: 'Vercel Blob への画像アップロードに失敗しました。' },
      { status: 500 }
    );
  }
}

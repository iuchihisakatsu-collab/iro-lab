// app/components/KimonoObiLab.tsx
'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { DragEvent, MouseEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  generateCheckerSvg,
  generateDotSvg,
  generateGinghamSvg,
  generateGridSvg,
  generateStripeSvg,
  svgToHighResPng,
} from '../utils/geometricPatterns';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';
import { TRADITIONAL_COLORS, UNIVERSAL_SCALE_FACTOR } from '../lib/constants';
import { renderTiledGeometricPng } from '../lib/production/canvasRenderer';
import { processMakeshopOrder } from '../lib/orders/makeshop';
import LabHeader from './LabHeader';
import PreviewArea from './preview/PreviewArea';
import GeometricControlPanel from './controls/GeometricControlPanel';
import type { GeoPatternType } from './controls/GeometricControlPanel';

export type KimonoObiItemType = 'hanhaba' | 'kyobukuro' | 'kimono';

export interface KimonoObiLabProps {
  defaultItemType?: KimonoObiItemType;
  allowedItems?: KimonoObiItemType[];
}

interface HtmlToImageApi {
  toPng: (
    node: HTMLElement,
    options: { cacheBust: boolean; pixelRatio: number }
  ) => Promise<string>;
}

interface WindowWithHtmlToImage {
  htmlToImage?: HtmlToImageApi;
}

const ITEM_PREFIX: Record<KimonoObiItemType, string> = {
  hanhaba: 'HHB',
  kyobukuro: 'KBK',
  kimono: 'KMN',
};

const ITEM_LABELS: Record<KimonoObiItemType, string> = {
  hanhaba: '半幅帯（幅18cm）',
  kyobukuro: '京袋帯（幅34cm）',
  kimono: '着物（反物幅38cm）',
};

const INITIAL_BG_COLOR = '#f6f5ec'; // 生成
const INITIAL_PATTERN_COLOR = '#163b5c'; // 藍色
const INITIAL_LINE_WIDTH = 20;

const INITIAL_CHECKER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">' +
  '<rect width="40" height="40" fill="' +
  INITIAL_BG_COLOR +
  '"/>' +
  '<rect x="0" y="0" width="' +
  String(INITIAL_LINE_WIDTH) +
  '" height="' +
  String(INITIAL_LINE_WIDTH) +
  '" fill="' +
  INITIAL_PATTERN_COLOR +
  '"/>' +
  '<rect x="' +
  String(INITIAL_LINE_WIDTH) +
  '" y="' +
  String(INITIAL_LINE_WIDTH) +
  '" width="' +
  String(INITIAL_LINE_WIDTH) +
  '" height="' +
  String(INITIAL_LINE_WIDTH) +
  '" fill="' +
  INITIAL_PATTERN_COLOR +
  '"/>' +
  '</svg>';

const INITIAL_CHECKER_DATA_URL =
  'data:image/svg+xml;utf8,' + encodeURIComponent(INITIAL_CHECKER_SVG);

function parseItemTypeParam(
  raw: string | null,
  fallback: KimonoObiItemType,
  allowed: KimonoObiItemType[]
): KimonoObiItemType {
  if (
    (raw === 'hanhaba' || raw === 'kyobukuro' || raw === 'kimono') &&
    allowed.includes(raw)
  ) {
    return raw;
  }
  return allowed.includes(fallback) ? fallback : allowed[0];
}

function getHeaderSubtitle(allowed: KimonoObiItemType[]): string {
  if (allowed.length === 1 && allowed[0] === 'kimono') {
    return '着物（反物幅38cm）× 日本の伝統色114色 × 幾何学6柄';
  }
  if (!allowed.includes('kimono')) {
    return '半幅帯・京袋帯 × 日本の伝統色114色 × 幾何学6柄';
  }
  return '日本の伝統色114色 × 幾何学6柄';
}

function getColorNameFromHex(hex: string): string {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : '';
}

function createSerialId(prefix: string): string {
  return 'IRO-' + prefix + '-' + String(Math.floor(1000 + Math.random() * 9000));
}

function stripFileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  return dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
}

async function rotateImage90Degrees(imageUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalHeight;
      canvas.height = img.naturalWidth;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context failed'));
        return;
      }
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((90 * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = (e) => reject(e);
    img.src = imageUrl;
  });
}

function KimonoObiLabContent({
  defaultItemType = 'hanhaba',
  allowedItems,
}: KimonoObiLabProps) {
  const allowedKey =
    allowedItems && allowedItems.length > 0
      ? allowedItems.join(',')
      : 'hanhaba,kyobukuro,kimono';

  const resolvedAllowedItems = useMemo(
    () => allowedKey.split(',') as KimonoObiItemType[],
    [allowedKey]
  );

  const searchParams = useSearchParams();
  const initialItem = parseItemTypeParam(
    searchParams.get('item'),
    defaultItemType,
    resolvedAllowedItems
  );

  const [creationMode, setCreationMode] = useState<'geometric' | 'upload'>(
    'geometric'
  );
  const [itemType, setItemType] = useState<KimonoObiItemType>(initialItem);
  const [displayMode, setDisplayMode] = useState<'mockup' | 'trim' | 'data'>(
    'mockup'
  );

  // 幾何学パターン設定
  const [geoPatternType, setGeoPatternType] =
    useState<GeoPatternType>('checker');
  const [stripeDir, setStripeDir] = useState<StripeDirection>('vertical');
  const [dotLayout, setDotLayout] = useState<DotLayout>('staggered');
  const [dotRadius, setDotRadius] = useState<number>(8);
  const [gapWidth, setGapWidth] = useState<number>(15);
  const [lineWidth, setLineWidth] = useState<number>(INITIAL_LINE_WIDTH);
  const [geoBgColor, setGeoBgColor] = useState<string>(INITIAL_BG_COLOR);
  const [geoPatternColor, setGeoPatternColor] = useState<string>(
    INITIAL_PATTERN_COLOR
  );
  const [showGeoPaletteFor, setShowGeoPaletteFor] = useState<
    'bg' | 'pattern' | null
  >(null);
  const [bgSizeMm, setBgSizeMm] = useState<number>(INITIAL_LINE_WIDTH * 2);

  // プレビュー・コーディネート色
  const [obiLiningColor, setObiLiningColor] = useState<string>('#dcdddd');
  const [kimonoHaneriColor, setKimonoHaneriColor] = useState<string>('#ffffff');
  const [kimonoObiageColor, setKimonoObiageColor] = useState<string>('#c82a36');
  const [kimonoObiColor, setKimonoObiColor] = useState<string>('#1a1a1a');
  const [customObiUrl, setCustomObiUrl] = useState<string | null>(null);
  const [customHaraUrl, setCustomHaraUrl] = useState<string | null>(null);

  // 画像・メタ情報
  const [imageUrl, setImageUrl] = useState<string>(INITIAL_CHECKER_DATA_URL);
  const [blobUrl, setBlobUrl] = useState<string>(INITIAL_CHECKER_DATA_URL);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>('');
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState<string>('');
  const [uploadedTitle, setUploadedTitle] = useState<string>('');
  const [rotatedPatternUrl, setRotatedPatternUrl] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [patternTitle, setPatternTitle] = useState<string>('藍色の市松模様');

  // UI状態
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [mockupSubmitting, setMockupSubmitting] = useState<boolean>(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);

  const previewRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const prevUrlItemRef = useRef<KimonoObiItemType>(initialItem);

  useEffect(() => {
    setSerialNumber(createSerialId(ITEM_PREFIX[initialItem]));
    // 初回マウント時のみ採番
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const nextItem = parseItemTypeParam(
      searchParams.get('item'),
      defaultItemType,
      resolvedAllowedItems
    );
    if (nextItem !== prevUrlItemRef.current) {
      prevUrlItemRef.current = nextItem;
      setItemType(nextItem);
      if (nextItem !== 'kyobukuro' && displayMode === 'trim') {
        setDisplayMode('mockup');
      }
    }
  }, [searchParams, defaultItemType, resolvedAllowedItems, displayMode]);

  const handleItemTypeChange = (nextType: KimonoObiItemType) => {
    if (!resolvedAllowedItems.includes(nextType)) return;
    prevUrlItemRef.current = nextType;
    setItemType(nextType);
    if (nextType !== 'kyobukuro' && displayMode === 'trim') {
      setDisplayMode('mockup');
    }
    if (creationMode === 'geometric') {
      setSerialNumber(createSerialId(ITEM_PREFIX[nextType]));
    }
  };

  const activeImageUrl =
    creationMode === 'upload' && uploadedImageUrl ? uploadedImageUrl : imageUrl;
  const activeBlobUrl =
    creationMode === 'upload' && uploadedBlobUrl ? uploadedBlobUrl : blobUrl;

  useEffect(() => {
    const src = activeBlobUrl || activeImageUrl;
    if (!src) {
      setRotatedPatternUrl('');
      return;
    }

    if (creationMode === 'upload' && itemType === 'hanhaba') {
      rotateImage90Degrees(src)
        .then((rotated) => setRotatedPatternUrl(rotated))
        .catch(() => setRotatedPatternUrl(src));
    } else {
      setRotatedPatternUrl(src);
    }
  }, [activeBlobUrl, activeImageUrl, creationMode, itemType]);

  const updateGeometricPattern = useCallback(async () => {
    if (creationMode !== 'geometric') return;

    let svgString = '';
    let tileSize = 0;
    const period = lineWidth + gapWidth;
    const dotPitch = dotRadius * 2 + gapWidth;

    if (geoPatternType === 'plain') {
      svgString =
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">' +
        '<rect width="100" height="100" fill="' +
        geoBgColor +
        '"/></svg>';
      tileSize = 100;
    } else if (geoPatternType === 'stripe') {
      svgString = generateStripeSvg({
        direction: stripeDir,
        lineWidth,
        gap: gapWidth,
        bgColor: geoBgColor,
        stripeColor: geoPatternColor,
      });
      tileSize = stripeDir === 'diagonal' ? period * 2 : period;
    } else if (geoPatternType === 'dot') {
      svgString = generateDotSvg({
        layout: dotLayout,
        radius: dotRadius,
        gap: gapWidth,
        bgColor: geoBgColor,
        dotColor: geoPatternColor,
      });
      tileSize = dotPitch;
    } else if (geoPatternType === 'grid') {
      svgString = generateGridSvg({
        lineWidth,
        gap: gapWidth,
        bgColor: geoBgColor,
        gridColor: geoPatternColor,
      });
      tileSize = period;
    } else if (geoPatternType === 'gingham') {
      svgString = generateGinghamSvg({
        lineWidth,
        gap: gapWidth,
        bgColor: geoBgColor,
        checkColor: geoPatternColor,
      });
      tileSize = period;
    } else if (geoPatternType === 'checker') {
      svgString = generateCheckerSvg({
        blockSize: lineWidth,
        bgColor: geoBgColor,
        checkColor: geoPatternColor,
      });
      tileSize = lineWidth * 2;
    }

    setBgSizeMm(tileSize);
    const svgDataUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent(svgString);
    setImageUrl(svgDataUrl);
    setRotatedPatternUrl('');

    try {
      const tiledPng = await renderTiledGeometricPng(
        svgDataUrl,
        tileSize,
        geoBgColor,
        400,
        2400
      );
      setBlobUrl(tiledPng);
    } catch {
      try {
        const fallbackPng = await svgToHighResPng(svgString, 2400);
        setBlobUrl(fallbackPng);
      } catch {
        setBlobUrl(svgDataUrl);
      }
    }

    const bgName = getColorNameFromHex(geoBgColor);
    const patName = getColorNameFromHex(geoPatternColor);
    let baseName = '無題';
    if (geoPatternType === 'plain') baseName = '色無地';
    if (geoPatternType === 'stripe') baseName = '万筋縞';
    if (geoPatternType === 'dot') baseName = '水玉';
    if (geoPatternType === 'grid') baseName = '格子柄';
    if (geoPatternType === 'gingham') baseName = 'ギンガム';
    if (geoPatternType === 'checker') baseName = '市松模様';

    if (geoPatternType === 'plain') {
      setPatternTitle(bgName ? bgName + 'の色無地' : '色無地');
    } else {
      const mainColor = patName || bgName;
      setPatternTitle(mainColor ? mainColor + 'の' + baseName : baseName);
    }
  }, [
    creationMode,
    geoPatternType,
    lineWidth,
    gapWidth,
    geoPatternColor,
    geoBgColor,
    stripeDir,
    dotRadius,
    dotLayout,
  ]);

  useEffect(() => {
    if (creationMode === 'geometric') {
      updateGeometricPattern();
    }
  }, [creationMode, updateGeometricPattern]);

  const uploadBase64ToBlob = async (
    base64Data: string,
    filename: string
  ): Promise<string | null> => {
    const uploadRes = await fetch('/api/upload-blob', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base64Data, filename }),
    });
    if (!uploadRes.ok) return null;
    const uploadData = (await uploadRes.json()) as { url?: string };
    return uploadData.url || null;
  };

  const handleCustomObiUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      setCustomObiUrl(base64);
      try {
        const url = await uploadBase64ToBlob(
          base64,
          'custom_obi_' + String(Date.now()) + '.png'
        );
        if (url) setCustomObiUrl(url);
      } catch (err) {
        console.warn('帯画像のアップロード失敗:', err);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCustomHaraUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      setCustomHaraUrl(base64);
      try {
        const url = await uploadBase64ToBlob(
          base64,
          'custom_hara_' + String(Date.now()) + '.png'
        );
        if (url) setCustomHaraUrl(url);
      } catch (err) {
        console.warn('前腹画像のアップロード失敗:', err);
      }
    };
    reader.readAsDataURL(file);
  };

  const processUploadedFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('PNG・JPEG・WebPなどの画像ファイルを選択してください。');
      return;
    }

    setErrorMsg('');
    setUploadingImage(true);

    const cleanFileName = stripFileExtension(file.name);
    const newSerial = 'USER-' + String(Math.floor(1000 + Math.random() * 9000));
    const nextTitle = cleanFileName
      ? cleanFileName + '（持ち込み）'
      : '持ち込み図案';

    setUploadedTitle(nextTitle);
    setPatternTitle(nextTitle);
    setSerialNumber(newSerial);

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Data = reader.result as string;
      setUploadedImageUrl(base64Data);
      setRotatedPatternUrl('');

      try {
        const url = await uploadBase64ToBlob(
          base64Data,
          newSerial + '_original.png'
        );
        if (url) {
          setUploadedBlobUrl(url);
          setUploadedImageUrl(url);
        } else {
          setUploadedBlobUrl(base64Data);
        }
      } catch (uploadErr) {
        console.error('Blob upload error:', uploadErr);
        setUploadedBlobUrl(base64Data);
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUserImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processUploadedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    processUploadedFile(file);
  };

  const specSummary = useMemo(() => {
    const lines = ['アイテム: ' + ITEM_LABELS[itemType]];
    if (creationMode === 'geometric') {
      const bgName = getColorNameFromHex(geoBgColor) || geoBgColor.toUpperCase();
      const patName =
        getColorNameFromHex(geoPatternColor) || geoPatternColor.toUpperCase();
      let stripeDirLabel = '斜め';
      if (stripeDir === 'vertical') stripeDirLabel = '縦縞';
      if (stripeDir === 'horizontal') stripeDirLabel = '横縞';
      const dotLayoutLabel = dotLayout === 'staggered' ? '千鳥' : '正方格子';
      const typeLabels: Record<GeoPatternType, string> = {
        plain: '無地',
        stripe: '縞（' + stripeDirLabel + '）',
        dot: '水玉（' + dotLayoutLabel + '）',
        grid: '格子',
        gingham: 'ギンガムチェック',
        checker: '市松',
      };
      lines.push(
        '柄: ' +
          typeLabels[geoPatternType] +
          ' / 1リピート ' +
          String(bgSizeMm) +
          'mm角'
      );
      if (geoPatternType === 'plain') {
        lines.push('無地の色: ' + bgName + ' (' + geoBgColor.toUpperCase() + ')');
      } else {
        lines.push('地色: ' + bgName + ' (' + geoBgColor.toUpperCase() + ')');
        lines.push(
          '柄色: ' + patName + ' (' + geoPatternColor.toUpperCase() + ')'
        );
        if (geoPatternType === 'dot') {
          lines.push(
            '玉の直径: ' +
              String(dotRadius * 2) +
              'mm / 間隔: ' +
              String(gapWidth) +
              'mm'
          );
        } else if (geoPatternType === 'checker') {
          lines.push('マス幅: ' + String(lineWidth) + 'mm');
        } else {
          lines.push(
            '線の太さ: ' +
              String(lineWidth) +
              'mm / 間隔: ' +
              String(gapWidth) +
              'mm'
          );
        }
      }
    } else {
      lines.push('モード: 手持ち画像の持ち込み');
    }

    if (itemType === 'hanhaba' || itemType === 'kyobukuro') {
      const liningName =
        getColorNameFromHex(obiLiningColor) || obiLiningColor.toUpperCase();
      lines.push(
        '裏地色（参考）: ' +
          liningName +
          ' (' +
          obiLiningColor.toUpperCase() +
          ')'
      );
      if (itemType === 'kyobukuro' && customHaraUrl) {
        lines.push('前腹（胴回り）: 個別画像指定あり');
      }
    } else {
      const haneriName =
        getColorNameFromHex(kimonoHaneriColor) ||
        kimonoHaneriColor.toUpperCase();
      const obiageName =
        getColorNameFromHex(kimonoObiageColor) ||
        kimonoObiageColor.toUpperCase();
      const obiCoordSuffix = customObiUrl ? ' / 帯（個別画像）' : '';
      lines.push(
        '参考コーデ: 半衿 ' +
          haneriName +
          ' / 帯揚 ' +
          obiageName +
          obiCoordSuffix
      );
    }

    return lines.join('\n');
  }, [
    itemType,
    creationMode,
    geoPatternType,
    stripeDir,
    dotLayout,
    bgSizeMm,
    geoBgColor,
    geoPatternColor,
    dotRadius,
    gapWidth,
    lineWidth,
    obiLiningColor,
    customHaraUrl,
    kimonoHaneriColor,
    kimonoObiageColor,
    customObiUrl,
  ]);

  const handleDownloadOriginal = async () => {
    try {
      let downloadUrl = activeBlobUrl || activeImageUrl;
      if (creationMode === 'geometric' && imageUrl) {
        downloadUrl = await renderTiledGeometricPng(
          imageUrl,
          bgSizeMm,
          geoBgColor,
          400,
          2400
        );
      }
      const response = await fetch(downloadUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (serialNumber || 'iro-lab') + '_original.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(
        activeBlobUrl || activeImageUrl,
        '_blank',
        'noopener,noreferrer'
      );
    }
  };

  const handleDownloadMapping = async () => {
    if (!previewContainerRef.current) return;
    try {
      setMockupSubmitting(true);
      const win = window as unknown as WindowWithHtmlToImage;

      if (!win.htmlToImage) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src =
            'https://cdnjs.cloudflare.com/ajax/libs/html-to-image/1.11.11/html-to-image.min.js';
          script.onload = () => resolve();
          script.onerror = () =>
            reject(new Error('スクリプトの読み込みに失敗しました'));
          document.head.appendChild(script);
        });
      }

      if (!win.htmlToImage) {
        throw new Error('画像変換ライブラリの初期化に失敗しました');
      }

      const dataUrl = await win.htmlToImage.toPng(previewContainerRef.current, {
        cacheBust: true,
        pixelRatio: 2,
      });

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download =
        (serialNumber || 'mapping') + '_' + itemType + '_mockup.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      console.error('マッピング保存エラー:', e);
      alert('マッピング画像の保存に失敗しました。');
    } finally {
      setMockupSubmitting(false);
    }
  };

  const handleOrderClick = async (
    e: MouseEvent<HTMLButtonElement | HTMLAnchorElement>
  ) => {
    e.preventDefault();
    if (isSubmittingOrder) return;

    setErrorMsg('');
    setIsSubmittingOrder(true);

    try {
      let finalImg = activeBlobUrl || activeImageUrl;
      const validSerial = serialNumber || createSerialId(ITEM_PREFIX[itemType]);
      if (!serialNumber) {
        setSerialNumber(validSerial);
      }

      if (creationMode === 'geometric' && imageUrl) {
        try {
          finalImg = await renderTiledGeometricPng(
            imageUrl,
            bgSizeMm,
            geoBgColor,
            400,
            2400
          );
        } catch {
          // 既に生成済みの blobUrl をフォールバック使用
        }
      }

      if (finalImg && finalImg.startsWith('data:')) {
        const uploadedUrl = await uploadBase64ToBlob(
          finalImg,
          validSerial + '_' + itemType + '.png'
        );
        if (!uploadedUrl) {
          throw new Error('画像データのアップロードに失敗しました。');
        }
        finalImg = uploadedUrl;
      }

      if (itemType === 'kyobukuro' && customHaraUrl) {
        finalImg = finalImg + ', ' + customHaraUrl;
      }

      const finalTitle = patternTitle.trim() || '（無題）';

      const result = await processMakeshopOrder({
        title: finalTitle,
        serialNumber: validSerial,
        imageUrl: finalImg,
        itemType,
        creationMode: creationMode === 'geometric' ? 'geometric' : 'ai',
        specSummary,
      });

      if (!result.success) {
        throw new Error(
          result.message || 'デザインデータの送信に失敗しました。'
        );
      }

      if (result.message) {
        alert(result.message);
      }

      if (result.redirectUrl) {
        window.location.href = result.redirectUrl;
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : '注文画面への遷移中にエラーが発生しました。';
      setErrorMsg(message);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const switchMode = (nextMode: 'geometric' | 'upload') => {
    setErrorMsg('');
    setShowGeoPaletteFor(null);
    setCreationMode(nextMode);
    if (nextMode === 'upload' && uploadedTitle) {
      setPatternTitle(uploadedTitle);
    }
  };

  const headerSubtitle = getHeaderSubtitle(resolvedAllowedItems);

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 flex flex-col">
      <LabHeader subtitle={headerSubtitle} />

      <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 flex flex-col lg:flex-row lg:gap-8 xl:gap-10 items-start">
        <div className="w-full lg:w-[56%] shrink-0">
          <PreviewArea
            imageUrl={activeImageUrl}
            blobUrl={activeBlobUrl}
            rotatedPatternUrl={rotatedPatternUrl}
            serialNumber={serialNumber}
            itemType={itemType}
            allowedItems={resolvedAllowedItems}
            displayMode={displayMode}
            creationMode={creationMode}
            bgSizeMm={bgSizeMm}
            geoBgColor={geoBgColor}
            obiLiningColor={obiLiningColor}
            setObiLiningColor={setObiLiningColor}
            kimonoHaneriColor={kimonoHaneriColor}
            setKimonoHaneriColor={setKimonoHaneriColor}
            kimonoObiageColor={kimonoObiageColor}
            setKimonoObiageColor={setKimonoObiageColor}
            kimonoObiColor={kimonoObiColor}
            setKimonoObiColor={setKimonoObiColor}
            customObiUrl={customObiUrl}
            setCustomObiUrl={setCustomObiUrl}
            handleCustomObiUpload={handleCustomObiUpload}
            customHaraUrl={customHaraUrl}
            setCustomHaraUrl={setCustomHaraUrl}
            handleCustomHaraUpload={handleCustomHaraUpload}
            mockupSubmitting={mockupSubmitting}
            previewRef={previewRef}
            previewContainerRef={previewContainerRef}
            handleItemTypeChange={handleItemTypeChange}
            setDisplayMode={setDisplayMode}
            handleDownloadMapping={handleDownloadMapping}
            UNIVERSAL_SCALE_FACTOR={UNIVERSAL_SCALE_FACTOR}
          />
        </div>

        <div className="w-full lg:w-[44%] flex flex-col gap-3 mt-5 lg:mt-0">
          <div className="bg-white border border-neutral-200 p-0.5 flex">
            <button
              type="button"
              onClick={() => switchMode('geometric')}
              className={
                'flex-1 py-2.5 text-[11.5px] tracking-[0.06em] transition-colors flex items-center justify-center gap-1.5 ' +
                (creationMode === 'geometric'
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-500 hover:text-neutral-950')
              }
            >
              <span className="font-mono text-[9.5px] opacity-60">A</span>
              <span>幾何学・色無地</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('upload')}
              className={
                'flex-1 py-2.5 text-[11.5px] tracking-[0.06em] transition-colors flex items-center justify-center gap-1.5 ' +
                (creationMode === 'upload'
                  ? 'bg-neutral-950 text-white font-medium'
                  : 'text-neutral-500 hover:text-neutral-950')
              }
            >
              <span className="font-mono text-[9.5px] opacity-60">B</span>
              <span>手持ちの画像で試す</span>
            </button>
          </div>

          {creationMode === 'upload' ? (
            <div className="bg-white border border-neutral-200 divide-y divide-neutral-200 animate-fade-in text-left">
              <section className="p-5 sm:p-6 space-y-4">
                <div className="flex items-baseline justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                      01
                    </span>
                    <h2 className="text-[11px] font-medium tracking-[0.12em] text-neutral-900">
                      画像を取り込む
                    </h2>
                  </div>
                  <span className="font-mono text-[9.5px] tracking-[0.16em] text-neutral-400">
                    UPLOAD
                  </span>
                </div>

                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  お手持ちのイラストやテキスタイル画像をアップロードして、{ITEM_LABELS[itemType]}の実寸比率でマッピング確認できます。
                </p>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={
                    'border border-dashed px-6 py-9 transition-colors flex flex-col items-center justify-center text-center ' +
                    (isDragging
                      ? 'border-neutral-950 bg-neutral-100'
                      : 'border-neutral-300 bg-neutral-50/60 hover:border-neutral-500')
                  }
                >
                  <label className="cursor-pointer flex flex-col items-center justify-center w-full">
                    <svg
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="mb-3 text-neutral-400"
                      aria-hidden="true"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <span className="text-[12px] font-medium text-neutral-900 mb-1">
                      {uploadingImage
                        ? '画像を読み込み中...'
                        : 'ファイルを選択、またはドロップ'}
                    </span>
                    <span className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400">
                      1:1 SQUARE RECOMMENDED / PNG・JPG・WEBP
                    </span>
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/webp"
                      onChange={handleUserImageUpload}
                      disabled={uploadingImage}
                      className="hidden"
                    />
                  </label>
                </div>

                {errorMsg && (
                  <div className="px-3 py-2.5 bg-white text-red-700 border border-red-200 text-[11px] leading-relaxed">
                    {errorMsg}
                  </div>
                )}

                {uploadedImageUrl && (
                  <div className="p-3 border border-neutral-200 bg-neutral-50/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={uploadedImageUrl}
                        alt=""
                        className="w-10 h-10 object-cover border border-neutral-200 bg-white shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-neutral-950 truncate">
                          {patternTitle}
                        </p>
                        <p className="font-mono text-[9.5px] tracking-[0.1em] text-neutral-400">
                          {serialNumber}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[9px] tracking-[0.14em] text-neutral-600 border border-neutral-300 bg-white px-2 py-0.5 shrink-0">
                      ACTIVE
                    </span>
                  </div>
                )}
              </section>

              {itemType === 'kyobukuro' && (
                <section className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-neutral-900">
                        前腹（胴回り）の個別画像
                      </span>
                      <p className="text-[10px] text-neutral-400 mt-0.5">
                        お太鼓と別の柄を合わせたい場合のみ設定
                      </p>
                    </div>
                    {customHaraUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomHaraUrl(null)}
                        className="font-mono text-[10px] text-neutral-500 underline underline-offset-2 hover:text-neutral-950"
                      >
                        解除
                      </button>
                    )}
                  </div>
                  <label className="py-2 text-[11px] tracking-[0.06em] text-center border border-neutral-300 bg-white hover:border-neutral-950 cursor-pointer transition-colors block text-neutral-800">
                    {customHaraUrl
                      ? '前腹の画像を変更する'
                      : '前腹の個別画像を選択'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCustomHaraUpload}
                      className="hidden"
                    />
                  </label>
                </section>
              )}

              {itemType === 'kimono' && (
                <section className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-neutral-900">
                        合わせ帯の個別画像
                      </span>
                      <p className="text-[10px] text-neutral-400 mt-0.5">
                        お持ちの帯柄をプレビューに重ねたい場合のみ設定
                      </p>
                    </div>
                    {customObiUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomObiUrl(null)}
                        className="font-mono text-[10px] text-neutral-500 underline underline-offset-2 hover:text-neutral-950"
                      >
                        解除
                      </button>
                    )}
                  </div>
                  <label className="py-2 text-[11px] tracking-[0.06em] text-center border border-neutral-300 bg-white hover:border-neutral-950 cursor-pointer transition-colors block text-neutral-800">
                    {customObiUrl
                      ? '帯の画像を変更する'
                      : '帯の個別画像を選択'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCustomObiUpload}
                      className="hidden"
                    />
                  </label>
                </section>
              )}

              {uploadedImageUrl && (
                <section className="p-5 sm:p-6 space-y-4 bg-neutral-50/40">
                  <div>
                    <label
                      htmlFor="upload-pattern-title"
                      className="block font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 mb-1.5"
                    >
                      TITLE / 作品名
                    </label>
                    <input
                      id="upload-pattern-title"
                      type="text"
                      value={patternTitle}
                      onChange={(e) => {
                        setPatternTitle(e.target.value);
                        setUploadedTitle(e.target.value);
                      }}
                      className="w-full border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium text-neutral-950 focus:outline-none focus:border-neutral-950"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleOrderClick}
                      disabled={uploadingImage || isSubmittingOrder}
                      className="w-full py-3.5 px-4 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-[13px] font-medium tracking-[0.1em] transition-colors"
                    >
                      {uploadingImage
                        ? '画像を準備中...'
                        : isSubmittingOrder
                          ? 'デザインデータを送信中...'
                          : 'この持ち込み画像で仕立てる →'}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadOriginal}
                      className="w-full py-2.5 px-4 bg-white border border-neutral-300 hover:border-neutral-950 text-neutral-800 text-[11px] tracking-[0.08em] transition-colors"
                    >
                      原寸画像を保存
                    </button>
                  </div>

                  <p className="text-[10px] text-neutral-400 leading-relaxed">
                    ※第三者の著作権・商標権を侵害する画像の制作は承れません。製作前にスタッフが確認いたします。
                  </p>
                </section>
              )}
            </div>
          ) : (
            <GeometricControlPanel
              itemType={itemType}
              geoPatternType={geoPatternType}
              setGeoPatternType={setGeoPatternType}
              stripeDir={stripeDir}
              setStripeDir={setStripeDir}
              dotLayout={dotLayout}
              setDotLayout={setDotLayout}
              dotRadius={dotRadius}
              setDotRadius={setDotRadius}
              gapWidth={gapWidth}
              setGapWidth={setGapWidth}
              lineWidth={lineWidth}
              setLineWidth={setLineWidth}
              geoBgColor={geoBgColor}
              setGeoBgColor={setGeoBgColor}
              geoPatternColor={geoPatternColor}
              setGeoPatternColor={setGeoPatternColor}
              showGeoPaletteFor={showGeoPaletteFor}
              setShowGeoPaletteFor={setShowGeoPaletteFor}
              patternTitle={patternTitle}
              setPatternTitle={setPatternTitle}
              serialNumber={serialNumber}
              imageUrl={activeImageUrl}
              bgSizeMm={bgSizeMm}
              isSubmittingOrder={isSubmittingOrder}
              errorMsg={errorMsg}
              handleDownloadOriginal={handleDownloadOriginal}
              handleOrderClick={handleOrderClick}
            />
          )}
        </div>
      </main>

      <footer className="border-t border-neutral-200 bg-white">
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-3.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
          <span>IRO-LAB / 色の実験室</span>
          <span>400mm MASTER SPECIFICATION</span>
        </div>
      </footer>
    </div>
  );
}

export default function KimonoObiLab({
  defaultItemType = 'hanhaba',
  allowedItems,
}: KimonoObiLabProps) {
  const fallbackSubtitle =
    allowedItems && allowedItems.length > 0
      ? getHeaderSubtitle(allowedItems)
      : '日本の伝統色114色 × 幾何学6柄';

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col bg-[#fafafa]">
          <LabHeader subtitle={fallbackSubtitle} />
          <div className="flex-1 flex items-center justify-center">
            <p className="font-mono text-[11px] tracking-[0.2em] text-neutral-400">
              LOADING...
            </p>
          </div>
        </div>
      }
    >
      <KimonoObiLabContent
        defaultItemType={defaultItemType}
        allowedItems={allowedItems}
      />
    </Suspense>
  );
}

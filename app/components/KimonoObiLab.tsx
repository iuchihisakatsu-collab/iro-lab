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
  fallback: KimonoObiItemType
): KimonoObiItemType {
  if (raw === 'hanhaba' || raw === 'kyobukuro' || raw === 'kimono') {
    return raw;
  }
  return fallback;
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
}: KimonoObiLabProps) {
  const searchParams = useSearchParams();
  const initialItem = parseItemTypeParam(
    searchParams.get('item'),
    defaultItemType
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
      defaultItemType
    );
    if (nextItem !== prevUrlItemRef.current) {
      prevUrlItemRef.current = nextItem;
      setItemType(nextItem);
      if (nextItem !== 'kyobukuro' && displayMode === 'trim') {
        setDisplayMode('mockup');
      }
    }
  }, [searchParams, defaultItemType, displayMode]);

  const handleItemTypeChange = (nextType: KimonoObiItemType) => {
    prevUrlItemRef.current = nextType;
    setItemType(nextType);
    if (nextType !== 'kyobukuro' && displayMode === 'trim') {
      setDisplayMode('mockup');
    }
    if (creationMode === 'geometric') {
      setSerialNumber(createSerialId(ITEM_PREFIX[nextType]));
    }
  };

  // 現在アクティブな画像URL（モード切替時に保持）
  const activeImageUrl =
    creationMode === 'upload' && uploadedImageUrl ? uploadedImageUrl : imageUrl;
  const activeBlobUrl =
    creationMode === 'upload' && uploadedBlobUrl ? uploadedBlobUrl : blobUrl;

  // 持ち込み画像の半幅帯90度回転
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

  // 幾何学パターンの生成（app/utils/geometricPatterns.ts 使用）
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
        '柄: ' + typeLabels[geoPatternType] + ' / 1リピート ' + String(bgSizeMm) + 'mm角'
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
            '玉の直径: ' + String(dotRadius * 2) + 'mm / 間隔: ' + String(gapWidth) + 'mm'
          );
        } else if (geoPatternType === 'checker') {
          lines.push('マス幅: ' + String(lineWidth) + 'mm');
        } else {
          lines.push(
            '線の太さ: ' + String(lineWidth) + 'mm / 間隔: ' + String(gapWidth) + 'mm'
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
        '裏地色（参考）: ' + liningName + ' (' + obiLiningColor.toUpperCase() + ')'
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
        '参考コーデ: 半衿 ' + haneriName + ' / 帯揚 ' + obiageName + obiCoordSuffix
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

      // 幾何学モードは必ず40cm角の高解像度PNGを生成して送信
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

  return (
    <div className="min-h-screen bg-[#f4f4f5] text-zinc-900 flex flex-col">
      <LabHeader subtitle="日本の伝統色114色 × 幾何学6柄・帯/着物シミュレーター" />

      <main className="w-full max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col lg:flex-row lg:gap-8 items-start justify-center">
        {/* 左側：プレビューエリア（実写マスクPNG 29枚） */}
        <div className="w-full lg:w-[55%] shrink-0">
          <PreviewArea
            imageUrl={activeImageUrl}
            blobUrl={activeBlobUrl}
            rotatedPatternUrl={rotatedPatternUrl}
            serialNumber={serialNumber}
            itemType={itemType}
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

        {/* 右側：モード切替タブ ＆ 操作パネル */}
        <div className="w-full lg:w-[45%] flex flex-col gap-3 mt-4 lg:mt-0">
          <div className="bg-white border border-zinc-300 shadow-sm p-1.5 flex gap-1 rounded-sm">
            <button
              type="button"
              onClick={() => switchMode('geometric')}
              className={`flex-1 py-2 text-[11px] sm:text-xs font-bold rounded transition-all ${
                creationMode === 'geometric'
                  ? 'bg-zinc-900 text-white shadow'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              色無地・格子・縞・水玉
            </button>
            <button
              type="button"
              onClick={() => switchMode('upload')}
              className={`flex-1 py-2 text-[11px] sm:text-xs font-bold rounded transition-all ${
                creationMode === 'upload'
                  ? 'bg-zinc-900 text-white shadow'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              手持ちの画像で試す
            </button>
          </div>

          {creationMode === 'upload' ? (
            <div className="bg-white border border-zinc-200 shadow-sm p-5 sm:p-7 flex flex-col gap-5 animate-fade-in rounded-sm text-left">
              <div>
                <h2 className="text-sm font-black text-zinc-900 tracking-wider mb-1">
                  自作・持ち込み画像のシミュレーション
                </h2>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  お手持ちのイラストやテキスタイル画像をアップロードして、半幅帯・京袋帯・着物の実寸比率でマッピング確認できます。
                </p>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded p-6 transition-colors flex flex-col items-center justify-center text-center ${
                  isDragging
                    ? 'border-zinc-900 bg-zinc-100'
                    : 'border-zinc-300 bg-zinc-50 hover:bg-zinc-100/80'
                }`}
              >
                <label className="cursor-pointer flex flex-col items-center justify-center w-full">
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mb-2 text-zinc-500"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span className="text-xs font-bold text-zinc-800 mb-1">
                    {uploadingImage
                      ? '画像をアップロード中...'
                      : '画像を選択、またはここにドロップ'}
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    推奨：正方形 (1:1) / PNG・JPEG・WebP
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
                <div className="p-3 bg-red-50 text-red-600 border border-red-200 text-xs font-bold rounded">
                  {errorMsg}
                </div>
              )}

              {uploadedImageUrl && (
                <div className="p-3 bg-zinc-100 border border-zinc-200 rounded flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={uploadedImageUrl}
                      alt=""
                      className="w-10 h-10 object-cover rounded border border-zinc-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-zinc-900 truncate">
                        {patternTitle}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500">
                        {serialNumber}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded shrink-0">
                    反映中
                  </span>
                </div>
              )}

              {itemType === 'kyobukuro' && (
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-zinc-800">
                        京袋帯：前腹（胴回り）の個別画像
                      </span>
                      <p className="text-[9.5px] text-zinc-500">
                        お太鼓と別の柄を合わせたい場合のみ設定
                      </p>
                    </div>
                    {customHaraUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomHaraUrl(null)}
                        className="text-[10px] text-red-600 underline font-bold"
                      >
                        解除
                      </button>
                    )}
                  </div>
                  <label className="py-2 text-[10px] font-bold text-center rounded border border-zinc-300 bg-white hover:bg-zinc-100 cursor-pointer transition-colors block">
                    {customHaraUrl
                      ? '前腹の画像を変更する'
                      : '前腹の個別画像をアップロード'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCustomHaraUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {itemType === 'kimono' && (
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-zinc-800">
                        着物：合わせ帯の個別画像
                      </span>
                      <p className="text-[9.5px] text-zinc-500">
                        お持ちの帯柄をプレビューに重ねたい場合のみ設定
                      </p>
                    </div>
                    {customObiUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomObiUrl(null)}
                        className="text-[10px] text-red-600 underline font-bold"
                      >
                        解除
                      </button>
                    )}
                  </div>
                  <label className="py-2 text-[10px] font-bold text-center rounded border border-zinc-300 bg-white hover:bg-zinc-100 cursor-pointer transition-colors block">
                    {customObiUrl
                      ? '帯の画像を変更する'
                      : '帯の個別画像をアップロード'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCustomObiUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {uploadedImageUrl && (
                <div className="space-y-3 border-t border-zinc-200 pt-4">
                  <div>
                    <label
                      htmlFor="upload-pattern-title"
                      className="block text-xs font-bold text-zinc-800 mb-1"
                    >
                      作品名
                    </label>
                    <input
                      id="upload-pattern-title"
                      type="text"
                      value={patternTitle}
                      onChange={(e) => {
                        setPatternTitle(e.target.value);
                        setUploadedTitle(e.target.value);
                      }}
                      className="w-full border border-zinc-300 p-2 bg-zinc-50 text-xs font-bold rounded focus:outline-none focus:border-zinc-900 focus:bg-white"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadOriginal}
                    className="w-full py-2.5 text-xs font-bold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 rounded transition-colors"
                  >
                    ↓ アップロード原寸画像を保存
                  </button>

                  <button
                    type="button"
                    onClick={handleOrderClick}
                    disabled={uploadingImage || isSubmittingOrder}
                    className="w-full py-3.5 text-center text-xs sm:text-sm font-black tracking-widest text-white bg-[#8b1e2a] hover:bg-[#721822] rounded shadow-md transition-colors disabled:opacity-50"
                  >
                    {uploadingImage
                      ? '画像を準備中...'
                      : isSubmittingOrder
                        ? 'デザインデータを送信中...'
                        : 'この持ち込み画像で仕立てる ＞'}
                  </button>
                  <p className="text-[9.5px] text-zinc-500 text-center leading-relaxed">
                    ※第三者の著作権・商標権を侵害する画像の制作は承れません。製作前にスタッフが確認いたします。
                  </p>
                </div>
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
    </div>
  );
}

export default function KimonoObiLab({
  defaultItemType = 'hanhaba',
}: KimonoObiLabProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col bg-[#f4f4f5]">
          <LabHeader subtitle="日本の伝統色114色 × 幾何学6柄・帯/着物シミュレーター" />
          <div className="flex-1 flex items-center justify-center">
            <p className="text-zinc-400 text-sm font-bold tracking-widest">
              LOADING...
            </p>
          </div>
        </div>
      }
    >
      <KimonoObiLabContent defaultItemType={defaultItemType} />
    </Suspense>
  );
}

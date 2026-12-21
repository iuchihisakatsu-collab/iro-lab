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
  generateHoundstoothSvg,
  generateStripeSvg,
  svgToHighResPng,
} from '../utils/geometricPatterns';
import type { DotLayout, StripeDirection } from '../utils/geometricPatterns';
import { TRADITIONAL_COLORS, UNIVERSAL_SCALE_FACTOR } from '../lib/constants';
import { renderTiledGeometricPng } from '../lib/production/canvasRenderer';
import {
  generateDesignId,
  submitIroLabOrder,
  type IroLabItemType,
} from '../lib/orders/makeshop';
import {
  isPatternSyncEnabled,
  loadSharedPattern,
  saveSharedPattern,
  subscribeSharedPattern,
  type LabItemId,
  type SharedPatternState,
} from '../lib/sharedPattern';
import LabHeader from './LabHeader';
import PreviewArea from './preview/PreviewArea';
import GeometricControlPanel from './controls/GeometricControlPanel';
import type {
  GeoPaletteTarget,
  GeoPatternType,
  KimonoTailoringStyle,
} from './controls/GeometricControlPanel';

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

interface PersistedLabState {
  creationMode: 'geometric' | 'upload';
  itemType: KimonoObiItemType;
  kimonoStyle: KimonoTailoringStyle;
  displayMode: 'mockup' | 'trim' | 'data';
  geoPatternType: GeoPatternType;
  stripeDir: StripeDirection;
  dotLayout: DotLayout;
  dotRadius: number;
  gapWidth: number;
  lineWidth: number;
  geoBgColor: string;
  geoPatternColor: string;
  obiLiningColor: string;
  kimonoHakkakeColor: string;
  kimonoHaneriColor: string;
  kimonoObiageColor: string;
  kimonoObiColor: string;
  patternTitle: string;
  updatedAt: number;
}

const ITEM_LABELS: Record<KimonoObiItemType, string> = {
  hanhaba: '半幅帯・角帯（プリント基準幅18cm）',
  kyobukuro: '京袋帯（プリント基準幅34cm）',
  kimono: '着物（反物幅38cm）',
};

const INITIAL_BG_COLOR = '#f6f5ec'; // 生成
const INITIAL_PATTERN_COLOR = '#163b5c'; // 藍色
const INITIAL_LINE_WIDTH = 20;
const INITIAL_HANERI_COLOR = '#ffffff'; // 白（半衿デフォルト）
const INITIAL_GRAY_COLOR = '#afafb0'; // 銀鼠（帯揚げ・帯デフォルト）
const SYNCED_OBI_STORAGE_KEY = 'iro_lab_synced_obi_v1';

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
    return 'イロラボ｜着物（反物幅38cm）× 日本の伝統色114色 × 幾何学7柄';
  }
  if (!allowed.includes('kimono')) {
    return 'イロラボ｜半幅帯・角帯・京袋帯 × 日本の伝統色114色 × 幾何学7柄';
  }
  return 'イロラボ｜日本の伝統色114色 × 幾何学7柄';
}

function getColorNameFromHex(hex: string): string {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : '';
}

function formatColorSpec(hex: string): string {
  const name = getColorNameFromHex(hex);
  const upper = hex.toUpperCase();
  return name ? `${name} (${upper})` : upper;
}

function resolveOrderItemType(
  itemType: KimonoObiItemType,
  kimonoStyle: KimonoTailoringStyle
): IroLabItemType {
  if (itemType === 'hanhaba') return 'hanhaba';
  if (itemType === 'kyobukuro') return 'kyobukuro';
  return kimonoStyle === 'awase' ? 'kimono_awase' : 'kimono_hitoe';
}

function stripFileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  return dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
}

function saveSyncedObiToStorage(dataOrUrl: string): void {
  try {
    if (typeof window === 'undefined') return;
    if (!dataOrUrl) return;
    if (dataOrUrl.startsWith('data:') && dataOrUrl.length > 1800000) return;
    window.localStorage.setItem(SYNCED_OBI_STORAGE_KEY, dataOrUrl);
  } catch {
    // プライベートブラウズ等で失敗しても本体動作は継続
  }
}

function loadSyncedObiFromStorage(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(SYNCED_OBI_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveLabStateToLocal(key: string, state: PersistedLabState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ストレージ制限時も本体動作は継続
  }
}

function loadLabStateFromLocal(
  key: string
): Partial<PersistedLabState> | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedLabState>;
  } catch {
    return null;
  }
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

  const labSourceItem: LabItemId =
    resolvedAllowedItems.length === 1 && resolvedAllowedItems[0] === 'kimono'
      ? 'kimono'
      : 'obi';
  const stateStorageKey = 'iro-lab:page-state:v1:' + labSourceItem;

  const searchParams = useSearchParams();
  const urlItemParam = searchParams.get('item');
  const initialItem = parseItemTypeParam(
    urlItemParam,
    defaultItemType,
    resolvedAllowedItems
  );

  const [isStateRestored, setIsStateRestored] = useState<boolean>(false);

  const [creationMode, setCreationMode] = useState<'geometric' | 'upload'>(
    'geometric'
  );
  const [itemType, setItemType] = useState<KimonoObiItemType>(initialItem);
  const [kimonoStyle, setKimonoStyle] = useState<KimonoTailoringStyle>('hitoe');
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
  const [showGeoPaletteFor, setShowGeoPaletteFor] =
    useState<GeoPaletteTarget>(null);
  const [bgSizeMm, setBgSizeMm] = useState<number>(INITIAL_LINE_WIDTH * 2);

  // プレビュー・裏地・八掛・コーディネート色（半衿＝白、帯揚げ・帯＝グレー／銀鼠）
  const [obiLiningColor, setObiLiningColor] = useState<string>('#dcdddd');
  const [kimonoHakkakeColor, setKimonoHakkakeColor] =
    useState<string>('#dcdddd');
  const [kimonoHaneriColor, setKimonoHaneriColor] = useState<string>(
    INITIAL_HANERI_COLOR
  );
  const [kimonoObiageColor, setKimonoObiageColor] = useState<string>(
    INITIAL_GRAY_COLOR
  );
  const [kimonoObiColor, setKimonoObiColor] = useState<string>(
    INITIAL_GRAY_COLOR
  );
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
  const hasInitializedObiSyncRef = useRef<boolean>(false);
  // 初期復元直後の1回目はデフォルト値で sharedPattern / localStorage を上書きしない
  const skipNextPersistRef = useRef<boolean>(true);
  const lastAppliedSharedTsRef = useRef<number>(0);

  const applySharedPatternToState = useCallback((shared: SharedPatternState) => {
    setGeoPatternType(shared.patternType);
    setStripeDir(shared.stripeDir);
    setDotLayout(shared.dotLayout);
    setGeoBgColor(shared.bgColor);
    setGeoPatternColor(shared.patternColor);

    if (shared.patternType === 'dot') {
      const nextRadius = Math.max(1, Math.min(50, Math.round(shared.primaryMm / 2)));
      setDotRadius(nextRadius);
      setGapWidth(Math.max(0, Math.min(100, Math.round(shared.secondaryMm))));
    } else if (
      shared.patternType === 'checker' ||
      shared.patternType === 'houndstooth'
    ) {
      setLineWidth(Math.max(1, Math.min(200, Math.round(shared.primaryMm))));
    } else if (shared.patternType !== 'plain') {
      setLineWidth(Math.max(1, Math.min(100, Math.round(shared.primaryMm))));
      setGapWidth(Math.max(0, Math.min(200, Math.round(shared.secondaryMm))));
    }

    if (shared.updatedAt) {
      lastAppliedSharedTsRef.current = shared.updatedAt;
    }
  }, []);

  // 初回マウント時：ページ専用保存(localStorage)と共通柄(sharedPattern)を比較して復元
  useEffect(() => {
    skipNextPersistRef.current = true;
    const saved = loadLabStateFromLocal(stateStorageKey);
    const syncOn = isPatternSyncEnabled();
    const shared = syncOn ? loadSharedPattern() : null;

    // 1. まずこのページ固有のUI設定・配色を復元
    if (saved) {
      if (
        saved.creationMode === 'geometric' ||
        saved.creationMode === 'upload'
      ) {
        setCreationMode(saved.creationMode);
      }
      if (
        !urlItemParam &&
        saved.itemType &&
        resolvedAllowedItems.includes(saved.itemType)
      ) {
        prevUrlItemRef.current = saved.itemType;
        setItemType(saved.itemType);
      }
      if (saved.kimonoStyle === 'hitoe' || saved.kimonoStyle === 'awase') {
        setKimonoStyle(saved.kimonoStyle);
      }
      if (
        saved.displayMode === 'mockup' ||
        saved.displayMode === 'trim' ||
        saved.displayMode === 'data'
      ) {
        setDisplayMode(saved.displayMode);
      }
      if (saved.geoPatternType) setGeoPatternType(saved.geoPatternType);
      if (saved.stripeDir) setStripeDir(saved.stripeDir);
      if (saved.dotLayout) setDotLayout(saved.dotLayout);
      if (typeof saved.dotRadius === 'number') setDotRadius(saved.dotRadius);
      if (typeof saved.gapWidth === 'number') setGapWidth(saved.gapWidth);
      if (typeof saved.lineWidth === 'number') setLineWidth(saved.lineWidth);
      if (saved.geoBgColor) setGeoBgColor(saved.geoBgColor);
      if (saved.geoPatternColor) setGeoPatternColor(saved.geoPatternColor);
      if (saved.obiLiningColor) setObiLiningColor(saved.obiLiningColor);
      if (saved.kimonoHakkakeColor) {
        setKimonoHakkakeColor(saved.kimonoHakkakeColor);
      }
      if (saved.kimonoHaneriColor) {
        setKimonoHaneriColor(saved.kimonoHaneriColor);
      }
      if (saved.kimonoObiageColor) {
        setKimonoObiageColor(saved.kimonoObiageColor);
      }
      if (saved.kimonoObiColor) setKimonoObiColor(saved.kimonoObiColor);
      if (saved.patternTitle) setPatternTitle(saved.patternTitle);
    }

    // 2. 連動ONで、他ページで新しく作られた柄がある（またはローカル保存が無い）場合は引き継ぐ
    const localUpdatedAt =
      typeof saved?.updatedAt === 'number' ? saved.updatedAt : 0;
    const sharedUpdatedAt =
      typeof shared?.updatedAt === 'number' ? shared.updatedAt : 0;

    if (
      shared &&
      (!saved ||
        (shared.sourceItem !== labSourceItem && sharedUpdatedAt > localUpdatedAt))
    ) {
      applySharedPatternToState(shared);
    }

    setIsStateRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateStorageKey]);

  // 別タブやヘッダーの連動切替で sharedPattern が更新された場合の購読
  useEffect(() => {
    if (!isStateRestored) return;
    return subscribeSharedPattern(() => {
      if (!isPatternSyncEnabled()) return;
      const shared = loadSharedPattern();
      if (!shared) return;
      if (shared.sourceItem === labSourceItem) return;
      if (
        shared.updatedAt &&
        shared.updatedAt <= lastAppliedSharedTsRef.current
      ) {
        return;
      }
      skipNextPersistRef.current = true;
      applySharedPatternToState(shared);
    });
  }, [isStateRestored, labSourceItem, applySharedPatternToState]);

  // ユーザーが変更した配色・柄・寸法を localStorage ＆ sharedPattern に保存
  useEffect(() => {
    if (!isStateRestored) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }

    const now = Date.now();
    saveLabStateToLocal(stateStorageKey, {
      creationMode,
      itemType,
      kimonoStyle,
      displayMode,
      geoPatternType,
      stripeDir,
      dotLayout,
      dotRadius,
      gapWidth,
      lineWidth,
      geoBgColor,
      geoPatternColor,
      obiLiningColor,
      kimonoHakkakeColor,
      kimonoHaneriColor,
      kimonoObiageColor,
      kimonoObiColor,
      patternTitle,
      updatedAt: now,
    });

    if (creationMode === 'geometric' && isPatternSyncEnabled()) {
      const primaryMm =
        geoPatternType === 'dot' ? dotRadius * 2 : lineWidth;
      const secondaryMm =
        geoPatternType === 'checker' || geoPatternType === 'houndstooth'
          ? lineWidth
          : gapWidth;

      lastAppliedSharedTsRef.current = now;
      saveSharedPattern(
        {
          patternType: geoPatternType,
          stripeDir,
          dotLayout,
          bgColor: geoBgColor,
          patternColor: geoPatternColor,
          primaryMm,
          secondaryMm,
        },
        labSourceItem
      );
    }
  }, [
    isStateRestored,
    stateStorageKey,
    labSourceItem,
    creationMode,
    itemType,
    kimonoStyle,
    displayMode,
    geoPatternType,
    stripeDir,
    dotLayout,
    dotRadius,
    gapWidth,
    lineWidth,
    geoBgColor,
    geoPatternColor,
    obiLiningColor,
    kimonoHakkakeColor,
    kimonoHaneriColor,
    kimonoObiageColor,
    kimonoObiColor,
    patternTitle,
  ]);

  useEffect(() => {
    setSerialNumber(
      generateDesignId(resolveOrderItemType(initialItem, 'hitoe'))
    );
    // 初回マウント時のみ採番
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 着物ページ表示時に帯ページの最新シミュレート結果を自動連携
  useEffect(() => {
    if (itemType !== 'kimono') return;
    if (hasInitializedObiSyncRef.current) return;
    hasInitializedObiSyncRef.current = true;

    const syncedObi = loadSyncedObiFromStorage();
    if (syncedObi) {
      setCustomObiUrl(syncedObi);
    }
  }, [itemType]);

  useEffect(() => {
    if (!urlItemParam) return;
    const nextItem = parseItemTypeParam(
      urlItemParam,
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
  }, [urlItemParam, defaultItemType, resolvedAllowedItems, displayMode]);

  const handleItemTypeChange = (nextType: KimonoObiItemType) => {
    if (!resolvedAllowedItems.includes(nextType)) return;
    prevUrlItemRef.current = nextType;
    setItemType(nextType);
    setShowGeoPaletteFor(null);
    if (nextType !== 'kyobukuro' && displayMode === 'trim') {
      setDisplayMode('mockup');
    }
    if (creationMode === 'geometric') {
      setSerialNumber(
        generateDesignId(resolveOrderItemType(nextType, kimonoStyle))
      );
    }
  };

  const handleKimonoStyleChange = (nextStyle: KimonoTailoringStyle) => {
    setKimonoStyle(nextStyle);
    if (itemType === 'kimono' && creationMode === 'geometric') {
      setSerialNumber(
        generateDesignId(resolveOrderItemType('kimono', nextStyle))
      );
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

  // 持ち込み画像モード（帯ページ）のときも着物ページへ連携保存
  useEffect(() => {
    if (creationMode !== 'upload') return;
    if (itemType !== 'hanhaba' && itemType !== 'kyobukuro') return;
    const targetUrl = uploadedBlobUrl || uploadedImageUrl;
    if (targetUrl) {
      saveSyncedObiToStorage(targetUrl);
    }
  }, [creationMode, itemType, uploadedBlobUrl, uploadedImageUrl]);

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
    } else if (geoPatternType === 'houndstooth') {
      svgString = generateHoundstoothSvg({
        blockSize: lineWidth,
        bgColor: geoBgColor,
        checkColor: geoPatternColor,
      });
      tileSize = Math.max(4, lineWidth * 2);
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

    // 帯ページのシミュレート結果を40cmマスター基準（軽量800px）で自動保存し、着物ページと連携
    if (itemType === 'hanhaba' || itemType === 'kyobukuro') {
      try {
        const syncedObiPng = await renderTiledGeometricPng(
          svgDataUrl,
          tileSize,
          geoBgColor,
          400,
          800
        );
        saveSyncedObiToStorage(syncedObiPng);
      } catch {
        saveSyncedObiToStorage(svgDataUrl);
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
    if (geoPatternType === 'houndstooth') baseName = '千鳥格子';

    if (geoPatternType === 'plain') {
      setPatternTitle(bgName ? bgName + 'の色無地' : '色無地');
    } else {
      const mainColor = patName || bgName;
      setPatternTitle(mainColor ? mainColor + 'の' + baseName : baseName);
    }
  }, [
    creationMode,
    itemType,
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
    if (!isStateRestored) return;
    if (creationMode === 'geometric') {
      updateGeometricPattern();
    }
  }, [isStateRestored, creationMode, updateGeometricPattern]);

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
    const newSerial = generateDesignId(
      resolveOrderItemType(itemType, kimonoStyle)
    );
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

  const patternTypeLabel = useMemo(() => {
    if (creationMode !== 'geometric') return '手持ち画像の持ち込み';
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
      houndstooth: '千鳥格子',
    };
    return typeLabels[geoPatternType];
  }, [creationMode, geoPatternType, stripeDir, dotLayout]);

  const dimensionSpecLabel = useMemo(() => {
    if (creationMode !== 'geometric') return '40cm角（持ち込み画像）';
    if (geoPatternType === 'plain') return '無地（リピート指定なし）';
    if (geoPatternType === 'dot') {
      return `水玉の直径 ${dotRadius * 2}mm ／ 間隔 ${gapWidth}mm（1リピート ${bgSizeMm}mm角）`;
    }
    if (geoPatternType === 'checker' || geoPatternType === 'houndstooth') {
      return `1マス ${lineWidth}mm（1リピート ${bgSizeMm}mm角）`;
    }
    return `線の太さ ${lineWidth}mm ／ 間隔 ${gapWidth}mm（1リピート ${bgSizeMm}mm角）`;
  }, [
    creationMode,
    geoPatternType,
    dotRadius,
    gapWidth,
    lineWidth,
    bgSizeMm,
  ]);

  const specSummary = useMemo(() => {
    const lines: string[] = [];
    if (itemType === 'kimono') {
      lines.push(
        kimonoStyle === 'awase'
          ? 'アイテム: 袷着物（東レ シルジェリー／反物幅38cm）'
          : 'アイテム: 単衣着物・浴衣（木綿／東レ セオα・反物幅38cm）'
      );
    } else {
      lines.push('アイテム: ' + ITEM_LABELS[itemType]);
    }

    if (creationMode === 'geometric') {
      lines.push('柄種: ' + patternTypeLabel);
      if (geoPatternType === 'plain') {
        lines.push('無地の色: ' + formatColorSpec(geoBgColor));
      } else {
        lines.push('地色: ' + formatColorSpec(geoBgColor));
        lines.push('柄色: ' + formatColorSpec(geoPatternColor));
        lines.push('線幅・ピッチ: ' + dimensionSpecLabel);
      }
    } else {
      lines.push('モード: 手持ち画像の持ち込み');
    }

    if (itemType === 'hanhaba' || itemType === 'kyobukuro') {
      lines.push(
        '帯の裏地色（近似色）: ' +
          formatColorSpec(obiLiningColor) +
          ' ※工房ストック20色以上から近似色'
      );
      if (itemType === 'kyobukuro' && customHaraUrl) {
        lines.push('前腹（胴回り）: 個別画像指定あり');
      }
    } else if (kimonoStyle === 'awase') {
      lines.push(
        '八掛（裏地）色（近似色）: ' +
          formatColorSpec(kimonoHakkakeColor) +
          ' ※工房ストック20色以上から近似色'
      );
    }

    return lines.join('\n');
  }, [
    itemType,
    kimonoStyle,
    creationMode,
    patternTypeLabel,
    geoPatternType,
    geoBgColor,
    geoPatternColor,
    dimensionSpecLabel,
    obiLiningColor,
    customHaraUrl,
    kimonoHakkakeColor,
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
      const orderItemType = resolveOrderItemType(itemType, kimonoStyle);
      const freshDesignId = generateDesignId(orderItemType);
      setSerialNumber(freshDesignId);

      let masterDataUrl = '';
      let existingHttpUrl = '';

      if (creationMode === 'geometric' && imageUrl) {
        try {
          masterDataUrl = await renderTiledGeometricPng(
            imageUrl,
            bgSizeMm,
            geoBgColor,
            400,
            2400
          );
        } catch {
          if (activeBlobUrl.startsWith('data:')) {
            masterDataUrl = activeBlobUrl;
          } else if (activeBlobUrl.startsWith('http')) {
            existingHttpUrl = activeBlobUrl;
          }
        }
      } else {
        const currentSrc = activeBlobUrl || activeImageUrl;
        if (currentSrc.startsWith('http')) {
          existingHttpUrl = currentSrc;
        } else if (currentSrc.startsWith('data:')) {
          masterDataUrl = currentSrc;
        }
      }

      if (!masterDataUrl && !existingHttpUrl) {
        throw new Error('送信するデザイン画像の生成に失敗しました。');
      }

      const details: Record<string, string> = {
        製作モード:
          creationMode === 'geometric' ? '幾何学・色無地（イロラボ）' : '持ち込み画像',
        柄種: patternTypeLabel,
        プリント基準: '400mm×400mm マスター原画（中央基準トリミング）',
      };

      if (creationMode === 'geometric') {
        if (geoPatternType === 'plain') {
          details['無地の色'] = formatColorSpec(geoBgColor);
        } else {
          details['地色'] = formatColorSpec(geoBgColor);
          details['柄色'] = formatColorSpec(geoPatternColor);
          details['線幅・ピッチ（mm）'] = dimensionSpecLabel;
        }
      }

      if (itemType === 'hanhaba') {
        details['仕立て種別'] = '半幅帯・角帯（MakeShopオプションで選択）';
        details['裏地色（近似色）'] =
          formatColorSpec(obiLiningColor) +
          ' ※工房ストック20色以上から近似色';
      } else if (itemType === 'kyobukuro') {
        details['仕立て種別'] = '京袋帯';
        details['裏地色（近似色）'] =
          formatColorSpec(obiLiningColor) +
          ' ※工房ストック20色以上から近似色';
        if (customHaraUrl) {
          details['前腹（胴回り）個別画像URL'] = customHaraUrl;
        }
      } else if (kimonoStyle === 'awase') {
        details['仕立て種別'] = '袷着物（東レ シルジェリー）';
        details['八掛（裏地）色（近似色）'] =
          formatColorSpec(kimonoHakkakeColor) +
          ' ※工房ストック20色以上から近似色';
      } else {
        details['仕立て種別'] =
          '単衣着物・浴衣（MakeShopオプションで木綿／東レ セオα選択）';
      }

      const finalTitle = patternTitle.trim() || '（無題）';

      const result = await submitIroLabOrder({
        itemType: orderItemType,
        designId: freshDesignId,
        title: finalTitle,
        sheetDataUrl: masterDataUrl || undefined,
        existingImageUrl: existingHttpUrl || undefined,
        specSummary,
        details,
        requireEmailSuccess: true,
      });

      if (!result.makeshopConfigured || !result.makeshopUrl) {
        throw new Error(
          'MakeShop商品ページのURL取得に失敗しました。設定をご確認ください。'
        );
      }

      window.location.href = result.makeshopUrl;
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

  const uploadOrderButtonLabel =
    itemType === 'hanhaba'
      ? 'この画像で半幅帯・角帯に仕立てる（16,500円） →'
      : itemType === 'kyobukuro'
        ? 'この画像で京袋帯に仕立てる（28,600円） →'
        : kimonoStyle === 'awase'
          ? 'この画像で袷着物に仕立てる（66,000円） →'
          : 'この画像で単衣着物・浴衣に仕立てる（49,500円） →';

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
                  {itemType === 'kimono' && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleKimonoStyleChange('hitoe')}
                        className={`p-2.5 border text-left transition-colors ${
                          kimonoStyle === 'hitoe'
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <div className="text-[11.5px] font-medium">単衣着物・浴衣</div>
                        <div className="font-mono text-[10.5px] mt-0.5">49,500円（税込）</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleKimonoStyleChange('awase')}
                        className={`p-2.5 border text-left transition-colors ${
                          kimonoStyle === 'awase'
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <div className="text-[11.5px] font-medium">袷着物</div>
                        <div className="font-mono text-[10.5px] mt-0.5">66,000円（税込）</div>
                      </button>
                    </div>
                  )}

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
                      className="w-full py-3.5 px-4 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-[13px] font-medium tracking-[0.06em] transition-colors"
                    >
                      {uploadingImage
                        ? '画像を準備中...'
                        : isSubmittingOrder
                          ? 'デザインデータを送信中...'
                          : uploadOrderButtonLabel}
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
              obiLiningColor={obiLiningColor}
              setObiLiningColor={setObiLiningColor}
              kimonoStyle={kimonoStyle}
              setKimonoStyle={handleKimonoStyleChange}
              kimonoHakkakeColor={kimonoHakkakeColor}
              setKimonoHakkakeColor={setKimonoHakkakeColor}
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
          <span>イロラボ / IRO-LAB 色の実験室</span>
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
      : 'イロラボ｜日本の伝統色114色 × 幾何学7柄';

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

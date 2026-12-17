// app/components/preview/PreviewArea.tsx
'use client';

import React, { useState } from 'react';
import { TRADITIONAL_COLORS } from '../../lib/constants';

export interface PreviewAreaProps {
  imageUrl: string;
  blobUrl: string;
  rotatedPatternUrl: string;
  serialNumber: string;
  itemType: 'hanhaba' | 'kyobukuro' | 'kimono';
  allowedItems?: Array<'hanhaba' | 'kyobukuro' | 'kimono'>;
  displayMode: 'mockup' | 'trim' | 'data';
  creationMode: 'geometric' | 'upload';
  bgSizeMm: number;
  geoBgColor: string;
  obiLiningColor: string;
  setObiLiningColor: (c: string) => void;
  kimonoHaneriColor: string;
  setKimonoHaneriColor: (c: string) => void;
  kimonoObiageColor: string;
  setKimonoObiageColor: (c: string) => void;
  kimonoObiColor: string;
  setKimonoObiColor: (c: string) => void;
  customObiUrl: string | null;
  setCustomObiUrl?: (url: string | null) => void;
  handleCustomObiUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  customHaraUrl?: string | null;
  setCustomHaraUrl?: (url: string | null) => void;
  handleCustomHaraUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  mockupSubmitting: boolean;
  previewRef: React.RefObject<HTMLDivElement>;
  previewContainerRef: React.RefObject<HTMLDivElement>;
  handleItemTypeChange: (type: 'hanhaba' | 'kyobukuro' | 'kimono') => void;
  setDisplayMode: (mode: 'mockup' | 'trim' | 'data') => void;
  handleDownloadMapping: () => void;
  UNIVERSAL_SCALE_FACTOR: number;
}

const ITEM_CUT_WIDTH_MM: Record<'hanhaba' | 'kyobukuro' | 'kimono', number> = {
  hanhaba: 180,
  kyobukuro: 340,
  kimono: 380,
};

const ITEM_LABEL_JP: Record<'hanhaba' | 'kyobukuro' | 'kimono', string> = {
  hanhaba: '半幅帯',
  kyobukuro: '京袋帯',
  kimono: '着物',
};

const ITEM_LABEL_EN: Record<'hanhaba' | 'kyobukuro' | 'kimono', string> = {
  hanhaba: 'HANHABA OBI',
  kyobukuro: 'KYOBUKURO OBI',
  kimono: 'KIMONO',
};

function getColorLabel(hex: string): string {
  const found = TRADITIONAL_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return found ? found.name.split(' ')[0] : hex.toUpperCase();
}

export default function PreviewArea(props: PreviewAreaProps) {
  const {
    imageUrl,
    blobUrl,
    rotatedPatternUrl,
    serialNumber,
    itemType,
    allowedItems,
    displayMode,
    creationMode,
    bgSizeMm,
    geoBgColor,
    obiLiningColor,
    setObiLiningColor,
    kimonoHaneriColor,
    setKimonoHaneriColor,
    kimonoObiageColor,
    setKimonoObiageColor,
    kimonoObiColor,
    setKimonoObiColor,
    customObiUrl,
    setCustomObiUrl,
    handleCustomObiUpload,
    customHaraUrl,
    setCustomHaraUrl,
    handleCustomHaraUpload,
    mockupSubmitting,
    previewRef,
    previewContainerRef,
    handleItemTypeChange,
    setDisplayMode,
    handleDownloadMapping,
    UNIVERSAL_SCALE_FACTOR,
  } = props;

  const [activeFloatPalette, setActiveFloatPalette] = useState<
    'lining' | 'haneri' | 'obiage' | 'obi' | 'hara' | null
  >(null);
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);
  const [showTuningPanel, setShowTuningPanel] = useState<boolean>(false);

  const visibleItems: Array<'hanhaba' | 'kyobukuro' | 'kimono'> =
    allowedItems && allowedItems.length > 0
      ? allowedItems
      : ['hanhaba', 'kyobukuro', 'kimono'];

  // 1. 半幅帯パーツ定義（確定数値）
  const [hanhabaOffsets, setHanhabaOffsets] = useState([
    { id: '01_a', name: 'Layer01_a（奥羽・右側）', file: 'hanhaba_Layer01_a.png', z: 10, rot: 1, scale: 111, x: 69, y: 50 },
    { id: '01_b', name: 'Layer01_b（奥羽・左下）', file: 'hanhaba_Layer01_b.png', z: 15, rot: 3, scale: 100, x: 33, y: 50 },
    { id: '02', name: 'Layer02（奥羽・右）', file: 'hanhaba_Layer02.png', z: 20, rot: 5, scale: 108, x: 63, y: 56 },
    { id: '03', name: 'Layer03（奥垂れ）', file: 'hanhaba_Layer03.png', z: 30, rot: 13, scale: 100, x: 32, y: 40 },
    { id: '04', name: 'Layer04（手前羽・左）', file: 'hanhaba_Layer04.png', z: 40, rot: 3, scale: 109, x: 59, y: 58 },
    { id: '05', name: 'Layer05（手前羽・右）', file: 'hanhaba_Layer05.png', z: 50, rot: -8, scale: 100, x: 22, y: 35 },
    { id: '06', name: 'Layer06（手前垂れ・基準）', file: 'hanhaba_Layer06.png', z: 60, rot: -93, scale: 107, x: 74, y: 43 },
  ]);

  // 2. 京袋帯パーツ定義（確定数値）
  const [kyobukuroOffsets, setKyobukuroOffsets] = useState([
    { id: 'hara', name: '前腹（胴回り）', file: 'kyoubukurohara.png', z: 30, rot: 90, scale: 85, x: 50, y: 50 },
    { id: 'tare', name: '垂れ先', file: 'kyoubukurotare.png', z: 40, rot: -1, scale: 100, x: 76.5, y: 47 },
    { id: 'taiko', name: 'お太鼓', file: 'kyoubukurotakio.png', z: 50, rot: 1, scale: 100, x: 75.5, y: 47 },
  ]);

  // 3. 着物パーツ定義（確定数値）
  const [kimonoOffsets, setKimonoOffsets] = useState([
    { id: 'usiromigoro', name: '後ろ身頃', file: 'usiromigoro_75.png', z: 2, rot: -15, scale: 100, x: 50, y: 50 },
    { id: 'hidarisode2', name: '左袖（奥）', file: 'hidarisode2_175.png', z: 3, rot: 85, scale: 100, x: 49, y: 50 },
    { id: 'hidarisode', name: '左袖（手前）', file: 'hidarisode_150.png', z: 4, rot: 60, scale: 100, x: 49.5, y: 50 },
    { id: 'migisode', name: '右袖', file: 'migisode_165.png', z: 5, rot: 75, scale: 100, x: 49, y: 50 },
    { id: 'maemigoro2', name: '前身頃（下）', file: 'maemigoro2_140.png', z: 6, rot: 75, scale: 100, x: 45.5, y: 50 },
    { id: 'maemigoro', name: '前身頃（上）', file: 'maemigoro_105.png', z: 7, rot: 15, scale: 100, x: 50, y: 50 },
    { id: 'maeokumi', name: '前衽（おくみ）', file: 'maeokumi_110.png', z: 8, rot: 20, scale: 100, x: 50, y: 50 },
    { id: 'migieri', name: '右衿', file: 'migieri_65.png', z: 9, rot: -25, scale: 100, x: 47.5, y: 50 },
    { id: 'hidarieri', name: '左衿', file: 'hidarieri_117.png', z: 10, rot: 31, scale: 100, x: 52, y: 50 },
  ]);

  const handleOffsetChange = (
    index: number,
    axis: 'x' | 'y' | 'rot' | 'scale',
    value: number
  ) => {
    if (itemType === 'hanhaba') {
      setHanhabaOffsets((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], [axis]: value };
        return next;
      });
    } else if (itemType === 'kyobukuro') {
      setKyobukuroOffsets((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], [axis]: value };
        return next;
      });
    } else if (itemType === 'kimono') {
      setKimonoOffsets((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], [axis]: value };
        return next;
      });
    }
  };

  const handleCopyCode = () => {
    let code = '';
    if (itemType === 'hanhaba') {
      code =
        '  const hanhabaLayers = [\n' +
        hanhabaOffsets
          .map(
            (l) =>
              "    { id: '" +
              l.id +
              "', file: '" +
              l.file +
              "', z: " +
              String(l.z) +
              ', rot: ' +
              String(l.rot) +
              ', scale: ' +
              String(l.scale) +
              ", bgX: '" +
              String(l.x) +
              "%', bgY: '" +
              String(l.y) +
              "%' },"
          )
          .join('\n') +
        '\n  ];';
    } else if (itemType === 'kyobukuro') {
      code =
        '  const kyobukuroLayers = [\n' +
        kyobukuroOffsets
          .map(
            (l) =>
              "    { id: '" +
              l.id +
              "', file: '" +
              l.file +
              "', z: " +
              String(l.z) +
              ', rot: ' +
              String(l.rot) +
              ', scale: ' +
              String(l.scale) +
              ", bgX: '" +
              String(l.x) +
              "%', bgY: '" +
              String(l.y) +
              "%' },"
          )
          .join('\n') +
        '\n  ];';
    } else {
      code =
        '  const kimonoParts = [\n' +
        kimonoOffsets
          .map(
            (l) =>
              "    { id: '" +
              l.id +
              "', file: '" +
              l.file +
              "', z: " +
              String(l.z) +
              ', rot: ' +
              String(l.rot) +
              ', scale: ' +
              String(l.scale) +
              ", bgX: '" +
              String(l.x) +
              "%', bgY: '" +
              String(l.y) +
              "%' },"
          )
          .join('\n') +
        '\n  ];';
    }
    navigator.clipboard.writeText(code);
    alert('【' + ITEM_LABEL_JP[itemType] + '】の確定コードをコピーしました。');
  };

  if (!imageUrl) return null;

  const effectivePatternUrl =
    creationMode === 'geometric'
      ? imageUrl
      : rotatedPatternUrl || blobUrl || imageUrl;

  const patternBgValue = 'url("' + effectivePatternUrl + '")';

  const baseScale =
    creationMode === 'geometric'
      ? bgSizeMm * UNIVERSAL_SCALE_FACTOR
      : 400 * UNIVERSAL_SCALE_FACTOR;

  const v = '32';

  const makeMaskStyle = (fileName: string): React.CSSProperties => {
    const maskUrl = "url('/" + fileName + '?v=' + v + "')";
    return {
      maskImage: maskUrl,
      WebkitMaskImage: maskUrl,
      maskSize: 'contain',
      WebkitMaskSize: 'contain',
      maskRepeat: 'no-repeat',
      WebkitMaskRepeat: 'no-repeat',
      maskPosition: 'center',
      WebkitMaskPosition: 'center',
    };
  };

  const renderHanhabaLayers = () => (
    <div className="relative w-full h-full overflow-hidden bg-white">
      {hanhabaOffsets.map((layer) => (
        <div
          key={layer.id}
          className="absolute inset-0 pointer-events-none"
          style={{ zIndex: layer.z, ...makeMaskStyle(layer.file) }}
        >
          <div
            style={{
              position: 'absolute',
              top: '-25%',
              left: '-25%',
              width: '150%',
              height: '150%',
              backgroundImage: patternBgValue,
              backgroundSize: String(baseScale * (layer.scale / 100)) + '% auto',
              backgroundRepeat: 'repeat',
              backgroundPosition: String(layer.x) + '% ' + String(layer.y) + '%',
              transform: 'rotate(' + String(layer.rot) + 'deg)',
              transformOrigin: 'center center',
              backgroundColor:
                creationMode === 'geometric' ? geoBgColor : 'transparent',
              transition:
                'background-position 0.05s ease-out, transform 0.05s ease-out, background-size 0.05s ease-out',
            }}
          />
        </div>
      ))}

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 65, ...makeMaskStyle('hanhaba_Layer07.png') }}
      >
        <div className="w-full h-full" style={{ backgroundColor: obiLiningColor }} />
      </div>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 70,
          backgroundImage: "url('/hanhaba_Layer_kage.png?v=" + v + "')",
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          mixBlendMode: 'multiply',
          opacity: 0.5,
        }}
      />
    </div>
  );

  const renderKyobukuroLayers = () => (
    <div className="relative w-full h-full overflow-hidden bg-white">
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 10 }}>
        <img
          src={'/kyoubukurogrand.png?v=' + v}
          alt=""
          className="w-full h-full object-contain"
        />
      </div>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 20, ...makeMaskStyle('kyoubukurouraji.png') }}
      >
        <div className="w-full h-full" style={{ backgroundColor: obiLiningColor }} />
      </div>

      {kyobukuroOffsets.map((layer) => {
        const isHara = layer.id === 'hara';
        const useIndividualHara = isHara && Boolean(customHaraUrl);

        const layerPatternUrl = useIndividualHara
          ? customHaraUrl || effectivePatternUrl
          : effectivePatternUrl;
        const layerRot = useIndividualHara ? 0 : layer.rot;
        const layerBgPos = useIndividualHara
          ? 'center center'
          : String(layer.x) + '% ' + String(layer.y) + '%';
        const layerBgSize = useIndividualHara
          ? 'cover'
          : String(baseScale * (layer.scale / 100)) + '% auto';
        const layerRepeat = useIndividualHara ? 'no-repeat' : 'repeat';

        return (
          <div
            key={layer.id}
            className="absolute inset-0 pointer-events-none"
            style={{ zIndex: layer.z, ...makeMaskStyle(layer.file) }}
          >
            <div
              style={{
                position: 'absolute',
                top: '-25%',
                left: '-25%',
                width: '150%',
                height: '150%',
                backgroundImage: 'url("' + layerPatternUrl + '")',
                backgroundSize: layerBgSize,
                backgroundRepeat: layerRepeat,
                backgroundPosition: layerBgPos,
                transform: 'rotate(' + String(layerRot) + 'deg)',
                transformOrigin: 'center center',
                backgroundColor:
                  !useIndividualHara && creationMode === 'geometric'
                    ? geoBgColor
                    : 'transparent',
                transition:
                  'background-position 0.05s ease-out, transform 0.05s ease-out, background-size 0.05s ease-out',
              }}
            />
          </div>
        );
      })}

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 60,
          backgroundImage: "url('/kyoubukuromask.png?v=" + v + "')",
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          mixBlendMode: 'multiply',
          opacity: 0.5,
        }}
      />
    </div>
  );

  const renderKimonoLayers = () => (
    <div className="relative w-full h-full overflow-hidden bg-white">
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 1 }}>
        <img
          src={'/haikei.png?v=' + v}
          alt=""
          className="w-full h-full object-contain"
        />
      </div>

      {kimonoOffsets.map((part) => (
        <div
          key={part.id}
          className="absolute inset-0 pointer-events-none"
          style={{ zIndex: part.z, ...makeMaskStyle(part.file) }}
        >
          <div
            style={{
              position: 'absolute',
              top: '-25%',
              left: '-25%',
              width: '150%',
              height: '150%',
              backgroundImage: patternBgValue,
              backgroundSize: String(baseScale * (part.scale / 100)) + '% auto',
              backgroundRepeat: 'repeat',
              backgroundPosition: String(part.x) + '% ' + String(part.y) + '%',
              transform: 'rotate(' + String(part.rot) + 'deg)',
              transformOrigin: 'center center',
              backgroundColor:
                creationMode === 'geometric' ? geoBgColor : 'transparent',
              transition:
                'background-position 0.05s ease-out, transform 0.05s ease-out, background-size 0.05s ease-out',
            }}
          />
        </div>
      ))}

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 11, ...makeMaskStyle('haneri.png') }}
      >
        <div className="w-full h-full" style={{ backgroundColor: kimonoHaneriColor }} />
      </div>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 12, ...makeMaskStyle('obiage.png') }}
      >
        <div className="w-full h-full" style={{ backgroundColor: kimonoObiageColor }} />
      </div>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 13, ...makeMaskStyle('obi_2.png') }}
      >
        {customObiUrl ? (
          <div
            className="w-full h-full"
            style={{
              backgroundImage: 'url("' + customObiUrl + '")',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
            }}
          />
        ) : (
          <div className="w-full h-full" style={{ backgroundColor: kimonoObiColor }} />
        )}
      </div>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 14,
          backgroundImage: "url('/jyouzan.png?v=" + v + "')",
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          mixBlendMode: 'multiply',
          opacity: 0.5,
        }}
      />
    </div>
  );

  const currentOffsets =
    itemType === 'hanhaba'
      ? hanhabaOffsets
      : itemType === 'kyobukuro'
        ? kyobukuroOffsets
        : kimonoOffsets;

  const cutWidthMm = ITEM_CUT_WIDTH_MM[itemType];
  const sideTrimMm = (400 - cutWidthMm) / 2;

  return (
    <div
      ref={previewRef}
      className="w-full shrink-0 lg:sticky lg:top-20 z-30 flex flex-col gap-2.5"
    >
      <div className="bg-white border border-neutral-200 overflow-hidden animate-fade-in">
        {/* ラボ上帯：アイテム切替（または単独ラベル） ＋ 標本ID */}
        <div className="px-4 py-2.5 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 bg-white">
          {visibleItems.length > 1 ? (
            <div className="inline-flex bg-neutral-100 p-0.5 border border-neutral-200">
              {visibleItems.map((type) => {
                const active = itemType === type;
                const btnClass =
                  'px-3 py-1 text-[11px] tracking-[0.06em] transition-colors ' +
                  (active
                    ? 'bg-neutral-950 text-white font-medium'
                    : 'text-neutral-600 hover:text-neutral-950');
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      handleItemTypeChange(type);
                      setActiveFloatPalette(null);
                    }}
                    className={btnClass}
                  >
                    {ITEM_LABEL_JP[type]}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="inline-flex items-center gap-2.5">
              <span className="px-2.5 py-1 text-[11px] font-medium tracking-[0.08em] bg-neutral-950 text-white">
                {ITEM_LABEL_JP[itemType]}
              </span>
              <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400">
                {ITEM_LABEL_EN[itemType]}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.12em] text-neutral-400 tabular-nums">
            <span className="hidden sm:inline">
              {serialNumber || 'SPECIMEN'}
            </span>
            <span className="text-neutral-700 font-medium">
              W {cutWidthMm}mm
            </span>
          </div>
        </div>

        {/* 表示モードタブ */}
        <div className="px-4 border-b border-neutral-200 flex items-center justify-between gap-2 bg-neutral-50/60">
          <div className="flex items-stretch gap-4 overflow-x-auto scrollbar-thin">
            <button
              type="button"
              onClick={() => setDisplayMode('mockup')}
              className={
                'relative py-2.5 text-[11px] tracking-[0.06em] whitespace-nowrap transition-colors ' +
                (displayMode === 'mockup'
                  ? 'text-neutral-950 font-medium'
                  : 'text-neutral-500 hover:text-neutral-900')
              }
            >
              実寸マッピング
              {displayMode === 'mockup' && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950" />
              )}
            </button>

            {itemType === 'kyobukuro' && (
              <button
                type="button"
                onClick={() => setDisplayMode('trim')}
                className={
                  'relative py-2.5 text-[11px] tracking-[0.06em] whitespace-nowrap transition-colors ' +
                  (displayMode === 'trim'
                    ? 'text-neutral-950 font-medium'
                    : 'text-neutral-500 hover:text-neutral-900')
                }
              >
                34cm 裁断範囲
                {displayMode === 'trim' && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setDisplayMode('data')}
              className={
                'relative py-2.5 text-[11px] tracking-[0.06em] whitespace-nowrap transition-colors ' +
                (displayMode === 'data'
                  ? 'text-neutral-950 font-medium'
                  : 'text-neutral-500 hover:text-neutral-900')
              }
            >
              {itemType === 'hanhaba' ? '18cm 反復データ' : '40cm 原画データ'}
              {displayMode === 'data' && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsZoomModalOpen(true)}
            className="shrink-0 font-mono text-[10px] tracking-[0.14em] text-neutral-500 hover:text-neutral-950 transition-colors flex items-center gap-1 py-1"
            title="拡大プレビュー"
          >
            <svg
              viewBox="0 0 16 16"
              width="12"
              height="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <path d="M9.5 2.5h4v4" />
              <path d="M13.5 2.5l-4 4" />
              <path d="M6.5 13.5h-4v-4" />
              <path d="M2.5 13.5l4-4" />
            </svg>
            <span className="hidden sm:inline">ZOOM</span>
          </button>
        </div>

        {/* 描画ステージ（純白） */}
        <div className="bg-white relative flex flex-col items-center justify-center px-5 py-7 sm:px-10 sm:py-10 min-h-[360px] sm:min-h-[470px]">
          <span aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3.5 h-3 w-3 border-t border-l border-neutral-300" />
          <span aria-hidden="true" className="pointer-events-none absolute top-3.5 right-3.5 h-3 w-3 border-t border-r border-neutral-300" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-3.5 left-3.5 h-3 w-3 border-b border-l border-neutral-300" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-3.5 right-3.5 h-3 w-3 border-b border-r border-neutral-300" />

          {displayMode === 'mockup' && (
            <div className="w-full flex flex-col items-center animate-fade-in">
              <div
                ref={previewContainerRef}
                className="relative mx-auto w-[270px] sm:w-[400px] lg:w-[460px] max-w-full aspect-square bg-white overflow-hidden"
              >
                {itemType === 'hanhaba' && renderHanhabaLayers()}
                {itemType === 'kyobukuro' && renderKyobukuroLayers()}
                {itemType === 'kimono' && renderKimonoLayers()}
              </div>
            </div>
          )}

          {displayMode === 'trim' && itemType === 'kyobukuro' && (
            <div className="w-full flex flex-col items-center animate-fade-in gap-3">
              <div
                className="relative w-[272px] sm:w-[340px] mx-auto border border-neutral-200 bg-white overflow-hidden"
                style={{ aspectRatio: '34 / 40' }}
              >
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundImage: patternBgValue,
                    backgroundSize:
                      creationMode === 'geometric'
                        ? String((bgSizeMm / 340) * 100) + '% auto'
                        : String((400 / 340) * 100) + '% auto',
                    backgroundPosition: 'center center',
                    backgroundRepeat: 'repeat',
                    backgroundColor:
                      creationMode === 'geometric' ? geoBgColor : '#fff',
                  }}
                />
              </div>
              <span className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 tabular-nums">
                TRIM 340 × 400 mm（左右各 30mm カット）
              </span>
            </div>
          )}

          {displayMode === 'data' && (
            <div className="flex flex-col items-center w-full animate-fade-in gap-3">
              {itemType === 'hanhaba' ? (
                <React.Fragment>
                  <div
                    className="relative mx-auto border border-neutral-200 bg-white overflow-hidden"
                    style={{ width: '216px', height: '460px' }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{
                        backgroundImage: patternBgValue,
                        backgroundSize:
                          creationMode === 'geometric'
                            ? String((bgSizeMm / 180) * 100) + '% auto'
                            : String((400 / 180) * 100) + '% auto',
                        backgroundPosition: 'center top',
                        backgroundRepeat: 'repeat',
                        backgroundColor:
                          creationMode === 'geometric' ? geoBgColor : '#fff',
                      }}
                    />
                  </div>
                  <span className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 tabular-nums">
                    CUT 180mm（中央基準・左右各 110mm カット）
                  </span>
                </React.Fragment>
              ) : (
                <React.Fragment>
                  <div className="relative w-[260px] sm:w-[390px] aspect-square mx-auto border border-neutral-200 bg-white overflow-hidden">
                    <div
                      className="absolute inset-0"
                      style={{
                        backgroundImage: patternBgValue,
                        backgroundSize:
                          creationMode === 'geometric'
                            ? String((bgSizeMm / 400) * 100) + '% auto'
                            : '100% auto',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'repeat',
                        backgroundColor:
                          creationMode === 'geometric' ? geoBgColor : '#fff',
                      }}
                    />
                  </div>
                  <span className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 tabular-nums">
                    MASTER 400 × 400 mm（REPEAT {bgSizeMm}mm 角）
                  </span>
                </React.Fragment>
              )}
            </div>
          )}
        </div>

        {/* 下部ラボバー */}
        <div className="border-t border-neutral-200 bg-neutral-50/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {itemType === 'kimono' ? (
              <React.Fragment>
                <button
                  type="button"
                  onClick={() =>
                    setActiveFloatPalette(
                      activeFloatPalette === 'haneri' ? null : 'haneri'
                    )
                  }
                  className={
                    'flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] border transition-colors ' +
                    (activeFloatPalette === 'haneri'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
                  }
                >
                  <span
                    className="h-2.5 w-2.5 border border-black/15 shrink-0"
                    style={{ backgroundColor: kimonoHaneriColor }}
                  />
                  <span>半衿</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveFloatPalette(
                      activeFloatPalette === 'obiage' ? null : 'obiage'
                    )
                  }
                  className={
                    'flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] border transition-colors ' +
                    (activeFloatPalette === 'obiage'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
                  }
                >
                  <span
                    className="h-2.5 w-2.5 border border-black/15 shrink-0"
                    style={{ backgroundColor: kimonoObiageColor }}
                  />
                  <span>帯揚</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveFloatPalette(
                      activeFloatPalette === 'obi' ? null : 'obi'
                    )
                  }
                  className={
                    'flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] border transition-colors ' +
                    (activeFloatPalette === 'obi'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
                  }
                >
                  <span
                    className="h-2.5 w-2.5 border border-black/15 shrink-0"
                    style={{ backgroundColor: kimonoObiColor }}
                  />
                  <span>帯{customObiUrl ? '（画像）' : ''}</span>
                </button>
              </React.Fragment>
            ) : itemType === 'kyobukuro' ? (
              <React.Fragment>
                <button
                  type="button"
                  onClick={() =>
                    setActiveFloatPalette(
                      activeFloatPalette === 'lining' ? null : 'lining'
                    )
                  }
                  className={
                    'flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] border transition-colors ' +
                    (activeFloatPalette === 'lining'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
                  }
                >
                  <span
                    className="h-2.5 w-2.5 border border-black/15 shrink-0"
                    style={{ backgroundColor: obiLiningColor }}
                  />
                  <span>裏地：{getColorLabel(obiLiningColor)}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveFloatPalette(
                      activeFloatPalette === 'hara' ? null : 'hara'
                    )
                  }
                  className={
                    'flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] border transition-colors ' +
                    (activeFloatPalette === 'hara'
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
                  }
                >
                  <span>前腹{customHaraUrl ? '（個別画像）' : '（連動）'}</span>
                </button>
              </React.Fragment>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setActiveFloatPalette(
                    activeFloatPalette === 'lining' ? null : 'lining'
                  )
                }
                className={
                  'flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] border transition-colors ' +
                  (activeFloatPalette === 'lining'
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400')
                }
              >
                <span
                  className="h-2.5 w-2.5 border border-black/15 shrink-0"
                  style={{ backgroundColor: obiLiningColor }}
                />
                <span>裏地：{getColorLabel(obiLiningColor)}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline font-mono text-[9.5px] tracking-[0.1em] text-neutral-400 tabular-nums">
              TRIM ±{sideTrimMm}mm
            </span>
            {displayMode === 'mockup' && (
              <button
                type="button"
                onClick={handleDownloadMapping}
                disabled={mockupSubmitting}
                className="px-2.5 py-1 text-[10.5px] border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950 hover:text-neutral-950 transition-colors disabled:opacity-40"
              >
                {mockupSubmitting ? '作成中...' : 'PNG保存'}
              </button>
            )}
          </div>
        </div>

        {/* 展開パレット */}
        {activeFloatPalette && (
          <div className="border-t border-neutral-200 bg-white px-4 py-3.5 animate-fade-in">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-medium tracking-[0.04em] text-neutral-900">
                {activeFloatPalette === 'lining' && '帯の裏地色を選択'}
                {activeFloatPalette === 'haneri' && '半衿の色を選択'}
                {activeFloatPalette === 'obiage' && '帯揚の色を選択'}
                {activeFloatPalette === 'obi' && '着物の帯を指定'}
                {activeFloatPalette === 'hara' && '京袋帯の前腹（胴回り）を指定'}
              </span>
              <button
                type="button"
                onClick={() => setActiveFloatPalette(null)}
                className="font-mono text-[10px] tracking-[0.12em] text-neutral-400 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>

            {activeFloatPalette === 'hara' && (
              <div className="flex flex-col gap-2.5">
                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  太鼓柄とは別のデザインを前腹（お腹正面）に配置したい場合に、画像を個別に設定できます。
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomHaraUrl?.(null);
                      setActiveFloatPalette(null);
                    }}
                    className={
                      'flex-1 py-2 text-[11px] border transition-colors ' +
                      (!customHaraUrl
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900')
                    }
                  >
                    太鼓柄と連動
                  </button>
                  <label
                    className={
                      'flex-1 py-2 text-[11px] text-center border cursor-pointer transition-colors ' +
                      (customHaraUrl
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900')
                    }
                  >
                    画像を選択
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        handleCustomHaraUpload?.(e);
                        setActiveFloatPalette(null);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeFloatPalette === 'obi' && (
              <div className="flex gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => setCustomObiUrl?.(null)}
                  className={
                    'flex-1 py-1.5 text-[11px] border transition-colors ' +
                    (!customObiUrl
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900')
                  }
                >
                  伝統色無地
                </button>
                <label
                  className={
                    'flex-1 py-1.5 text-[11px] text-center border cursor-pointer transition-colors ' +
                    (customObiUrl
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900')
                  }
                >
                  画像を選択
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      handleCustomObiUpload?.(e);
                      setActiveFloatPalette(null);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {!(
              activeFloatPalette === 'hara' ||
              (activeFloatPalette === 'obi' && customObiUrl)
            ) && (
              <div className="max-h-[168px] overflow-y-auto pr-1 scrollbar-thin grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-10 gap-1">
                {TRADITIONAL_COLORS.map((col) => (
                  <button
                    key={col.name}
                    type="button"
                    title={col.name + ' ' + col.hex.toUpperCase()}
                    onClick={() => {
                      if (activeFloatPalette === 'lining') setObiLiningColor(col.hex);
                      if (activeFloatPalette === 'haneri') setKimonoHaneriColor(col.hex);
                      if (activeFloatPalette === 'obiage') setKimonoObiageColor(col.hex);
                      if (activeFloatPalette === 'obi') {
                        setKimonoObiColor(col.hex);
                        setCustomObiUrl?.(null);
                      }
                      setActiveFloatPalette(null);
                    }}
                    className="group relative aspect-square border border-black/10 transition-transform hover:scale-105 hover:z-10 hover:border-neutral-950"
                    style={{ backgroundColor: col.hex }}
                  >
                    <span className="sr-only">{col.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 工房スタッフ専用：柄あわせ調整 */}
      <div className="flex items-center justify-between px-1">
        <span className="font-mono text-[9.5px] tracking-[0.14em] text-neutral-400 tabular-nums">
          MASTER 400×400mm / REPEAT {bgSizeMm}mm
        </span>
        <button
          type="button"
          onClick={() => setShowTuningPanel(!showTuningPanel)}
          className="font-mono text-[9.5px] tracking-[0.12em] text-neutral-400 hover:text-neutral-900 transition-colors"
        >
          {showTuningPanel ? 'CLOSE ADJUST ×' : 'PATTERN ADJUST'}
        </button>
      </div>

      {showTuningPanel && (
        <div className="bg-white border border-neutral-300 p-4 text-left animate-fade-in">
          <div className="mb-3 pb-2.5 border-b border-neutral-200 flex items-baseline justify-between gap-2">
            <div>
              <h4 className="text-[11px] font-semibold tracking-[0.06em] text-neutral-950">
                柄あわせ微調整（{ITEM_LABEL_JP[itemType]}）
              </h4>
              <p className="text-[10px] text-neutral-500 mt-0.5">
                裁断前の送り確認用。注文データには影響しません。
              </p>
            </div>
          </div>

          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1 scrollbar-thin">
            {currentOffsets.map((layer, idx) => (
              <div
                key={layer.id}
                className="p-3 border border-neutral-200 bg-neutral-50/50"
              >
                <div className="flex justify-between items-center mb-2.5">
                  <span className="text-[11px] font-medium text-neutral-900">
                    {layer.name}
                  </span>
                  <span className="font-mono text-[9.5px] text-neutral-400">
                    {layer.file}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                  <div>
                    <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
                      <span>X</span>
                      <span className="font-mono text-neutral-900">{layer.x}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="0.5"
                      value={layer.x}
                      onChange={(e) =>
                        handleOffsetChange(idx, 'x', Number(e.target.value))
                      }
                      className="lab-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
                      <span>Y</span>
                      <span className="font-mono text-neutral-900">{layer.y}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="0.5"
                      value={layer.y}
                      onChange={(e) =>
                        handleOffsetChange(idx, 'y', Number(e.target.value))
                      }
                      className="lab-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
                      <span>ROT</span>
                      <span className="font-mono text-neutral-900">{layer.rot}°</span>
                    </div>
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      step="1"
                      value={layer.rot}
                      onChange={(e) =>
                        handleOffsetChange(idx, 'rot', Number(e.target.value))
                      }
                      className="lab-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-neutral-500 mb-1.5 tabular-nums">
                      <span>SCALE</span>
                      <span className="font-mono text-neutral-900">{layer.scale}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="150"
                      step="1"
                      value={layer.scale}
                      onChange={(e) =>
                        handleOffsetChange(idx, 'scale', Number(e.target.value))
                      }
                      className="lab-slider"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 mt-3 border-t border-neutral-200">
            <button
              type="button"
              onClick={handleCopyCode}
              className="w-full py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] tracking-[0.06em] transition-colors"
            >
              確定数値をコピー
            </button>
          </div>
        </div>
      )}

      {/* 全画面拡大モーダル */}
      {isZoomModalOpen && (
        <div
          style={{ zIndex: 99999 }}
          className="fixed inset-0 bg-white/95 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 animate-fade-in"
          onClick={() => setIsZoomModalOpen(false)}
        >
          <div
            className="relative w-full max-w-[680px] bg-white border border-neutral-200 p-5 sm:p-8 flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between mb-4 pb-3 border-b border-neutral-200">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">
                  ZOOM VIEW
                </span>
                <span className="text-xs font-medium text-neutral-950">
                  {ITEM_LABEL_JP[itemType]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="font-mono text-[11px] tracking-[0.12em] text-neutral-500 hover:text-neutral-950"
              >
                CLOSE ×
              </button>
            </div>
            <div className="w-full max-w-[560px] aspect-square bg-white relative overflow-hidden">
              {itemType === 'hanhaba' && renderHanhabaLayers()}
              {itemType === 'kyobukuro' && renderKyobukuroLayers()}
              {itemType === 'kimono' && renderKimonoLayers()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

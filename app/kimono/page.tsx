'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import LabHeader from '../components/LabHeader';
import GeometricDesignerPanel, {
  GeometricDesignState,
  buildGeometricPatternOutput,
} from '../components/GeometricDesignerPanel';
import TextilePreviewArea, {
  renderGeometricTilePngDataUrl,
} from '../components/TextilePreviewArea';
import { processMakeshopOrder } from '../lib/orders/makeshop';
import { isLightColor } from '../lib/colors';

type KimonoLabItemType = 'kimono' | 'hanhaba' | 'kyobukuro';

interface ItemPreset {
  id: string;
  label: string;
  design: GeometricDesignState;
}

interface KimonoItemConfig {
  id: KimonoLabItemType;
  label: string;
  englishLabel: string;
  idPrefix: string;
  defaultTitle: string;
  sizeSummary: string;
  renderWidthMm: number;
  description: string;
  previewNote: string;
  memoPlaceholder: string;
  careNote: string;
  coordLabel: string;
  coordBarHeightClass: string;
  coordHint: string;
  defaultDesign: GeometricDesignState;
  presets: ItemPreset[];
}

const ITEM_ORDER: KimonoLabItemType[] = ['kimono', 'hanhaba', 'kyobukuro'];

const ITEM_CONFIGS: Record<KimonoLabItemType, KimonoItemConfig> = {
  kimono: {
    id: 'kimono',
    label: '着物',
    englishLabel: 'KIMONO',
    idPrefix: 'KMN',
    defaultTitle: 'カスタム着物',
    sizeSummary: '反物幅 約38cm',
    renderWidthMm: 380,
    description:
      '日本の伝統色114色と6種の幾何学パターンをミリ単位で調整し、着用全体イメージと原寸スワッチの両方を確認しながら着物を設計できます。',
    previewNote:
      '「着物イメージ」は全体のバランス確認用です。実際の柄の大きさは「平面スワッチ」および1リピート寸法（mm）をご確認ください。',
    memoPlaceholder: '例：身丈163cm・裄68cm・広衿・単衣仕立て希望 など',
    careNote:
      '実際の柄合わせ・裁断位置は反物幅およびお仕立て寸法により前後する場合があります。',
    coordLabel: '合わせ帯の色（配色バランス参考）',
    coordBarHeightClass: 'h-12',
    coordHint: '着物地に帯を巻いた時の色対比（イメージ）',
    defaultDesign: {
      patternId: 'ichimatsu',
      bgColor: '#f2eada', // 生成り
      patternColor: '#223a70', // 紺色
      primaryMm: 22,
      secondaryMm: 22,
    },
    presets: [
      {
        id: 'kmn-ichimatsu',
        label: '生成り × 紺（市松）',
        design: {
          patternId: 'ichimatsu',
          bgColor: '#f2eada',
          patternColor: '#223a70',
          primaryMm: 22,
          secondaryMm: 22,
        },
      },
      {
        id: 'kmn-stripe',
        label: '濃藍 × 白練（縦縞）',
        design: {
          patternId: 'stripe_v',
          bgColor: '#0f2350',
          patternColor: '#f3f3f2',
          primaryMm: 8,
          secondaryMm: 16,
        },
      },
      {
        id: 'kmn-grid',
        label: '利休鼠 × 生成り（格子）',
        design: {
          patternId: 'grid',
          bgColor: '#888e7e',
          patternColor: '#f2eada',
          primaryMm: 4,
          secondaryMm: 30,
        },
      },
      {
        id: 'kmn-shippo',
        label: '小豆 × 鳥の子（七宝）',
        design: {
          patternId: 'shippo',
          bgColor: '#96514d',
          patternColor: '#fff1cf',
          primaryMm: 42,
          secondaryMm: 2,
        },
      },
    ],
  },
  hanhaba: {
    id: 'hanhaba',
    label: '半幅帯',
    englishLabel: 'HANHABA OBI',
    idPrefix: 'HHB',
    defaultTitle: 'カスタム半幅帯',
    sizeSummary: '帯幅 17cm × 長さ 約400cm',
    renderWidthMm: 170,
    description:
      '帯幅17cmの軽やかな半幅帯に合わせて、柄の幅・間隔・配色をミリ単位で設計できます。着物との色合わせもその場で確認可能です。',
    previewNote:
      '帯幅17cmの一部を切り出して表示しています。拡大率を1×にすると原寸比率に近い密度感でご覧いただけます。',
    memoPlaceholder: '例：長さ420cm希望・裏面は生成り無地希望 など',
    careNote:
      '実際の仕上がり寸法・柄の出方は裁断および縫製仕様により前後する場合があります。',
    coordLabel: '合わせ着物の色（帯を巻いた印象）',
    coordBarHeightClass: 'h-10',
    coordHint: '着物地に半幅帯（幅17cm）を合わせたイメージ',
    defaultDesign: {
      patternId: 'stripe_v',
      bgColor: '#f6f1e6',
      patternColor: '#b94047', // 臙脂色
      primaryMm: 10,
      secondaryMm: 14,
    },
    presets: [
      {
        id: 'hhb-stripe',
        label: '生成り × 臙脂（縦縞）',
        design: {
          patternId: 'stripe_v',
          bgColor: '#f2eada',
          patternColor: '#b94047',
          primaryMm: 10,
          secondaryMm: 14,
        },
      },
      {
        id: 'hhb-ichimatsu',
        label: '漆黒 × 芥子（市松）',
        design: {
          patternId: 'ichimatsu',
          bgColor: '#17161a',
          patternColor: '#d0af4c',
          primaryMm: 20,
          secondaryMm: 20,
        },
      },
      {
        id: 'hhb-dot',
        label: '水浅葱 × 白練（水玉）',
        design: {
          patternId: 'polkadot',
          bgColor: '#80aba9',
          patternColor: '#f3f3f2',
          primaryMm: 14,
          secondaryMm: 18,
        },
      },
      {
        id: 'hhb-border',
        label: '焦茶 × 練色（横縞）',
        design: {
          patternId: 'stripe_h',
          bgColor: '#6f4b3e',
          patternColor: '#ede4cd',
          primaryMm: 12,
          secondaryMm: 20,
        },
      },
    ],
  },
  kyobukuro: {
    id: 'kyobukuro',
    label: '京袋帯',
    englishLabel: 'KYOBUKURO OBI',
    idPrefix: 'KBK',
    defaultTitle: 'カスタム京袋帯',
    sizeSummary: '帯幅 31cm × 長さ 約380cm',
    renderWidthMm: 310,
    description:
      'お太鼓幅31cmのバランスに合わせて、七宝・格子・市松などの存在感と配色の奥行きを検証しながら京袋帯を設計できます。',
    previewNote:
      'お太鼓幅31cmの一部を表示しています。胴に巻いた時は半幅（約15.5cm）の見え方になるため、大きめリピートは平面スワッチでもご確認ください。',
    memoPlaceholder: '例：裏地は紺色希望・お太鼓の柄位置について相談 など',
    careNote:
      '実際の仕上がり寸法・柄の出方は裁断および縫製仕様により前後する場合があります。',
    coordLabel: '合わせ着物の色（お太鼓・胴回りの印象）',
    coordBarHeightClass: 'h-16',
    coordHint: '着物地に京袋帯（幅31cm）を合わせたイメージ',
    defaultDesign: {
      patternId: 'shippo',
      bgColor: '#202746', // 勝色
      patternColor: '#e6b422', // 金色
      primaryMm: 42,
      secondaryMm: 2,
    },
    presets: [
      {
        id: 'kbk-shippo',
        label: '勝色 × 金（七宝）',
        design: {
          patternId: 'shippo',
          bgColor: '#202746',
          patternColor: '#e6b422',
          primaryMm: 42,
          secondaryMm: 2,
        },
      },
      {
        id: 'kbk-grid',
        label: '深緑 × 鳥の子（格子）',
        design: {
          patternId: 'grid',
          bgColor: '#00552e',
          patternColor: '#fff1cf',
          primaryMm: 6,
          secondaryMm: 28,
        },
      },
      {
        id: 'kbk-border',
        label: '墨色 × 胡桃（横縞）',
        design: {
          patternId: 'stripe_h',
          bgColor: '#33302d',
          patternColor: '#a86f4c',
          primaryMm: 16,
          secondaryMm: 22,
        },
      },
      {
        id: 'kbk-ichimatsu',
        label: '蘇芳 × 灰白（市松）',
        design: {
          patternId: 'ichimatsu',
          bgColor: '#9e3d3f',
          patternColor: '#e9e4d4',
          primaryMm: 30,
          secondaryMm: 30,
        },
      },
    ],
  },
};

const COORD_SWATCHES = [
  { name: '生成り', hex: '#f2eada' },
  { name: '漆黒', hex: '#17161a' },
  { name: '紺色', hex: '#223a70' },
  { name: '臙脂色', hex: '#b94047' },
  { name: '青磁色', hex: '#7ebea5' },
  { name: '芥子色', hex: '#d0af4c' },
];

const DEFAULT_TITLES = new Set(
  ITEM_ORDER.map((id) => ITEM_CONFIGS[id].defaultTitle)
);

function parseKimonoItemParam(raw: string | null): KimonoLabItemType {
  if (raw === 'hanhaba' || raw === 'kyobukuro' || raw === 'kimono') {
    return raw;
  }
  return 'kimono';
}

function createSerialId(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `IRO-${prefix}-${num}`;
}

function KimonoLabContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlItem = parseKimonoItemParam(searchParams.get('item'));

  const [activeItem, setActiveItem] = useState<KimonoLabItemType>(urlItem);
  const [design, setDesign] = useState<GeometricDesignState>(
    ITEM_CONFIGS[urlItem].defaultDesign
  );
  const [title, setTitle] = useState(ITEM_CONFIGS[urlItem].defaultTitle);
  const [memo, setMemo] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [coordHex, setCoordHex] = useState(
    urlItem === 'kimono' ? COORD_SWATCHES[3].hex : COORD_SWATCHES[0].hex
  );
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    message: string;
    redirectUrl?: string;
  } | null>(null);

  const prevUrlItemRef = useRef<KimonoLabItemType>(urlItem);
  const copyTimerRef = useRef<number | null>(null);

  const config = ITEM_CONFIGS[activeItem];

  useEffect(() => {
    setSerialNumber(createSerialId(ITEM_CONFIGS[activeItem].idPrefix));
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
    // 初回マウント時のみ採番（アイテム切替時は switchItem で再採番）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (urlItem === prevUrlItemRef.current) return;
    prevUrlItemRef.current = urlItem;
    setActiveItem(urlItem);
    setTitle((prev) =>
      DEFAULT_TITLES.has(prev) || prev.trim() === ''
        ? ITEM_CONFIGS[urlItem].defaultTitle
        : prev
    );
    setSerialNumber(createSerialId(ITEM_CONFIGS[urlItem].idPrefix));
    setSubmitResult(null);
    setSubmitError(null);
  }, [urlItem]);

  const handleSelectItem = (nextItem: KimonoLabItemType) => {
    if (nextItem === activeItem) return;
    prevUrlItemRef.current = nextItem;
    setActiveItem(nextItem);
    setTitle((prev) =>
      DEFAULT_TITLES.has(prev) || prev.trim() === ''
        ? ITEM_CONFIGS[nextItem].defaultTitle
        : prev
    );
    setSerialNumber(createSerialId(ITEM_CONFIGS[nextItem].idPrefix));
    setSubmitResult(null);
    setSubmitError(null);
    router.replace(`/kimono?item=${nextItem}`, { scroll: false });
  };

  const output = useMemo(() => buildGeometricPatternOutput(design), [design]);
  const trimmedTitle = title.trim() || config.defaultTitle;
  const activeCoord = COORD_SWATCHES.find((c) => c.hex === coordHex);

  const fullSpecSummary = useMemo(() => {
    const lines = [
      `アイテム: ${config.label}（${config.sizeSummary}）`,
      output.specSummary,
    ];
    if (memo.trim()) {
      lines.push(`メモ: ${memo.trim()}`);
    }
    return lines.join('\n');
  }, [config.label, config.sizeSummary, output.specSummary, memo]);

  const handleCopySpec = async () => {
    const text = [
      `ID: ${serialNumber || `IRO-${config.idPrefix}`}`,
      `品名: ${trimmedTitle}`,
      fullSpecSummary,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback('copied');
    } catch {
      setCopyFeedback('error');
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback('idle');
    }, 2500);
  };

  const handleRegenerateId = () => {
    setSerialNumber(createSerialId(config.idPrefix));
    setSubmitResult(null);
    setSubmitError(null);
  };

  const handleSubmitOrder = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitResult(null);

    try {
      const currentId = serialNumber || createSerialId(config.idPrefix);
      if (!serialNumber) {
        setSerialNumber(currentId);
      }

      const imageUrl = await renderGeometricTilePngDataUrl(
        output,
        config.renderWidthMm,
        1200,
        1200
      );

      const result = await processMakeshopOrder({
        title: trimmedTitle,
        serialNumber: currentId,
        imageUrl,
        itemType: activeItem,
        creationMode: 'geometric',
        specSummary: fullSpecSummary,
      });

      if (!result.success) {
        throw new Error(result.message || 'データ送信に失敗しました。');
      }

      setSubmitResult({
        message:
          result.message ||
          '工房へのデータ送信が完了しました。仕様テキストはクリップボードにもコピーされています。',
        redirectUrl: result.redirectUrl,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'データ送信処理に失敗しました。時間をおいてもう一度お試しください。';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f1e6] text-[#26211c]">
      <LabHeader
        subtitle="着物・半幅帯・京袋帯 カスタムシミュレーター"
        rightSlot={
          <Link
            href="/zori"
            className="border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#8b1e2a] hover:text-[#8b1e2a]"
          >
            草履を合わせる →
          </Link>
        }
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* アイテム切替タブ */}
        <section
          aria-label="アイテム切り替え"
          className="grid grid-cols-3 gap-2 sm:flex sm:gap-2"
        >
          {ITEM_ORDER.map((itemId) => {
            const itemCfg = ITEM_CONFIGS[itemId];
            const isActive = itemId === activeItem;
            return (
              <button
                key={itemId}
                type="button"
                onClick={() => handleSelectItem(itemId)}
                aria-pressed={isActive}
                className={`flex flex-col items-start border px-3 py-2 text-left transition-colors sm:min-w-[168px] sm:px-4 ${
                  isActive
                    ? 'border-[#26211c] bg-[#26211c] text-[#f6f1e6]'
                    : 'border-[#c9beaa] bg-[#fbf8f1] text-[#26211c] hover:border-[#26211c]'
                }`}
              >
                <span className="text-xs font-semibold tracking-[0.12em] sm:text-sm">
                  {itemCfg.label}
                </span>
                <span
                  className={`mt-0.5 text-[10px] tracking-wider ${
                    isActive ? 'text-[#f6f1e6]/80' : 'text-[#6b6157]'
                  }`}
                >
                  {itemCfg.sizeSummary}
                </span>
              </button>
            );
          })}
          <span className="hidden self-center pl-2 text-[11px] text-[#6b6157] md:inline">
            ※現在の柄・配色を保ったまま切り替えられます
          </span>
        </section>

        {/* ページ見出し */}
        <section className="flex flex-col gap-3 border-b border-[#c9beaa] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] tracking-[0.18em] text-[#6b6157]">
              <span className="border border-[#8b1e2a] px-2 py-0.5 font-semibold text-[#8b1e2a]">
                {config.englishLabel}
              </span>
              <span>{config.sizeSummary}</span>
            </div>
            <h1 className="text-xl font-semibold tracking-[0.12em] sm:text-2xl">
              {config.label}の設計
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-[#6b6157] sm:text-sm">
              {config.description}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="border border-[#c9beaa] bg-[#fbf8f1] px-3 py-1.5 text-right">
              <div className="text-[9px] tracking-[0.16em] text-[#6b6157]">
                デザインID
              </div>
              <div className="font-mono text-xs font-semibold text-[#26211c]">
                {serialNumber || '採番中...'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRegenerateId}
              className="border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-2 text-[11px] tracking-wider text-[#6b6157] transition-colors hover:border-[#26211c] hover:text-[#26211c]"
              title="新しいデザインIDを採番"
            >
              ID再発行
            </button>
          </div>
        </section>

        {/* おすすめ配色プリセット */}
        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.14em] text-[#6b6157]">
            {config.label}のおすすめ配色から試す
          </div>
          <div className="flex flex-wrap gap-2">
            {config.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDesign(preset.design);
                  setSubmitResult(null);
                  setSubmitError(null);
                }}
                className="flex items-center gap-2 border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1.5 text-xs text-[#26211c] transition-colors hover:border-[#26211c] hover:bg-[#ede5d4]"
              >
                <span className="flex shrink-0 border border-black/15">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    style={{ backgroundColor: preset.design.bgColor }}
                  />
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    style={{ backgroundColor: preset.design.patternColor }}
                  />
                </span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* メイン2カラム */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start">
          {/* 左：プレビュー & 合わせ色確認 */}
          <div className="space-y-4 lg:sticky lg:top-[116px]">
            <TextilePreviewArea
              itemType={activeItem}
              design={design}
              output={output}
              title={trimmedTitle}
              serialNumber={serialNumber || undefined}
              note={config.previewNote}
            />

            {/* 簡易コーディネート確認 */}
            <section className="space-y-2.5 border border-[#c9beaa] bg-[#fbf8f1] p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
                  {config.coordLabel}
                </h2>
                <div className="flex items-center gap-1.5">
                  {COORD_SWATCHES.map((swatch) => {
                    const isSelected = swatch.hex === coordHex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setCoordHex(swatch.hex)}
                        title={swatch.name}
                        aria-label={`${swatch.name}と合わせる`}
                        aria-pressed={isSelected}
                        className={`h-5 w-5 border transition-transform hover:scale-105 ${
                          isSelected
                            ? 'border-[#26211c] ring-2 ring-[#8b1e2a] ring-offset-1 ring-offset-[#fbf8f1]'
                            : isLightColor(swatch.hex)
                              ? 'border-[#b5a892]'
                              : 'border-black/20'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                  <span className="ml-1 text-[11px] text-[#6b6157]">
                    {activeCoord?.name}
                  </span>
                </div>
              </div>

              {activeItem === 'kimono' ? (
                <div
                  className="relative flex h-28 items-center justify-center overflow-hidden border border-[#26211c]/25"
                  style={{
                    backgroundColor: output.bgColor,
                    backgroundImage: `url("${output.svgDataUrl}")`,
                    backgroundRepeat: 'repeat',
                    backgroundPosition: 'center center',
                    backgroundSize: `${Math.max(18, Math.min(88, output.tileSizeMm * 1.15))}px`,
                  }}
                >
                  <div
                    className={`${config.coordBarHeightClass} w-full border-y border-[#26211c]/35 shadow-sm`}
                    style={{ backgroundColor: coordHex }}
                  />
                  <span
                    className={`absolute bottom-1.5 right-2.5 px-1.5 py-0.5 text-[10px] tracking-wider ${
                      isLightColor(output.bgColor)
                        ? 'bg-[#fbf8f1]/80 text-[#26211c]'
                        : 'bg-[#26211c]/65 text-[#fbf8f1]'
                    }`}
                  >
                    {config.coordHint}
                  </span>
                </div>
              ) : (
                <div
                  className="relative flex h-28 items-center justify-center overflow-hidden border border-[#26211c]/25"
                  style={{ backgroundColor: coordHex }}
                >
                  <div
                    className={`${config.coordBarHeightClass} w-full border-y border-[#26211c]/35 shadow-sm`}
                    style={{
                      backgroundColor: output.bgColor,
                      backgroundImage: `url("${output.svgDataUrl}")`,
                      backgroundRepeat: 'repeat',
                      backgroundPosition: 'center center',
                      backgroundSize: `${Math.max(16, Math.min(88, output.tileSizeMm * 1.05))}px`,
                    }}
                  />
                  <span
                    className={`absolute bottom-1.5 right-2.5 text-[10px] tracking-wider ${
                      isLightColor(coordHex)
                        ? 'text-[#26211c]/75'
                        : 'text-[#fbf8f1]/85'
                    }`}
                  >
                    {config.coordHint}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[#6b6157]">
                <span>小物の配色も一緒に試す：</span>
                <div className="flex gap-3">
                  <Link
                    href="/haneri"
                    className="underline underline-offset-2 hover:text-[#8b1e2a]"
                  >
                    半襟 →
                  </Link>
                  <Link
                    href="/obiage"
                    className="underline underline-offset-2 hover:text-[#8b1e2a]"
                  >
                    帯揚げ →
                  </Link>
                  <Link
                    href="/zori"
                    className="underline underline-offset-2 hover:text-[#8b1e2a]"
                  >
                    草履 →
                  </Link>
                </div>
              </div>
            </section>
          </div>

          {/* 右：柄・寸法・配色 + 送信フォーム */}
          <div className="space-y-4">
            <GeometricDesignerPanel
              value={design}
              onChange={(next) => {
                setDesign(next);
                setSubmitResult(null);
              }}
              heading={`${config.label}の柄`}
              showRandomize
              colorPickerMaxHeightClass="max-h-56"
            />

            <section className="space-y-3 border border-[#c9beaa] bg-[#fbf8f1] p-3 sm:p-4">
              <div className="flex items-center justify-between border-b border-[#c9beaa]/60 pb-2">
                <h2 className="text-xs font-semibold tracking-[0.14em] text-[#26211c]">
                  仕様メモ・工房へデータ送信
                </h2>
                <button
                  type="button"
                  onClick={handleCopySpec}
                  className="border border-[#c9beaa] bg-[#f6f1e6] px-2 py-0.5 text-[10px] tracking-wider text-[#26211c] hover:border-[#26211c]"
                >
                  {copyFeedback === 'copied'
                    ? 'コピーしました'
                    : copyFeedback === 'error'
                      ? 'コピー失敗'
                      : '仕様をコピー'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="kimono-lab-title"
                  className="block text-[11px] text-[#6b6157]"
                >
                  作品名（任意・管理用）
                </label>
                <input
                  id="kimono-lab-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={60}
                  placeholder={config.defaultTitle}
                  className="w-full border border-[#c9beaa] bg-[#f6f1e6]/70 px-2.5 py-1.5 text-xs text-[#26211c] focus:border-[#26211c] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="kimono-lab-memo"
                  className="block text-[11px] text-[#6b6157]"
                >
                  補足メモ（寸法・仕立て希望など）
                </label>
                <textarea
                  id="kimono-lab-memo"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder={config.memoPlaceholder}
                  className="w-full resize-none border border-[#c9beaa] bg-[#f6f1e6]/70 px-2.5 py-1.5 text-xs text-[#26211c] placeholder:text-[#6b6157]/70 focus:border-[#26211c] focus:outline-none"
                />
              </div>

              <pre className="whitespace-pre-wrap border border-[#c9beaa]/70 bg-[#f6f1e6] p-2.5 font-sans text-[11px] leading-relaxed text-[#26211c]">
                {`ID: ${serialNumber || '採番中...'}\n${fullSpecSummary}`}
              </pre>

              <button
                type="button"
                onClick={handleSubmitOrder}
                disabled={isSubmitting}
                className="w-full border border-[#8b1e2a] bg-[#8b1e2a] px-4 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#fbf8f1] transition-colors hover:bg-[#6f1620] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? 'データ保存・送信中...'
                  : `${config.label}のデザインデータを送信する`}
              </button>

              {submitError && (
                <div
                  role="alert"
                  className="border border-[#a22041] bg-[#fdeff2] p-2.5 text-[11px] leading-relaxed text-[#773c30]"
                >
                  {submitError}
                </div>
              )}

              {submitResult && (
                <div
                  aria-live="polite"
                  className="space-y-2 border border-[#316745] bg-[#d6e9ca]/40 p-3 text-[11px] leading-relaxed text-[#26211c]"
                >
                  <p className="whitespace-pre-wrap font-medium">
                    {submitResult.message}
                  </p>
                  {submitResult.redirectUrl && (
                    <a
                      href={submitResult.redirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex border border-[#26211c] bg-[#26211c] px-3 py-1.5 text-[11px] tracking-wider text-[#f6f1e6] hover:border-[#8b1e2a] hover:bg-[#8b1e2a]"
                    >
                      オンラインストアの注文画面へ進む ↗
                    </a>
                  )}
                </div>
              )}

              <p className="text-[10px] leading-relaxed text-[#6b6157]">
                {config.careNote}
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function KimonoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f6f1e6] text-[#26211c]">
          <LabHeader subtitle="着物・半幅帯・京袋帯 カスタムシミュレーター" />
          <div className="mx-auto max-w-7xl px-4 py-16 text-center text-xs tracking-wider text-[#6b6157]">
            シミュレーターを読み込み中です...
          </div>
        </div>
      }
    >
      <KimonoLabContent />
    </Suspense>
  );
}

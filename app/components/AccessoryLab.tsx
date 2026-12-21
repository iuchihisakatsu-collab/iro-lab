'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import LabHeader from './LabHeader';
import GeometricDesignerPanel, {
  GeometricDesignState,
  buildGeometricPatternOutput,
} from './GeometricDesignerPanel';
import TextilePreviewArea, {
  renderGeometricTilePngDataUrl,
} from './TextilePreviewArea';
import { processMakeshopOrder } from '../lib/orders/makeshop';
import { isLightColor } from '../lib/colors';
import {
  isPatternSyncEnabled,
  loadSharedPattern,
  saveSharedPattern,
  subscribeSharedPattern,
  type SharedPatternState,
} from '../lib/sharedPattern';

export type AccessoryItemType = 'haneri' | 'obiage';

interface AccessoryPreset {
  id: string;
  label: string;
  design: GeometricDesignState;
}

interface AccessoryConfig {
  label: string;
  englishLabel: string;
  idPrefix: string;
  headerSubtitle: string;
  defaultTitle: string;
  sizeSummary: string;
  renderWidthMm: number;
  previewNote: string;
  description: string;
  careNote: string;
  coordLabel: string;
  otherHref: string;
  otherLabel: string;
  defaultDesign: GeometricDesignState;
  presets: AccessoryPreset[];
}

interface PersistedAccessoryState {
  design: GeometricDesignState;
  title: string;
  memo: string;
  coordHex: string;
  updatedAt: number;
}

const ACCESSORY_CONFIGS: Record<AccessoryItemType, AccessoryConfig> = {
  haneri: {
    label: '半襟',
    englishLabel: 'HANERI',
    idPrefix: 'HNR',
    headerSubtitle: '半襟カスタムシミュレーター',
    defaultTitle: 'カスタム半襟',
    sizeSummary: '幅 約16cm × 長さ 約110cm',
    renderWidthMm: 160,
    previewNote:
      '顔まわりに一番近いパーツです。1リピートの寸法を小さめにすると繊細に、大きめにすると個性的に映ります。',
    description:
      '日本の伝統色114色と7種の幾何学パターンをミリ単位で調整し、自分だけの半襟を設計できます。',
    careNote:
      '実際の仕上がり寸法・縫い代位置は裁断・縫製仕様により前後する場合があります。',
    coordLabel: '合わせ着物（衿元の配色参考）',
    otherHref: '/obiage',
    otherLabel: '帯揚げを試す →',
    defaultDesign: {
      patternId: 'shippo',
      bgColor: '#f2eada', // 生成り
      patternColor: '#b94047', // 臙脂色
      primaryMm: 28,
      secondaryMm: 2,
    },
    presets: [
      {
        id: 'hnr-shippo',
        label: '生成り × 臙脂（七宝）',
        design: {
          patternId: 'shippo',
          bgColor: '#f2eada',
          patternColor: '#b94047',
          primaryMm: 28,
          secondaryMm: 2,
        },
      },
      {
        id: 'hnr-ichimatsu',
        label: '白練 × 紺（小市松）',
        design: {
          patternId: 'ichimatsu',
          bgColor: '#f3f3f2',
          patternColor: '#223a70',
          primaryMm: 10,
          secondaryMm: 10,
        },
      },
      {
        id: 'hnr-dot',
        label: '鴇色 × 白練（水玉）',
        design: {
          patternId: 'polkadot',
          bgColor: '#f4b3c2',
          patternColor: '#f3f3f2',
          primaryMm: 6,
          secondaryMm: 10,
        },
      },
      {
        id: 'hnr-stripe',
        label: '漆黒 × 芥子（細縞）',
        design: {
          patternId: 'stripe_v',
          bgColor: '#17161a',
          patternColor: '#d0af4c',
          primaryMm: 4,
          secondaryMm: 12,
        },
      },
    ],
  },
  obiage: {
    label: '帯揚げ',
    englishLabel: 'OBIAGE',
    idPrefix: 'OBG',
    headerSubtitle: '帯揚げカスタムシミュレーター',
    defaultTitle: 'カスタム帯揚げ',
    sizeSummary: '幅 約30cm × 長さ 約170cm',
    renderWidthMm: 300,
    previewNote:
      '帯の上からのぞくのは中央の約7cm幅が目安です。平面スワッチや拡大率で、折り畳んだときの柄の見え方をご確認ください。',
    description:
      '日本の伝統色114色と7種の幾何学パターンをミリ単位で調整し、コーディネートに合わせた帯揚げを設計できます。',
    careNote:
      '実際の仕上がり寸法・端始末仕様は生産ロットや生地種により前後する場合があります。',
    coordLabel: '合わせ帯（帯上の差し色参考）',
    otherHref: '/haneri',
    otherLabel: '半襟を試す →',
    defaultDesign: {
      patternId: 'polkadot',
      bgColor: '#7ebea5', // 青磁色
      patternColor: '#f3f3f2', // 白練
      primaryMm: 10,
      secondaryMm: 14,
    },
    presets: [
      {
        id: 'obg-dot',
        label: '青磁 × 白練（水玉）',
        design: {
          patternId: 'polkadot',
          bgColor: '#7ebea5',
          patternColor: '#f3f3f2',
          primaryMm: 10,
          secondaryMm: 14,
        },
      },
      {
        id: 'obg-grid',
        label: '生成り × 浅葱（格子）',
        design: {
          patternId: 'grid',
          bgColor: '#f2eada',
          patternColor: '#00a3af',
          primaryMm: 4,
          secondaryMm: 22,
        },
      },
      {
        id: 'obg-ichimatsu',
        label: '江戸紫 × 灰白（市松）',
        design: {
          patternId: 'ichimatsu',
          bgColor: '#745399',
          patternColor: '#e9e4d4',
          primaryMm: 16,
          secondaryMm: 16,
        },
      },
      {
        id: 'obg-shippo',
        label: '真紅 × 鳥の子（七宝）',
        design: {
          patternId: 'shippo',
          bgColor: '#a22041',
          patternColor: '#fff1cf',
          primaryMm: 34,
          secondaryMm: 2,
        },
      },
    ],
  },
};

const COORD_SWATCHES = [
  { name: '漆黒', hex: '#17161a' },
  { name: '紺色', hex: '#223a70' },
  { name: '生成り', hex: '#f2eada' },
  { name: '小豆色', hex: '#96514d' },
  { name: '錆浅葱', hex: '#5c9291' },
];

function createSerialId(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `IRO-${prefix}-${num}`;
}

function saveAccessoryStateToLocal(
  key: string,
  state: PersistedAccessoryState
): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ストレージ制限時も本体動作は継続
  }
}

function loadAccessoryStateFromLocal(
  key: string
): Partial<PersistedAccessoryState> | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedAccessoryState>;
  } catch {
    return null;
  }
}

function sharedToGeometricDesign(
  shared: SharedPatternState,
  fallback: GeometricDesignState
): GeometricDesignState {
  let patternId: GeometricDesignState['patternId'] = fallback.patternId;
  if (shared.patternType === 'checker') patternId = 'ichimatsu';
  else if (shared.patternType === 'stripe') {
    patternId = shared.stripeDir === 'horizontal' ? 'stripe_h' : 'stripe_v';
  } else if (
    shared.patternType === 'grid' ||
    shared.patternType === 'gingham'
  ) {
    patternId = 'grid';
  } else if (shared.patternType === 'dot') patternId = 'polkadot';
  else if (shared.patternType === 'houndstooth') patternId = 'chidori';

  return {
    patternId,
    bgColor: shared.bgColor,
    patternColor: shared.patternColor,
    primaryMm: Math.max(2, Math.round(shared.primaryMm)),
    secondaryMm: Math.max(1, Math.round(shared.secondaryMm)),
  };
}

function geometricDesignToShared(
  design: GeometricDesignState
): SharedPatternState {
  if (design.patternId === 'ichimatsu') {
    return {
      patternType: 'checker',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: design.bgColor,
      patternColor: design.patternColor,
      primaryMm: design.primaryMm,
      secondaryMm: design.primaryMm,
    };
  }
  if (design.patternId === 'stripe_v' || design.patternId === 'stripe_h') {
    return {
      patternType: 'stripe',
      stripeDir: design.patternId === 'stripe_h' ? 'horizontal' : 'vertical',
      dotLayout: 'staggered',
      bgColor: design.bgColor,
      patternColor: design.patternColor,
      primaryMm: design.primaryMm,
      secondaryMm: design.secondaryMm,
    };
  }
  if (design.patternId === 'grid') {
    return {
      patternType: 'grid',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: design.bgColor,
      patternColor: design.patternColor,
      primaryMm: design.primaryMm,
      secondaryMm: design.secondaryMm,
    };
  }
  if (design.patternId === 'chidori') {
    return {
      patternType: 'houndstooth',
      stripeDir: 'vertical',
      dotLayout: 'staggered',
      bgColor: design.bgColor,
      patternColor: design.patternColor,
      primaryMm: design.primaryMm,
      secondaryMm: design.primaryMm,
    };
  }
  return {
    patternType: 'dot',
    stripeDir: 'vertical',
    dotLayout: 'staggered',
    bgColor: design.bgColor,
    patternColor: design.patternColor,
    primaryMm: design.primaryMm,
    secondaryMm: design.secondaryMm,
  };
}

export interface AccessoryLabProps {
  itemType: AccessoryItemType;
  pageTitle?: string;
  description?: string;
  note?: string;
  initialDesign?: GeometricDesignState;
  showHeader?: boolean;
}

export default function AccessoryLab({
  itemType,
  pageTitle,
  description,
  note,
  initialDesign,
  showHeader = true,
}: AccessoryLabProps) {
  const config = ACCESSORY_CONFIGS[itemType];
  const stateStorageKey = `iro-lab:accessory-state:v1:${itemType}`;

  const [isStateRestored, setIsStateRestored] = useState(false);
  const [design, setDesign] = useState<GeometricDesignState>(
    initialDesign ?? config.defaultDesign
  );
  const [title, setTitle] = useState(config.defaultTitle);
  const [memo, setMemo] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [coordHex, setCoordHex] = useState(COORD_SWATCHES[1].hex);
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    message: string;
    redirectUrl?: string;
  } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const skipNextPersistRef = useRef<boolean>(true);
  const lastAppliedSharedTsRef = useRef<number>(0);

  const applyShared = useCallback(
    (shared: SharedPatternState) => {
      setDesign((prev) => sharedToGeometricDesign(shared, prev));
      if (shared.updatedAt) {
        lastAppliedSharedTsRef.current = shared.updatedAt;
      }
    },
    []
  );

  // 初回マウント時：ページ専用保存と共通柄(sharedPattern)を比較して復元
  useEffect(() => {
    skipNextPersistRef.current = true;
    const saved = loadAccessoryStateFromLocal(stateStorageKey);
    const syncOn = isPatternSyncEnabled();
    const shared = syncOn ? loadSharedPattern() : null;

    if (saved) {
      if (saved.design) setDesign(saved.design);
      if (typeof saved.title === 'string') setTitle(saved.title);
      if (typeof saved.memo === 'string') setMemo(saved.memo);
      if (typeof saved.coordHex === 'string') setCoordHex(saved.coordHex);
    }

    const localUpdatedAt =
      typeof saved?.updatedAt === 'number' ? saved.updatedAt : 0;
    const sharedUpdatedAt =
      typeof shared?.updatedAt === 'number' ? shared.updatedAt : 0;

    if (
      shared &&
      (!saved ||
        (shared.sourceItem !== itemType && sharedUpdatedAt > localUpdatedAt))
    ) {
      applyShared(shared);
    }

    setIsStateRestored(true);
  }, [stateStorageKey, itemType, applyShared]);

  // 共通柄の変更を購読
  useEffect(() => {
    if (!isStateRestored) return;
    return subscribeSharedPattern(() => {
      if (!isPatternSyncEnabled()) return;
      const shared = loadSharedPattern();
      if (!shared) return;
      if (shared.sourceItem === itemType) return;
      if (
        shared.updatedAt &&
        shared.updatedAt <= lastAppliedSharedTsRef.current
      ) {
        return;
      }
      skipNextPersistRef.current = true;
      applyShared(shared);
    });
  }, [isStateRestored, itemType, applyShared]);

  // 状態変更のたびに localStorage ＆ sharedPattern へ自動保存（初期復元直後はスキップ）
  useEffect(() => {
    if (!isStateRestored) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }

    const now = Date.now();
    saveAccessoryStateToLocal(stateStorageKey, {
      design,
      title,
      memo,
      coordHex,
      updatedAt: now,
    });

    if (isPatternSyncEnabled()) {
      lastAppliedSharedTsRef.current = now;
      saveSharedPattern(geometricDesignToShared(design), itemType);
    }
  }, [isStateRestored, stateStorageKey, itemType, design, title, memo, coordHex]);

  useEffect(() => {
    setSerialNumber(createSerialId(config.idPrefix));
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [config.idPrefix]);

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
        itemType,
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
      {showHeader && (
        <LabHeader
          subtitle={config.headerSubtitle}
          rightSlot={
            <Link
              href={config.otherHref}
              className="border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1 text-[11px] tracking-wider text-[#26211c] transition-colors hover:border-[#8b1e2a] hover:text-[#8b1e2a]"
            >
              {config.otherLabel}
            </Link>
          }
        />
      )}

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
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
              {pageTitle ?? `${config.label}の設計`}
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-[#6b6157] sm:text-sm">
              {description ?? config.description}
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
            おすすめ配色から試す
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
          {/* 左：プレビュー & 合わせ色チェック */}
          <div className="space-y-4 lg:sticky lg:top-[116px]">
            <TextilePreviewArea
              itemType={itemType}
              design={design}
              output={output}
              title={trimmedTitle}
              serialNumber={serialNumber || undefined}
              note={note ?? config.previewNote}
            />

            {/* 合わせ地色（簡易コーデ帯） */}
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

              <div
                className="relative flex h-24 items-center justify-center overflow-hidden border border-[#26211c]/25 p-4"
                style={{ backgroundColor: coordHex }}
              >
                <div
                  className="h-10 w-full max-w-md border border-[#26211c]/30 shadow-sm"
                  style={{
                    backgroundColor: output.bgColor,
                    backgroundImage: `url("${output.svgDataUrl}")`,
                    backgroundRepeat: 'repeat',
                    backgroundPosition: 'center center',
                    backgroundSize: `${Math.max(14, Math.min(84, output.tileSizeMm * 1.1))}px`,
                  }}
                />
                <span
                  className={`absolute bottom-1.5 right-2.5 text-[10px] tracking-wider ${
                    isLightColor(coordHex)
                      ? 'text-[#26211c]/70'
                      : 'text-[#fbf8f1]/80'
                  }`}
                >
                  {itemType === 'haneri'
                    ? '着物地に重ねた時の見え方（イメージ）'
                    : '帯の上にのぞく時の見え方（イメージ）'}
                </span>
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

            {/* 仕様まとめ・工房送信 */}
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
                  htmlFor={`${itemType}-title`}
                  className="block text-[11px] text-[#6b6157]"
                >
                  作品名（任意・管理用）
                </label>
                <input
                  id={`${itemType}-title`}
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
                  htmlFor={`${itemType}-memo`}
                  className="block text-[11px] text-[#6b6157]"
                >
                  補足メモ（生地希望・用途など）
                </label>
                <textarea
                  id={`${itemType}-memo`}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="例：夏物用／濃い目の紺色の着物に合わせたい など"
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
                      className="inline-flex border border-[#26211c] bg-[#26211c] px-3 py-1.5 text-[11px] tracking-wider text-[#f6f1e6] hover:bg-[#8b1e2a] hover:border-[#8b1e2a]"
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

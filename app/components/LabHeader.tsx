'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  isPatternSyncEnabled,
  loadSharedPattern,
  setPatternSyncEnabled,
  subscribeSharedPattern,
} from '../lib/sharedPattern';
import type { SharedPatternState } from '../lib/sharedPattern';

interface NavItem {
  href: string;
  label: string;
  code: string;
  isActive: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/zori',
    label: '草履',
    code: '01',
    isActive: (pathname) =>
      pathname === '/' || pathname === '/zori' || pathname.startsWith('/zori/'),
  },
  {
    href: '/obiage',
    label: '帯揚げ',
    code: '02',
    isActive: (pathname) =>
      pathname === '/obiage' || pathname.startsWith('/obiage/'),
  },
  {
    href: '/haneri',
    label: '半襟',
    code: '03',
    isActive: (pathname) =>
      pathname === '/haneri' || pathname.startsWith('/haneri/'),
  },
  {
    href: '/obi',
    label: '帯',
    code: '04',
    isActive: (pathname) =>
      pathname === '/obi' || pathname.startsWith('/obi/'),
  },
  {
    href: '/kimono',
    label: '着物',
    code: '05',
    isActive: (pathname) =>
      pathname === '/kimono' || pathname.startsWith('/kimono/'),
  },
];

export interface LabHeaderProps {
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export default function LabHeader({ subtitle, rightSlot }: LabHeaderProps) {
  const pathname = usePathname() || '/';
  const [hydrated, setHydrated] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [sharedPattern, setSharedPattern] = useState<SharedPatternState | null>(
    null
  );

  useEffect(() => {
    const refresh = () => {
      setSyncEnabled(isPatternSyncEnabled());
      setSharedPattern(loadSharedPattern());
    };
    refresh();
    setHydrated(true);
    return subscribeSharedPattern(refresh);
  }, []);

  const handleToggleSync = () => {
    const next = !syncEnabled;
    setSyncEnabled(next);
    setPatternSyncEnabled(next);
  };

  const swatchBackground =
    sharedPattern && sharedPattern.patternType !== 'plain'
      ? 'linear-gradient(135deg, ' +
        sharedPattern.bgColor +
        ' 50%, ' +
        sharedPattern.patternColor +
        ' 50%)'
      : sharedPattern?.bgColor;

  return (
    <header className="sticky top-0 z-50 w-full h-12 sm:h-14 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
      <div className="mx-auto flex h-full w-full max-w-[1480px] items-center justify-between gap-2 sm:gap-4 px-2.5 sm:px-6 lg:px-10">
        {/* 左：ブランド・ラボ識別（カタカナ「イロラボ」常時表示） */}
        <div className="flex min-w-0 items-center gap-3 shrink-0">
          <Link
            href="/zori"
            className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap group"
          >
            <span
              aria-hidden="true"
              className="grid grid-cols-2 gap-[2px] shrink-0"
            >
              <span className="h-[4px] w-[4px] sm:h-[5px] sm:w-[5px] bg-neutral-950" />
              <span className="h-[4px] w-[4px] sm:h-[5px] sm:w-[5px] bg-neutral-400" />
              <span className="h-[4px] w-[4px] sm:h-[5px] sm:w-[5px] bg-neutral-200" />
              <span className="h-[4px] w-[4px] sm:h-[5px] sm:w-[5px] bg-neutral-700" />
            </span>
            <span className="text-[11px] sm:text-[13px] font-semibold tracking-[0.06em] sm:tracking-[0.14em] text-neutral-950">
              イロラボ
            </span>
            <span className="hidden sm:inline text-[11px] tracking-[0.1em] text-neutral-600 border-l border-neutral-200 pl-2.5">
              色の実験室
            </span>
            <span className="hidden lg:inline font-mono text-[9.5px] tracking-[0.2em] text-neutral-400 border-l border-neutral-200 pl-2.5">
              IRO-LAB
            </span>
          </Link>

          {subtitle && (
            <span className="hidden xl:inline truncate text-[10.5px] tracking-[0.04em] text-neutral-400 pl-1">
              {subtitle}
            </span>
          )}
        </div>

        {/* 中央：フラット下線タブ（草履 → 帯揚げ → 半襟 → 帯 → 着物） */}
        <nav
          aria-label="シミュレーター切替"
          className="flex h-full min-w-0 items-stretch gap-0.5 sm:gap-5 overflow-x-auto scrollbar-thin"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname);
            const linkClass =
              'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-1.5 sm:px-0.5 text-[11px] sm:text-[12px] tracking-[0.04em] sm:tracking-[0.08em] transition-colors ' +
              (active
                ? 'font-semibold text-neutral-950'
                : 'font-normal text-neutral-500 hover:text-neutral-950');
            return (
              <Link key={item.href} href={item.href} className={linkClass}>
                <span className="hidden md:inline font-mono text-[9px] text-neutral-400 tabular-nums">
                  {item.code}
                </span>
                <span>{item.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* 右：柄連動スイッチ・外部リンク */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleToggleSync}
            aria-pressed={syncEnabled}
            title={
              syncEnabled
                ? 'ON：別のアイテムへ移動しても今の柄・色を引き継ぎます（クリックでOFF）'
                : 'OFF：アイテムごとに別々の柄を保持します（クリックでON）'
            }
            className={
              'flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-1.5 sm:px-2.5 py-1 text-[10px] tracking-[0.04em] transition-colors ' +
              (syncEnabled
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-500 border-neutral-300 hover:border-neutral-950 hover:text-neutral-950')
            }
          >
            {hydrated && syncEnabled && sharedPattern ? (
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 border border-white/60"
                style={{ background: swatchBackground }}
              />
            ) : (
              <span
                aria-hidden="true"
                className={
                  'h-1.5 w-1.5 shrink-0 rounded-full ' +
                  (syncEnabled ? 'bg-white' : 'bg-neutral-300')
                }
              />
            )}
            <span className="sm:hidden">連動</span>
            <span className="hidden sm:inline">
              {syncEnabled ? '柄を連動 ON' : '柄を連動 OFF'}
            </span>
          </button>

          <div className="hidden md:flex shrink-0 items-center gap-3">
            {rightSlot}
            <a
              href="https://store.gofukuyasan.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap font-mono text-[10px] tracking-[0.16em] text-neutral-500 transition-colors hover:text-neutral-950 flex items-center gap-1"
            >
              <span>STORE</span>
              <svg
                viewBox="0 0 12 12"
                width="10"
                height="10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                aria-hidden="true"
              >
                <path d="M3.5 2.5h6v6" />
                <path d="M9.5 2.5L2.5 9.5" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

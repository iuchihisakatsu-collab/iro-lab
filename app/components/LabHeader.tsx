'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface NavItem {
  href: string;
  label: string;
  code: string;
  isActive: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: '帯',
    code: '01',
    isActive: (pathname) =>
      pathname === '/' || pathname === '/obi' || pathname.startsWith('/obi/'),
  },
  {
    href: '/kimono',
    label: '着物',
    code: '02',
    isActive: (pathname) =>
      pathname === '/kimono' || pathname.startsWith('/kimono/'),
  },
  {
    href: '/zori',
    label: '草履',
    code: '03',
    isActive: (pathname) =>
      pathname === '/zori' || pathname.startsWith('/zori/'),
  },
  {
    href: '/haneri',
    label: '半襟',
    code: '04',
    isActive: (pathname) =>
      pathname === '/haneri' || pathname.startsWith('/haneri/'),
  },
  {
    href: '/obiage',
    label: '帯揚げ',
    code: '05',
    isActive: (pathname) =>
      pathname === '/obiage' || pathname.startsWith('/obiage/'),
  },
];

export interface LabHeaderProps {
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export default function LabHeader({ subtitle, rightSlot }: LabHeaderProps) {
  const pathname = usePathname() || '/';

  return (
    <header className="sticky top-0 z-50 w-full h-14 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
      <div className="mx-auto flex h-full w-full max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* 左：ブランド・ラボ識別 */}
        <div className="flex min-w-0 items-center gap-3 shrink-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 whitespace-nowrap group"
          >
            <span
              aria-hidden="true"
              className="grid grid-cols-2 gap-[2px] shrink-0"
            >
              <span className="h-[5px] w-[5px] bg-neutral-950" />
              <span className="h-[5px] w-[5px] bg-neutral-400" />
              <span className="h-[5px] w-[5px] bg-neutral-200" />
              <span className="h-[5px] w-[5px] bg-neutral-700" />
            </span>
            <span className="text-[13px] font-semibold tracking-[0.14em] text-neutral-950">
              色の実験室
            </span>
            <span className="hidden sm:inline font-mono text-[9.5px] tracking-[0.2em] text-neutral-400 border-l border-neutral-200 pl-2.5">
              IRO-LAB
            </span>
          </Link>

          {subtitle && (
            <span className="hidden xl:inline truncate text-[10.5px] tracking-[0.04em] text-neutral-400 pl-1">
              {subtitle}
            </span>
          )}
        </div>

        {/* 中央：フラット下線タブ */}
        <nav
          aria-label="シミュレーター切替"
          className="flex h-full items-stretch gap-1 sm:gap-5 overflow-x-auto scrollbar-thin"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname);
            const linkClass =
              'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2 sm:px-0.5 text-[11px] sm:text-[12px] tracking-[0.08em] transition-colors ' +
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

        {/* 右：外部リンク */}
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
    </header>
  );
}

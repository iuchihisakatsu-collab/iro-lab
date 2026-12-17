'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface NavItem {
  href: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'トップ' },
  { href: '/kimono', label: '着物・帯' },
  { href: '/zori', label: '草履' },
  { href: '/haneri', label: '半襟' },
  { href: '/obiage', label: '帯揚げ' },
];

export interface LabHeaderProps {
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export default function LabHeader({ subtitle, rightSlot }: LabHeaderProps) {
  const pathname = usePathname() || '/';

  return (
    <header className="sticky top-0 z-40 border-b border-[#c9beaa] bg-[#f6f1e6]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2.5 text-[#26211c]"
          >
            <span
              aria-hidden="true"
              className="grid h-7 w-7 grid-cols-2 grid-rows-2 border border-[#26211c]/30"
            >
              <span className="bg-[#8b1e2a]" />
              <span className="bg-[#223a70]" />
              <span className="bg-[#d0af4c]" />
              <span className="bg-[#7ebea5]" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-[0.2em] transition-colors group-hover:text-[#8b1e2a] sm:text-base">
                色の実験室
              </span>
              <span className="mt-1 text-[10px] tracking-[0.18em] text-[#6b6157]">
                IRO-LAB / ゴフクヤサン
              </span>
            </span>
          </Link>

          {subtitle && (
            <span className="hidden truncate border-l border-[#c9beaa] pl-3 text-xs tracking-wider text-[#6b6157] md:inline">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {rightSlot}
          <a
            href="https://store.gofukuyasan.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden border border-[#c9beaa] bg-[#fbf8f1] px-2.5 py-1 text-[11px] tracking-wider text-[#6b6157] transition-colors hover:border-[#26211c] hover:text-[#26211c] sm:inline-flex"
          >
            オンラインストア ↗
          </a>
        </div>
      </div>

      <nav
        aria-label="実験室ナビゲーション"
        className="border-t border-[#c9beaa]/60 bg-[#fbf8f1]/80"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:gap-2 sm:px-6">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs tracking-[0.12em] transition-colors sm:px-4 ${
                  isActive
                    ? 'border-[#8b1e2a] font-semibold text-[#26211c]'
                    : 'border-transparent text-[#6b6157] hover:border-[#c9beaa] hover:text-[#26211c]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}

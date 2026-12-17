'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface NavItem {
  href: string;
  label: string;
  isActive: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: '着物・帯',
    isActive: (pathname) =>
      pathname === '/' || pathname === '/kimono' || pathname.startsWith('/kimono/'),
  },
  {
    href: '/zori',
    label: '草履',
    isActive: (pathname) => pathname === '/zori' || pathname.startsWith('/zori/'),
  },
  {
    href: '/haneri',
    label: '半襟',
    isActive: (pathname) => pathname === '/haneri' || pathname.startsWith('/haneri/'),
  },
  {
    href: '/obiage',
    label: '帯揚げ',
    isActive: (pathname) => pathname === '/obiage' || pathname.startsWith('/obiage/'),
  },
];

export interface LabHeaderProps {
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export default function LabHeader({ subtitle, rightSlot }: LabHeaderProps) {
  const pathname = usePathname() || '/';

  return (
    <header className="sticky top-0 z-50 w-full h-14 bg-zinc-900 text-white shadow-md border-b border-zinc-800">
      <div className="mx-auto flex h-full w-full max-w-[1536px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3 shrink-0">
          <Link
            href="/"
            className="flex items-baseline gap-2 whitespace-nowrap group"
          >
            <span className="text-xs sm:text-sm font-black tracking-widest text-white group-hover:text-zinc-200 transition-colors">
              色の実験室
            </span>
            <span className="hidden sm:inline text-[9px] font-bold tracking-[0.2em] text-zinc-400">
              IRO-LAB
            </span>
          </Link>

          {subtitle && (
            <span className="hidden xl:inline truncate border-l border-zinc-700 pl-3 text-[11px] font-medium tracking-wider text-zinc-400">
              {subtitle}
            </span>
          )}
        </div>

        <nav
          aria-label="シミュレーター切替"
          className="flex items-center gap-1 overflow-x-auto scrollbar-thin"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 whitespace-nowrap rounded-full px-2.5 sm:px-3.5 py-1 text-[10px] sm:text-xs font-bold tracking-wider transition-all ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex shrink-0 items-center gap-2">
          {rightSlot}
          <a
            href="https://store.gofukuyasan.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[10px] font-bold tracking-wider text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-700 hover:text-white"
          >
            STORE
          </a>
        </div>
      </div>
    </header>
  );
}

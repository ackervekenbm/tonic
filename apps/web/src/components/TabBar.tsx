// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { AudioWaveform, BookOpen, Sun, type LucideIcon } from 'lucide-react';

/** Primary navigation: a bottom bar on phones, a sidebar from 1024 px. */
export function TabBar() {
  const { t } = useLingui();
  const tabs: { to: '/' | '/learn' | '/song-lab'; label: string; icon: LucideIcon }[] = [
    { to: '/', label: t`Today`, icon: Sun },
    { to: '/learn', label: t`Learn`, icon: BookOpen },
    { to: '/song-lab', label: t`Song lab`, icon: AudioWaveform },
  ];
  return (
    <nav
      aria-label={t`Main`}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/85 pb-[var(--safe-bottom)] backdrop-blur-xl lg:static lg:w-60 lg:border-t-0 lg:border-r lg:bg-transparent lg:p-4 lg:backdrop-blur-none"
    >
      <ul className="mx-auto flex h-[var(--tabbar-h)] max-w-md items-stretch lg:h-auto lg:max-w-none lg:flex-col lg:gap-1">
        {tabs.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1 lg:flex-none">
            <Link
              to={to}
              activeOptions={{ exact: to === '/' }}
              className="group flex h-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted transition-colors duration-[var(--dur-fast)] hover:text-fg data-[status=active]:text-fg lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-sm lg:data-[status=active]:bg-raised"
            >
              <span className="relative grid place-items-center">
                <span
                  aria-hidden
                  className="absolute -inset-x-3 -inset-y-1 scale-75 rounded-full bg-accent opacity-0 transition-[opacity,transform] duration-[var(--dur-base)] ease-[var(--ease-out)] group-data-[status=active]:scale-100 group-data-[status=active]:opacity-100 lg:hidden"
                />
                <Icon aria-hidden className="relative size-5 group-data-[status=active]:text-on-accent" strokeWidth={2} />
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

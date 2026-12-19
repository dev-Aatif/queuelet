'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';

export function ThemeToggle({ showLabels = false }: { showLabels?: boolean }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex items-center gap-0.5 rounded-[9px] bg-[var(--bg-inset)] border border-[var(--border-hairline)] p-[3px]"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        title="Studio Paper (Light)"
        aria-pressed={theme === 'light'}
        className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[11px] font-mono font-medium transition cursor-pointer ${
          theme === 'light'
            ? 'bg-[var(--bg-card)] text-[var(--text-ink)] shadow-xs border border-[var(--border-hairline)]'
            : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
        }`}
      >
        <Sun className="h-3.5 w-3.5" />
        {showLabels && <span>Light</span>}
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        title="Midnight Ink (Dark)"
        aria-pressed={theme === 'dark'}
        className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[11px] font-mono font-medium transition cursor-pointer ${
          theme === 'dark'
            ? 'bg-[var(--bg-card)] text-[var(--text-ink)] shadow-xs border border-[var(--border-tactile)]'
            : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
        }`}
      >
        <Moon className="h-3.5 w-3.5" />
        {showLabels && <span>Dark</span>}
      </button>
    </div>
  );
}

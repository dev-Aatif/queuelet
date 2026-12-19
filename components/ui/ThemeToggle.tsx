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
      className="inline-flex items-center gap-0.5 rounded-[4px] bg-[var(--bg-inset)] border border-[var(--border-hairline)] p-[2px]"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        title="Braun Light"
        aria-pressed={theme === 'light'}
        className={`inline-flex items-center gap-1.5 rounded-[3px] px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider transition cursor-pointer ${
          theme === 'light'
            ? 'bg-[var(--bg-card)] text-[var(--text-ink)] border border-[var(--border-hairline)]'
            : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
        }`}
      >
        <Sun className="h-3 w-3" />
        {showLabels && <span>Light</span>}
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        title="Atelier Dark"
        aria-pressed={theme === 'dark'}
        className={`inline-flex items-center gap-1.5 rounded-[3px] px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider transition cursor-pointer ${
          theme === 'dark'
            ? 'bg-[var(--bg-card)] text-[var(--text-ink)] border border-[var(--border-tactile)]'
            : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
        }`}
      >
        <Moon className="h-3 w-3" />
        {showLabels && <span>Dark</span>}
      </button>
    </div>
  );
}

import React from 'react';

export function MadeInPakistanFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer
      className={`no-print w-full text-center ${
        compact ? 'pt-6 pb-2' : 'border-t border-[var(--border-hairline)] bg-[var(--bg-card)] py-3.5'
      }`}
    >
      <p className="inline-flex items-center justify-center gap-1.5 font-mono text-[11px] font-medium tracking-wide text-[var(--text-stone)]">
        <span>Made in Pakistan with</span>
        <span aria-label="love" role="img">
          ❤️
        </span>
      </p>
    </footer>
  );
}

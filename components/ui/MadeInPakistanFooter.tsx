import React from 'react';

export function MadeInPakistanFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer
      className={`no-print w-full text-center ${
        compact ? 'pt-6 pb-2' : 'border-t border-[var(--border-hairline)] py-4'
      }`}
    >
      <p className="inline-flex items-center justify-center gap-1.5 text-[12px] font-medium text-[var(--text-stone)]">
        <span>Made in Pakistan with</span>
        <span aria-label="love" role="img">
          ❤️
        </span>
      </p>
    </footer>
  );
}

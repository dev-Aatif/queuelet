import React from 'react';

export function Keycap({
  children,
  variant = 'light',
}: {
  children: React.ReactNode;
  variant?: 'light' | 'dark' | 'accent';
}) {
  const variantStyles =
    variant === 'accent'
      ? 'bg-black/20 text-white border-transparent'
      : variant === 'dark'
      ? 'bg-white/15 text-[var(--text-inverse)] border-transparent'
      : 'bg-[var(--bg-paper)] text-[var(--text-stone)] border-[var(--border-tactile)] shadow-[0_1.5px_0_0_var(--border-tactile)]';

  return (
    <kbd
      className={`inline-flex items-center justify-center rounded-[5px] border px-1.5 py-[1px] font-mono text-[10px] font-medium leading-tight ${variantStyles}`}
    >
      {children}
    </kbd>
  );
}

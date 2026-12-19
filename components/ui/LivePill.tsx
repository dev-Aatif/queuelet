import React from 'react';

export function LivePill({
  label,
  tone = 'mint',
}: {
  label: string;
  tone?: 'mint' | 'amber' | 'accent';
}) {
  const styles =
    tone === 'amber'
      ? 'bg-[var(--bg-amber-soft)] border-[var(--border-amber)] text-[var(--text-amber)]'
      : tone === 'accent'
      ? 'bg-[var(--bg-accent-soft)] border-[var(--border-accent)] text-[var(--text-accent)]'
      : 'bg-[var(--bg-mint-soft)] border-[var(--border-mint)] text-[var(--text-mint)]';

  const dotColor =
    tone === 'amber'
      ? 'bg-[var(--border-amber)]'
      : tone === 'accent'
      ? 'bg-[var(--bg-accent)]'
      : 'bg-[var(--bg-mint)]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium tracking-wide ${styles}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor} animate-pulse`} />
      <span>{label}</span>
    </span>
  );
}

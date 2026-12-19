import React from 'react';

export function TicketTearLine({
  darkCard = false,
  mintBorder = false,
}: {
  darkCard?: boolean;
  mintBorder?: boolean;
}) {
  const strokeColor = mintBorder
    ? 'var(--border-mint)'
    : darkCard
    ? 'var(--border-hairline)'
    : 'var(--border-hairline)';

  return (
    <div className="relative flex w-full items-center justify-between py-1">
      <span
        style={{ borderColor: strokeColor }}
        className="-ml-[1px] h-5 w-2.5 rounded-r-full border-y border-r bg-[var(--bg-paper)]"
      />
      <div className="mx-2 flex-1 perforated-line" />
      <span
        style={{ borderColor: strokeColor }}
        className="-mr-[1px] h-5 w-2.5 rounded-l-full border-y border-l bg-[var(--bg-paper)]"
      />
    </div>
  );
}

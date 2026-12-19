import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="inline-flex shrink-0 items-center justify-center rounded-[8px] bg-[#181715] border border-[var(--border-tactile)]"
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="2.5"
          y="3.5"
          width="11"
          height="11"
          rx="3"
          stroke="#FDFCFA"
          strokeWidth="1.9"
        />
        <path
          d="M10.5 11.5L15 15.5"
          stroke="#FDFCFA"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="14.2" cy="4.2" r="2.2" fill="#E85D26" />
      </svg>
    </span>
  );
}

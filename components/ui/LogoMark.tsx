import React from 'react';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="inline-flex shrink-0 items-center justify-center rounded-[4px] bg-[#1C1C1A] border border-[var(--border-tactile)]"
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
          rx="1.5"
          stroke="#F7F6F2"
          strokeWidth="1.9"
        />
        <path
          d="M10.5 11.5L15 15.5"
          stroke="#F7F6F2"
          strokeWidth="1.9"
          strokeLinecap="square"
        />
        <circle cx="14.4" cy="4" r="2" fill="#E25822" />
      </svg>
    </span>
  );
}

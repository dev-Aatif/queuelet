import React from 'react';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        fill="#1C1C1A"
        stroke="#32322F"
        strokeWidth="1"
      />
      <circle
        cx="14.5"
        cy="14.5"
        r="7.25"
        stroke="#F7F6F2"
        strokeWidth="3.4"
      />
      <circle cx="14.5" cy="14.5" r="2.1" fill="#F7F6F2" />
      <line
        x1="19.5"
        y1="19.5"
        x2="24.2"
        y2="24.2"
        stroke="#E25822"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

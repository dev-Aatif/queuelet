'use client';

import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

export function QRViewfinder({
  value,
  size = 180,
}: {
  value: string;
  size?: number;
}) {
  const qrSize = Math.round(size * 0.78);
  const pad = Math.round((size - qrSize) / 2);

  return (
    <div
      style={{ width: size, height: size, padding: pad }}
      className="relative inline-flex items-center justify-center"
    >
      {/* 4 Vermilion L-bracket viewfinder corners */}
      <span className="pointer-events-none absolute top-0 left-0 h-5 w-5 rounded-tl-md border-t-[2.5px] border-l-[2.5px] border-[var(--bg-accent)]" />
      <span className="pointer-events-none absolute top-0 right-0 h-5 w-5 rounded-tr-md border-t-[2.5px] border-r-[2.5px] border-[var(--bg-accent)]" />
      <span className="pointer-events-none absolute bottom-0 left-0 h-5 w-5 rounded-bl-md border-b-[2.5px] border-l-[2.5px] border-[var(--bg-accent)]" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-5 w-5 rounded-br-md border-b-[2.5px] border-r-[2.5px] border-[var(--bg-accent)]" />

      {/* Always keep crisp white QR surface so cameras scan reliably in Dark Mode */}
      <div className="flex items-center justify-center rounded-xl border border-[#E2DDD2] bg-white p-3">
        <QRCodeSVG
          value={value}
          size={qrSize - 24}
          bgColor="#FFFFFF"
          fgColor="#181715"
          level="M"
        />
      </div>
    </div>
  );
}

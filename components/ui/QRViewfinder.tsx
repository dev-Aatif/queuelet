'use client';

import React, { memo } from 'react';
import { QRCodeSVG } from 'qrcode.react';

export const QRViewfinder = memo(function QRViewfinder({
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
      {/* Sharp 90-degree Braun precision viewfinder brackets */}
      <span className="pointer-events-none absolute top-0 left-0 h-4 w-4 border-t-[2px] border-l-[2px] border-[var(--bg-accent)]" />
      <span className="pointer-events-none absolute top-0 right-0 h-4 w-4 border-t-[2px] border-r-[2px] border-[var(--bg-accent)]" />
      <span className="pointer-events-none absolute bottom-0 left-0 h-4 w-4 border-b-[2px] border-l-[2px] border-[var(--bg-accent)]" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-4 w-4 border-b-[2px] border-r-[2px] border-[var(--bg-accent)]" />

      {/* Crisp white QR tile for reliable scanning in Light & Dark modes */}
      <div className="flex items-center justify-center rounded-[4px] border border-[#D4D1C8] bg-white p-2.5">
        <QRCodeSVG
          value={value}
          size={qrSize - 20}
          bgColor="#FFFFFF"
          fgColor="#1C1C1A"
          level="M"
        />
      </div>
    </div>
  );
});

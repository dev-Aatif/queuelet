'use client';

import React, { useEffect, useState } from 'react';
import { formatElapsedTimer } from '@/lib/queue';

export function ServingTimer({ calledAt }: { calledAt: string | null }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!calledAt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [calledAt]);

  return (
    <span className="rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--text-ink)]">
      {calledAt ? `SERVING ${formatElapsedTimer(calledAt, nowMs)}` : 'COUNTER READY'}
    </span>
  );
}

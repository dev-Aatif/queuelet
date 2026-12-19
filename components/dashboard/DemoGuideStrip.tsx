'use client';

import React from 'react';
import { Check, Compass, X } from 'lucide-react';

interface DemoGuideStripProps {
  hasGuests: boolean;
  hasCalled: boolean;
  hasAcknowledged: boolean;
  onDismiss: () => void;
}

export function DemoGuideStrip({
  hasGuests,
  hasCalled,
  hasAcknowledged,
  onDismiss,
}: DemoGuideStripProps) {
  const steps = [
    {
      num: '01',
      title: 'Scan Counter QR',
      description: 'Scan the QR on your phone, or click Test Join, and join the line.',
      done: hasGuests,
    },
    {
      num: '02',
      title: 'Call Next Guest',
      description: 'Press Space or click Call Next to ring the first ticket in line.',
      done: hasCalled,
    },
    {
      num: '03',
      title: 'Confirm on Phone',
      description: 'Hear your phone chime and tap "I\'m heading over" for live sync.',
      done: hasAcknowledged,
    },
  ];

  const allDone = hasGuests && hasCalled && hasAcknowledged;

  return (
    <section
      aria-label="Live demo guide"
      className="tactile-card mb-6 overflow-hidden rounded-[6px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Compass className="h-3.5 w-3.5 text-[var(--text-accent)]" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-ink)]">
            Live Demo Guide
          </span>
          {allDone && (
            <span className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-mint)]">
              <Check className="h-3 w-3" />
              Demo complete
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
        >
          <span>Hide</span>
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map((step) => (
          <div key={step.num} className="flex items-start gap-3 px-4 py-3 sm:px-5">
            <span
              className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border font-mono text-[10px] font-bold ${
                step.done
                  ? 'border-[var(--border-mint)] bg-[var(--bg-mint)] text-white'
                  : 'border-[var(--border-tactile)] bg-[var(--bg-paper)] text-[var(--text-stone)]'
              }`}
            >
              {step.done ? <Check className="h-3 w-3 stroke-[2.8]" /> : step.num}
            </span>
            <div className="min-w-0">
              <p
                className={`font-display text-[13px] font-bold leading-snug ${
                  step.done ? 'text-[var(--text-mint)]' : 'text-[var(--text-ink)]'
                }`}
              >
                {step.title}
              </p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-stone)]">
                {step.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

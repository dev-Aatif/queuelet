'use client';

import React, { useState } from 'react';
import { Check, Copy, Download, KeyRound } from 'lucide-react';

interface AccessKeyBannerProps {
  businessName: string;
  slug: string;
  joinCode: string;
  deskPin: string;
  origin: string;
  onDismiss: () => void;
}

export function AccessKeyBanner({
  businessName,
  slug,
  joinCode,
  deskPin,
  origin,
  onDismiss,
}: AccessKeyBannerProps) {
  const [copied, setCopied] = useState(false);

  const summaryText = [
    `Queuelet Counter Access: ${businessName}`,
    `Counter Code: ${joinCode}`,
    `4-Digit PIN: ${deskPin}`,
    `Staff Desk: ${origin}/dashboard/${slug}`,
    `Customer QR Link: ${origin}/j/${slug}`,
  ].join('\n');

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  function handleDownload() {
    try {
      const blob = new Blob([`${summaryText}\n`], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `queuelet-${slug}-key.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failure
    }
  }

  return (
    <section
      aria-label="Counter access backup"
      className="mb-5 overflow-hidden rounded-[6px] border border-[var(--border-amber)] bg-[var(--bg-amber-soft)] px-4 py-3.5 sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <KeyRound className="h-4 w-4 shrink-0 text-[var(--text-amber)]" />
            <h2 className="font-display text-[14px] font-bold text-[var(--text-ink)]">
              Save Your Counter Access
            </h2>
            <span className="rounded-[3px] border border-[var(--border-amber)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-ink)]">
              Code: {joinCode}
            </span>
            <span className="rounded-[3px] border border-[var(--border-amber)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-accent)]">
              PIN: {deskPin}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[var(--text-stone)]">
            Keep your code and PIN safe so you can reopen this desk if you close the tab or switch devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--text-mint)]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[var(--text-accent)]" />
                <span>Copy for WhatsApp / Notes</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Key (.txt)</span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center rounded-[4px] bg-[var(--bg-ink)] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-inverse)] transition hover:opacity-90 cursor-pointer"
          >
            I&apos;ve saved it
          </button>
        </div>
      </div>
    </section>
  );
}

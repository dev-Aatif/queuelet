'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeQueueStats } from '@/lib/queue';
import { unlockAudio } from '@/lib/sound';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function ManualJoinClient() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [matchedBiz, setMatchedBiz] = useState<Business | null>(null);
  const [waitingCount, setWaitingCount] = useState(0);
  const [estWaitMin, setEstWaitMin] = useState(0);
  const [lookupState, setLookupState] = useState<'idle' | 'searching' | 'found' | 'not_found'>('idle');

  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const clean = code.trim().toUpperCase();
    if (clean.length < 2 || !hasSupabaseEnv()) {
      return;
    }

    const timer = setTimeout(async () => {
      setLookupState('searching');
      try {
        const supabase = getSupabaseClient();
        const { data: biz } = await supabase
          .from('queuelet_businesses')
          .select('*')
          .or(`join_code.eq.${clean},slug.eq.${clean.toLowerCase()}`)
          .maybeSingle();

        if (!biz) {
          setMatchedBiz(null);
          setLookupState('not_found');
          return;
        }

        const typedBiz = biz as Business;
        setMatchedBiz(typedBiz);

        const { data: tix } = await supabase
          .from('queuelet_tickets')
          .select('*')
          .eq('business_id', typedBiz.id);
        const stats = computeQueueStats((tix as Ticket[]) ?? []);
        setWaitingCount(stats.waitingCount);
        setEstWaitMin(stats.estTotalWaitMinutes);
        setLookupState('found');
      } catch {
        setLookupState('not_found');
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [code]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!matchedBiz) {
      setError('Enter a valid shop code first.');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter your name.');
      return;
    }
    if (matchedBiz.is_paused) {
      setError(`${matchedBiz.name} has paused their queue right now.`);
      return;
    }

    unlockAudio();
    setSubmitting(true);
    setError(null);

    try {
      const supabase = getSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc('create_queuelet_ticket', {
        p_business_id: matchedBiz.id,
        p_customer_name: cleanName,
        p_note: note.trim() || null,
        p_phone: null,
        p_source: 'manual',
      });

      if (rpcErr) throw rpcErr;
      const ticket = data as Ticket;
      try {
        localStorage.setItem(`queuelet-active-ticket:${matchedBiz.slug}`, ticket.id);
      } catch {
        // Ignore storage errors
      }
      router.push(`/t/${ticket.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join queue.');
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6">
      <div className="flex w-full max-w-[400px] flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2 pb-4">
          <Link href="/" className="flex items-center gap-2">
            <LogoMark size={24} />
            <span className="font-display text-[16px] font-bold text-[var(--text-ink)]">
              Queuelet
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <span className="rounded-[6px] bg-[var(--bg-inset)] px-2 py-1 font-mono text-[10px] font-medium text-[var(--text-stone)]">
              NO-QR JOIN
            </span>
          </div>
        </header>

        {/* Heading */}
        <div className="mt-1">
          <h1 className="font-display text-[30px] font-bold leading-tight text-[var(--text-ink)]">
            Join with a code.
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--text-stone)]">
            No camera needed — enter the shop&apos;s code from the counter.
          </p>
        </div>

        {/* Shop Code Card */}
        <div className="tactile-card mt-4 space-y-3 rounded-[16px] p-[18px]">
          <div>
            <label
              htmlFor="shop-code"
              className="block font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]"
            >
              SHOP CODE
            </label>
            <input
              id="shop-code"
              type="text"
              autoFocus
              value={code}
              onChange={(e) => {
                const nextCode = e.target.value.toUpperCase();
                setCode(nextCode);
                if (nextCode.trim().length < 2) {
                  setMatchedBiz(null);
                  setLookupState('idle');
                }
                setError(null);
              }}
              placeholder="ROAST-CO"
              className="mt-1.5 h-[50px] w-full rounded-[10px] border-[1.5px] border-[var(--border-accent)] bg-[var(--bg-paper)] px-3.5 font-mono text-[18px] font-bold tracking-wide text-[var(--text-ink)] placeholder:font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          {lookupState === 'found' && matchedBiz && (
            <div className="flex items-center justify-between rounded-[10px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[var(--bg-mint)]" />
                <span className="text-[13px] font-semibold text-[var(--text-mint)]">
                  {matchedBiz.name}
                </span>
              </div>
              <span className="font-mono text-[11px] font-medium text-[var(--text-mint)]">
                {String(waitingCount).padStart(2, '0')} · ~{estWaitMin}m
              </span>
            </div>
          )}

          {lookupState === 'not_found' && (
            <p className="font-mono text-[11px] text-[var(--text-rose)]">
              No active queue found for &ldquo;{code.trim()}&rdquo;. Check the counter code.
            </p>
          )}

          {lookupState === 'searching' && (
            <p className="font-mono text-[11px] text-[var(--text-muted)]">
              Looking up shop code...
            </p>
          )}
        </div>

        {/* Your Info Card */}
        <form onSubmit={handleSubmit} className="tactile-card mt-4 space-y-3.5 rounded-[16px] p-[18px]">
          <div>
            <label
              htmlFor="manual-name"
              className="block text-[13px] font-semibold text-[var(--text-ink)]"
            >
              Your name
            </label>
            <input
              id="manual-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jordan Rivera"
              className="mt-1.5 h-12 w-full rounded-[10px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="manual-note"
              className="block text-[13px] font-semibold text-[var(--text-ink)]"
            >
              Quick note (optional)
            </label>
            <input
              id="manual-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Oat flat white"
              className="mt-1.5 h-12 w-full rounded-[10px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-[10px] bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !matchedBiz}
            className="tactile-accent h-[52px] w-full rounded-[12px] text-[15px] font-bold disabled:opacity-45 cursor-pointer"
          >
            {submitting ? 'Issuing ticket...' : 'Grab My Ticket →'}
          </button>
        </form>

        <div className="mt-auto pt-8 text-center">
          <p className="font-mono text-[10px] tracking-wider text-[var(--text-muted)]">
            QUEUELET.APP/JOIN · ZERO-INSTALL
          </p>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeQueueStats, formatPartyNote, PARTY_SIZE_OPTIONS } from '@/lib/queue';
import { unlockAudio } from '@/lib/sound';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';

export function ManualJoinClient() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [matchedBiz, setMatchedBiz] = useState<Business | null>(null);
  const [waitingCount, setWaitingCount] = useState(0);
  const [estWaitMin, setEstWaitMin] = useState(0);
  const [lookupState, setLookupState] = useState<'idle' | 'searching' | 'found' | 'not_found'>('idle');

  const [name, setName] = useState('');
  const [partySize, setPartySize] = useState<string>(PARTY_SIZE_OPTIONS[0]);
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
        p_note: formatPartyNote(partySize, note),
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
        {/* Precision Top Bar */}
        <header className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
          <Link href="/" className="flex items-center gap-2">
            <LogoMark size={24} />
            <span className="font-display text-[15px] font-bold text-[var(--text-ink)]">
              Queuelet
            </span>
          </Link>
          <ThemeToggle />
        </header>

        {/* Heading */}
        <div className="mt-5">
          <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-[var(--text-ink)]">
            Join with a code
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-stone)]">
            No camera needed — enter the shop&apos;s code from the counter.
          </p>
        </div>

        {/* Shop Code Faceplate */}
        <div className="tactile-card mt-4 space-y-3 rounded-[6px] p-[18px]">
          <div>
            <label
              htmlFor="shop-code"
              className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
            >
              Shop Code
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
              placeholder="CHAI-KHANA"
              className="mt-1.5 h-12 w-full rounded-[4px] border-[1.5px] border-[var(--border-accent)] bg-[var(--bg-paper)] px-3.5 font-mono text-[18px] font-bold tracking-wide text-[var(--text-ink)] placeholder:font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          {lookupState === 'found' && matchedBiz && (
            <div className="flex items-center justify-between rounded-[4px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--bg-mint)]" />
                <span className="text-[13px] font-semibold text-[var(--text-mint)]">
                  {matchedBiz.name}
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--text-mint)]">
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

        {/* Guest Info Faceplate */}
        <form onSubmit={handleSubmit} className="tactile-card mt-4 space-y-4 rounded-[6px] p-[18px]">
          <div>
            <label
              htmlFor="manual-name"
              className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
            >
              Your name
            </label>
            <input
              id="manual-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Bilal Ahmed"
              className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] font-medium text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="manual-party"
              className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
            >
              Party size
            </label>
            <div className="relative mt-1.5">
              <select
                id="manual-party"
                required
                value={partySize}
                onChange={(e) => setPartySize(e.target.value)}
                className="h-11 w-full appearance-none rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] pl-3.5 pr-9 text-[15px] font-medium text-[var(--text-ink)] focus:border-[var(--border-accent)] focus:outline-none cursor-pointer"
              >
                {PARTY_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--text-stone)]" />
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-note"
              className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
            >
              Note (optional)
            </label>
            <input
              id="manual-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Karak Chai, table for 2"
              className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[14px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-[4px] bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !matchedBiz}
            className="tactile-accent h-12 w-full rounded-[4px] text-[14px] font-bold uppercase tracking-wide disabled:opacity-45 cursor-pointer"
          >
            {submitting ? 'Issuing ticket...' : 'Grab My Ticket →'}
          </button>
        </form>

        <div className="mt-auto">
          <MadeInPakistanFooter compact />
        </div>
      </div>
    </div>
  );
}

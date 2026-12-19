'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeQueueStats } from '@/lib/queue';
import { unlockAudio } from '@/lib/sound';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LivePill } from '@/components/ui/LivePill';

export function JoinQueueClient({ slug }: { slug: string }) {
  const router = useRouter();
  const [business, setBusiness] = useState<Business | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingTicketId, setExistingTicketId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!hasSupabaseEnv()) {
        if (!cancelled) {
          setError('Missing Supabase environment variables.');
          setLoading(false);
        }
        return;
      }

      try {
        const supabase = getSupabaseClient();
        const { data: biz, error: bizErr } = await supabase
          .from('queuelet_businesses')
          .select('*')
          .eq('slug', slug)
          .maybeSingle();

        if (bizErr) throw bizErr;
        if (!biz) {
          if (!cancelled) {
            setError('This queue link does not exist.');
            setLoading(false);
          }
          return;
        }

        const typedBiz = biz as Business;
        if (!cancelled) setBusiness(typedBiz);

        const { data: tix } = await supabase
          .from('queuelet_tickets')
          .select('*')
          .eq('business_id', typedBiz.id);
        const list = (tix as Ticket[]) ?? [];
        if (!cancelled) setTickets(list);

        try {
          const savedId = localStorage.getItem(`queuelet-active-ticket:${slug}`);
          if (savedId) {
            const match = list.find(
              (t) => t.id === savedId && (t.status === 'waiting' || t.status === 'called')
            );
            if (match && !cancelled) setExistingTicketId(match.id);
          }
        } catch {
          // Ignore storage errors
        }

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load queue.');
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!business?.id || !hasSupabaseEnv()) return;
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`join-${business.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'queuelet_businesses', filter: `id=eq.${business.id}` },
        (payload) => {
          if (payload.eventType === 'UPDATE' && payload.new) {
            setBusiness(payload.new as Business);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'queuelet_tickets', filter: `business_id=eq.${business.id}` },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const ins = payload.new as Ticket;
            setTickets((prev) => (prev.some((t) => t.id === ins.id) ? prev : [...prev, ins]));
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const upd = payload.new as Ticket;
            setTickets((prev) => prev.map((t) => (t.id === upd.id ? upd : t)));
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const id = (payload.old as { id: string }).id;
            setTickets((prev) => prev.filter((t) => t.id !== id));
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [business?.id]);

  const stats = useMemo(() => computeQueueStats(tickets), [tickets]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!business) return;

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter your name so staff can call you.');
      return;
    }

    unlockAudio();
    setSubmitting(true);
    setError(null);

    try {
      const supabase = getSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc('create_queuelet_ticket', {
        p_business_id: business.id,
        p_customer_name: cleanName,
        p_note: note.trim() || null,
        p_phone: null,
        p_source: 'qr',
      });

      if (rpcErr) throw rpcErr;
      const ticket = data as Ticket;
      try {
        localStorage.setItem(`queuelet-active-ticket:${slug}`, ticket.id);
      } catch {
        // Ignore storage errors
      }
      router.push(`/t/${ticket.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join queue.');
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-paper)]">
        <div className="tactile-card rounded-2xl px-6 py-4 font-mono text-[13px] text-[var(--text-stone)]">
          Opening queue...
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-paper)] px-4">
        <div className="tactile-card w-full max-w-[390px] rounded-[20px] p-6 text-center">
          <h1 className="font-display text-[22px] font-bold text-[var(--text-ink)]">
            Queue not found
          </h1>
          <p className="mt-2 text-[14px] text-[var(--text-stone)]">
            {error ?? 'Check the QR link or enter a shop code manually.'}
          </p>
          <Link
            href="/join"
            className="tactile-accent mt-5 inline-flex w-full items-center justify-center rounded-[12px] py-3 text-[14px] font-bold"
          >
            Enter shop code manually →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6">
      <div className="flex w-full max-w-[400px] flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="flex items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <LogoMark size={24} />
            <span className="font-display text-[15px] font-bold text-[var(--text-ink)] truncate max-w-[175px]">
              {business.name}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LivePill
              label={business.is_paused ? 'PAUSED' : 'OPEN'}
              tone={business.is_paused ? 'amber' : 'mint'}
            />
          </div>
        </header>

        {/* Heading */}
        <div className="mt-1">
          <h1 className="font-display text-[32px] font-bold leading-tight text-[var(--text-ink)]">
            Skip the line.
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--text-stone)]">
            Grab a live digital ticket right in your browser — zero downloads.
          </p>
        </div>

        {/* Active Ticket Auto-Resume Banner */}
        {existingTicketId && (
          <Link
            href={`/t/${existingTicketId}`}
            className="mt-4 flex items-center justify-between rounded-[12px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] px-4 py-3 text-[13px] font-semibold text-[var(--text-mint)]"
          >
            <span>You already have an active ticket</span>
            <span className="font-mono text-[12px] font-bold">Open →</span>
          </Link>
        )}

        {/* 2-Column Mono Telemetry Strip */}
        <div className="tactile-card mt-4 grid grid-cols-2 rounded-[12px] px-4 py-3.5">
          <div className="pr-3">
            <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
              AHEAD OF YOU
            </p>
            <p className="mt-0.5 font-mono text-[15px] font-bold text-[var(--text-ink)]">
              {String(stats.waitingCount).padStart(2, '0')} guests
            </p>
          </div>
          <div className="border-l border-[var(--border-hairline)] pl-4">
            <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
              EST. WAIT
            </p>
            <p className="mt-0.5 font-mono text-[15px] font-bold text-[var(--text-ink)]">
              ~{stats.estTotalWaitMinutes} min
            </p>
          </div>
        </div>

        {/* Join Form Card */}
        <div className="tactile-card mt-4 rounded-[16px] p-5">
          {business.is_paused ? (
            <div className="py-4 text-center">
              <p className="font-display text-[18px] font-bold text-[var(--text-ink)]">
                Queue is paused
              </p>
              <p className="mt-1.5 text-[13px] text-[var(--text-stone)]">
                {business.name} has temporarily paused new check-ins. This page will unlock automatically once they resume.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-[13px] font-semibold text-[var(--text-ink)]"
                >
                  Your name
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jordan Rivera"
                  className="mt-1.5 h-12 w-full rounded-[10px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-note"
                  className="block text-[13px] font-semibold text-[var(--text-ink)]"
                >
                  Quick note (optional)
                </label>
                <input
                  id="customer-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Oat flat white, party of 2"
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
                disabled={submitting}
                className="tactile-accent h-[52px] w-full rounded-[12px] text-[15px] font-bold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Issuing ticket...' : 'Grab My Ticket →'}
              </button>
            </form>
          )}
        </div>

        <div className="mt-auto pt-8 text-center">
          <p className="font-mono text-[10px] tracking-wider text-[var(--text-muted)]">
            QUEUELET · ZERO-INSTALL DIGITAL TICKET
          </p>
        </div>
      </div>
    </div>
  );
}

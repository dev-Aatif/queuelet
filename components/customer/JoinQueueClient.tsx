'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeQueueStats, formatPartyNote, PARTY_SIZE_OPTIONS } from '@/lib/queue';
import { unlockAudio } from '@/lib/sound';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LivePill } from '@/components/ui/LivePill';
import { PartySizeSelect } from '@/components/ui/PartySizeSelect';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';

interface JoinQueueClientProps {
  slug: string;
  initialBusiness?: Business | null;
  initialTickets?: Ticket[];
}

export function JoinQueueClient({
  slug,
  initialBusiness,
  initialTickets,
}: JoinQueueClientProps) {
  const router = useRouter();
  const hasInitialData = initialBusiness !== undefined;
  const [business, setBusiness] = useState<Business | null>(initialBusiness ?? null);
  const [tickets, setTickets] = useState<Ticket[]>(initialTickets ?? []);
  const [loading, setLoading] = useState(!hasInitialData);
  const [name, setName] = useState('');
  const [partySize, setPartySize] = useState<string>(PARTY_SIZE_OPTIONS[0]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (!hasInitialData) return null;
    if (!hasSupabaseEnv()) return 'Missing Supabase environment variables.';
    if (initialBusiness === null) return 'This queue link does not exist.';
    return null;
  });

  const savedTicketId = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(`queuelet-active-ticket:${slug}`);
      } catch {
        return null;
      }
    },
    () => null
  );

  const existingTicketId = useMemo(() => {
    if (!savedTicketId) return null;
    const match = tickets.find(
      (t) => t.id === savedTicketId && (t.status === 'waiting' || t.status === 'called')
    );
    return match ? match.id : null;
  }, [savedTicketId, tickets]);

  useEffect(() => {
    if (hasInitialData) return;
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
        if (!cancelled) {
          setTickets(list);
          setLoading(false);
        }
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
  }, [hasInitialData, slug]);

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
        p_note: formatPartyNote(partySize, note),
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
      <div className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6">
        <div className="flex w-full max-w-[400px] flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3.5">
            <div className="skeleton-bar h-6 w-32" />
            <div className="skeleton-bar h-6 w-16" />
          </div>
          <div className="mt-5 space-y-2">
            <div className="skeleton-bar h-7 w-40" />
            <div className="skeleton-bar h-4 w-60" />
          </div>
          <div className="tactile-card mt-5 h-16 rounded-[6px] p-4">
            <div className="skeleton-bar h-full w-full" />
          </div>
          <div className="tactile-card mt-4 space-y-4 rounded-[6px] p-5">
            <div className="skeleton-bar h-11 w-full" />
            <div className="skeleton-bar h-11 w-full" />
            <div className="skeleton-bar h-12 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-paper)] px-4">
        <div className="tactile-card w-full max-w-[390px] rounded-[6px] p-6 text-center">
          <h1 className="font-display text-[20px] font-bold text-[var(--text-ink)]">
            Queue not found
          </h1>
          <p className="mt-2 text-[13px] text-[var(--text-stone)]">
            {error ?? 'Check the QR link or enter a shop code manually.'}
          </p>
          <Link
            href="/join"
            className="tactile-accent mt-5 inline-flex w-full items-center justify-center rounded-[4px] py-3 text-[13px] font-bold uppercase tracking-wide"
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
        {/* Precision Top Bar */}
        <header className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
          <div className="flex items-center gap-2">
            <LogoMark size={24} />
            <span className="max-w-[175px] truncate font-display text-[15px] font-bold text-[var(--text-ink)]">
              {business.name}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LivePill
              label={business.is_paused ? 'Paused' : 'Open'}
              tone={business.is_paused ? 'amber' : 'mint'}
            />
          </div>
        </header>

        {/* Heading */}
        <div className="mt-5">
          <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-[var(--text-ink)]">
            Join the line
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-stone)]">
            Instant browser ticket, zero downloads required.
          </p>
        </div>

        {/* Active Ticket Auto-Resume Banner */}
        {existingTicketId && (
          <Link
            href={`/t/${existingTicketId}`}
            className="mt-4 flex items-center justify-between rounded-[4px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-mint)]"
          >
            <span>Active ticket found</span>
            <span className="font-mono text-[11px] font-bold uppercase">Open →</span>
          </Link>
        )}

        {/* Hairline 2-Column Telemetry Strip */}
        <div className="tactile-card mt-4 grid grid-cols-2 divide-x divide-[var(--border-hairline)] rounded-[6px]">
          <div className="px-4 py-3">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Ahead of You
            </p>
            <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[var(--text-ink)]">
              {String(stats.waitingCount).padStart(2, '0')} guests
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Est. Wait
            </p>
            <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[var(--text-ink)]">
              ~{stats.estTotalWaitMinutes} min
            </p>
          </div>
        </div>

        {/* Join Form Faceplate */}
        <div className="tactile-card mt-4 overflow-hidden rounded-[6px]">
          <div className="h-2 w-full border-b border-[var(--border-hairline)] braun-grille opacity-70" />

          <div className="p-5">
            {business.is_paused ? (
              <div className="py-4 text-center">
                <p className="font-display text-[17px] font-bold text-[var(--text-ink)]">
                  Queue is paused
                </p>
                <p className="mt-1.5 text-[13px] text-[var(--text-stone)]">
                  {business.name} has temporarily paused check-ins. This page updates automatically when reopened.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="customer-name"
                    className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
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
                    placeholder="Bilal Ahmed"
                    className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] font-medium text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="customer-party"
                    className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
                  >
                    Party size
                  </label>
                  <div className="mt-1.5">
                    <PartySizeSelect
                      id="customer-party"
                      value={partySize}
                      onChange={setPartySize}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-note"
                    className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
                  >
                    Note (optional)
                  </label>
                  <input
                    id="customer-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Karak Chai, window seat"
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
                  disabled={submitting}
                  className="tactile-accent h-12 w-full rounded-[4px] text-[14px] font-bold uppercase tracking-wide disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Issuing ticket...' : 'Grab My Ticket →'}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="mt-auto">
          <MadeInPakistanFooter compact />
        </div>
      </div>
    </div>
  );
}

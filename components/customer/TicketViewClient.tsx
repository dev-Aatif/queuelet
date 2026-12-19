'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeRollingEtaMinutes, parsePartyNote } from '@/lib/queue';
import { playCalledChime, unlockAudio } from '@/lib/sound';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LivePill } from '@/components/ui/LivePill';
import { TicketTearLine } from '@/components/ui/TicketTearLine';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';

interface TicketViewClientProps {
  ticketId: string;
  initialTicket?: Ticket | null;
  initialBusiness?: Business | null;
  initialAllTickets?: Ticket[];
}

export function TicketViewClient({
  ticketId,
  initialTicket,
  initialBusiness,
  initialAllTickets,
}: TicketViewClientProps) {
  const hasInitialData = initialTicket !== undefined;
  const [ticket, setTicket] = useState<Ticket | null>(initialTicket ?? null);
  const [business, setBusiness] = useState<Business | null>(initialBusiness ?? null);
  const [allTickets, setAllTickets] = useState<Ticket[]>(initialAllTickets ?? []);
  const [loading, setLoading] = useState(!hasInitialData);
  const [leaving, setLeaving] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const prevStatusRef = useRef<string | null>(initialTicket?.status ?? null);
  const prevCalledAtRef = useRef<string | null>(initialTicket?.called_at ?? null);

  useEffect(() => {
    if (hasInitialData) return;
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!hasSupabaseEnv()) {
        if (!cancelled) setLoading(false);
        return;
      }

      const supabase = getSupabaseClient();
      const { data: tix } = await supabase
        .from('queuelet_tickets')
        .select('*')
        .eq('id', ticketId)
        .maybeSingle();

      if (!tix) {
        if (!cancelled) setLoading(false);
        return;
      }

      const typedTicket = tix as Ticket;
      if (!cancelled) {
        setTicket(typedTicket);
        prevStatusRef.current = typedTicket.status;
        prevCalledAtRef.current = typedTicket.called_at;
      }

      const [{ data: biz }, { data: siblings }] = await Promise.all([
        supabase.from('queuelet_businesses').select('*').eq('id', typedTicket.business_id).single(),
        supabase
          .from('queuelet_tickets')
          .select('*')
          .eq('business_id', typedTicket.business_id)
          .order('ticket_number', { ascending: true }),
      ]);

      if (!cancelled) {
        if (biz) setBusiness(biz as Business);
        if (siblings) setAllTickets(siblings as Ticket[]);
        setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [hasInitialData, ticketId]);

  useEffect(() => {
    if (!ticket?.business_id || !hasSupabaseEnv()) return;

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`ticket-view-${ticket.business_id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queuelet_tickets',
          filter: `business_id=eq.${ticket.business_id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const ins = payload.new as Ticket;
            setAllTickets((prev) =>
              prev.some((t) => t.id === ins.id)
                ? prev
                : [...prev, ins].sort((a, b) => a.ticket_number - b.ticket_number)
            );
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const upd = payload.new as Ticket;
            setAllTickets((prev) =>
              prev
                .map((t) => (t.id === upd.id ? upd : t))
                .sort((a, b) => a.ticket_number - b.ticket_number)
            );
            if (upd.id === ticketId) {
              const becameCalled = prevStatusRef.current !== 'called' && upd.status === 'called';
              const recalled =
                upd.status === 'called' &&
                upd.called_at !== null &&
                prevCalledAtRef.current !== upd.called_at;

              if (becameCalled || recalled) {
                void playCalledChime();
                if (recalled) {
                  setAcknowledged(false);
                }
              }
              prevStatusRef.current = upd.status;
              prevCalledAtRef.current = upd.called_at;
              setTicket(upd);
            }
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const delId = (payload.old as { id: string }).id;
            setAllTickets((prev) => prev.filter((t) => t.id !== delId));
            if (delId === ticketId) {
              setTicket((prev) => (prev ? { ...prev, status: 'left' } : null));
            }
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [ticket?.business_id, ticketId]);

  useEffect(() => {
    if (!ticket?.business_id || !hasSupabaseEnv()) return;
    const bizId = ticket.business_id;
    const supabase = getSupabaseClient();

    async function resync() {
      if (document.visibilityState !== 'visible') return;
      const { data: siblings } = await supabase
        .from('queuelet_tickets')
        .select('*')
        .eq('business_id', bizId)
        .order('ticket_number', { ascending: true });
      if (!siblings) return;
      const list = siblings as Ticket[];
      setAllTickets(list);
      const fresh = list.find((t) => t.id === ticketId);
      if (fresh) {
        const becameCalled = prevStatusRef.current !== 'called' && fresh.status === 'called';
        const recalled =
          fresh.status === 'called' &&
          fresh.called_at !== null &&
          prevCalledAtRef.current !== fresh.called_at;
        if (becameCalled || recalled) {
          void playCalledChime();
          if (recalled) setAcknowledged(false);
        }
        prevStatusRef.current = fresh.status;
        prevCalledAtRef.current = fresh.called_at;
        setTicket(fresh);
      }
    }

    const handleVisibility = () => {
      void resync();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [ticket?.business_id, ticketId]);

  const waitingAheadCount = useMemo(() => {
    if (!ticket) return 0;
    return allTickets.filter(
      (t) => t.status === 'waiting' && t.ticket_number < ticket.ticket_number
    ).length;
  }, [allTickets, ticket]);

  const servedAheadCount = useMemo(() => {
    if (!ticket) return 0;
    return allTickets.filter(
      (t) =>
        (t.status === 'served' || t.status === 'called') &&
        t.ticket_number < ticket.ticket_number
    ).length;
  }, [allTickets, ticket]);

  const position = waitingAheadCount + 1;
  const { avgPaceMin, estWaitMin } = useMemo(
    () => computeRollingEtaMinutes(allTickets, position),
    [allTickets, position]
  );

  const totalCohort = Math.max(1, waitingAheadCount + servedAheadCount + 1);
  const progressRatio =
    waitingAheadCount === 0 ? 0.85 : Math.min(0.95, servedAheadCount / totalCohort);
  const filledSegments = Math.max(1, Math.min(5, Math.round(progressRatio * 5)));

  async function handleAcknowledgeCalled() {
    if (!ticket || acknowledged) return;
    setAcknowledged(true);
    if (!hasSupabaseEnv()) return;

    const supabase = getSupabaseClient();
    const ackChannel = supabase.channel(`dashboard-${ticket.business_id}`);
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      void supabase.removeChannel(ackChannel);
    };

    const safetyTimer = setTimeout(cleanup, 4000);

    ackChannel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void ackChannel
          .send({
            type: 'broadcast',
            event: 'guest_on_the_way',
            payload: { ticketId: ticket.id, ticketCode: ticket.ticket_code },
          })
          .finally(() => {
            clearTimeout(safetyTimer);
            setTimeout(cleanup, 300);
          });
      }
    });
  }

  async function handleLeaveQueue() {
    if (!ticket || leaving) return;
    setLeaving(true);
    const nowIso = new Date().toISOString();
    try {
      const supabase = getSupabaseClient();
      await supabase
        .from('queuelet_tickets')
        .update({ status: 'left', completed_at: nowIso })
        .eq('id', ticket.id);
      if (business) {
        try {
          localStorage.removeItem(`queuelet-active-ticket:${business.slug}`);
        } catch {
          // Ignore storage errors
        }
      }
      setTicket((prev) => (prev ? { ...prev, status: 'left', completed_at: nowIso } : null));
    } finally {
      setLeaving(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6">
        <div className="flex w-full max-w-[400px] flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3.5">
            <div className="skeleton-bar h-6 w-32" />
            <div className="skeleton-bar h-6 w-14" />
          </div>
          <div className="tactile-card mt-4 space-y-5 rounded-[6px] p-6">
            <div className="skeleton-bar mx-auto h-14 w-40" />
            <div className="skeleton-bar mx-auto h-4 w-48" />
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="skeleton-bar h-20 w-full" />
              <div className="skeleton-bar h-20 w-full" />
            </div>
            <div className="skeleton-bar h-2.5 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!ticket || !business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-paper)] px-4">
        <div className="tactile-card w-full max-w-[390px] rounded-[6px] p-6 text-center">
          <h1 className="font-display text-[20px] font-bold text-[var(--text-ink)]">
            Ticket not found
          </h1>
          <p className="mt-2 text-[13px] text-[var(--text-stone)]">
            This ticket may have been removed or expired.
          </p>
          <Link
            href="/join"
            className="tactile-accent mt-5 inline-flex w-full items-center justify-center rounded-[4px] py-3 text-[13px] font-bold uppercase tracking-wide"
          >
            Join a queue with code →
          </Link>
        </div>
      </div>
    );
  }

  const parsedNote = parsePartyNote(ticket.note);
  const subtitleParts = [
    ticket.customer_name,
    parsedNote.partyLabel,
    parsedNote.extraNote,
  ].filter(Boolean);

  // SCREEN 05: Called State ("Your Turn!")
  if (ticket.status === 'called') {
    return (
      <div
        className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6"
        onClick={() => unlockAudio()}
      >
        <div className="flex w-full max-w-[400px] flex-1 flex-col">
          <header className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
            <div className="flex items-center gap-2">
              <LogoMark size={24} />
              <span className="max-w-[165px] truncate font-display text-[15px] font-bold text-[var(--text-ink)]">
                {business.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <LivePill label="Called" tone="mint" />
            </div>
          </header>

          {/* Matte Anodized Charcoal + Indicator Green Ticket Card */}
          <div
            aria-live="polite"
            className="mt-4 overflow-hidden rounded-[6px] border-[1.5px] border-[#2E7D4F] bg-[#1C1C1A] pt-7 pb-5 text-center shadow-[var(--shadow-float)]"
          >
            <div className="px-6">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#2E7D4F]/50 bg-[#2E7D4F]/20">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2E7D4F] text-white">
                  <Check className="h-6 w-6 stroke-[2.8]" />
                </div>
              </div>

              <p className="mt-4 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#5EC288]">
                ● It&apos;s Your Turn
              </p>

              <p className="mt-2 font-mono text-[54px] font-bold leading-none tabular-nums text-[#F7F6F2]">
                {ticket.ticket_code}
              </p>

              <h1 className="mt-3 font-display text-[22px] font-bold text-[#F7F6F2]">
                Head to the Counter
              </h1>
            </div>

            <div className="my-5">
              <TicketTearLine darkCard mintBorder />
            </div>

            <p className="px-6 font-mono text-[11px] font-medium uppercase tracking-wider text-[#A19F98]">
              {subtitleParts.join(' · ')}
            </p>
          </div>

          <div className="mt-auto space-y-3 pt-8 text-center">
            {acknowledged ? (
              <div className="rounded-[4px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] py-3 text-[13px] font-semibold text-[var(--text-mint)]">
                Staff notified, see you at the counter.
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAcknowledgeCalled}
                className="tactile-mint h-12 w-full rounded-[4px] text-[14px] font-bold uppercase tracking-wide cursor-pointer"
              >
                I&apos;m heading over →
              </button>
            )}
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-stone)]">
              Show <span className="font-bold text-[var(--text-ink)]">{ticket.ticket_code}</span> at pickup
            </p>
            <MadeInPakistanFooter compact />
          </div>
        </div>
      </div>
    );
  }

  // Terminal states (Served / Skipped / Left)
  if (ticket.status === 'served' || ticket.status === 'skipped' || ticket.status === 'left') {
    const title =
      ticket.status === 'served'
        ? 'Thanks for visiting'
        : ticket.status === 'skipped'
        ? 'Ticket skipped'
        : 'You left the line';
    const desc =
      ticket.status === 'served'
        ? `Ticket ${ticket.ticket_code} has been marked served at ${business.name}.`
        : ticket.status === 'skipped'
        ? 'Speak with the counter or grab a fresh ticket below.'
        : `Your spot (${ticket.ticket_code}) has been released.`;

    return (
      <div className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6">
        <div className="flex w-full max-w-[400px] flex-1 flex-col">
          <header className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
            <div className="flex items-center gap-2">
              <LogoMark size={24} />
              <span className="font-display text-[15px] font-bold text-[var(--text-ink)]">
                {business.name}
              </span>
            </div>
            <ThemeToggle />
          </header>

          <div className="tactile-card mt-6 rounded-[6px] p-7 text-center">
            <p className="font-mono text-[11px] font-bold text-[var(--text-muted)]">
              {ticket.ticket_code}
            </p>
            <h1 className="mt-2 font-display text-[22px] font-bold text-[var(--text-ink)]">
              {title}
            </h1>
            <p className="mt-2 text-[13px] text-[var(--text-stone)]">{desc}</p>
            <Link
              href={`/j/${business.slug}`}
              className="tactile-accent mt-6 inline-flex h-11 w-full items-center justify-center rounded-[4px] text-[13px] font-bold uppercase tracking-wide"
            >
              Join Queue Again →
            </Link>
          </div>

          <div className="mt-auto">
            <MadeInPakistanFooter compact />
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 04 / 04D: Digital Ticket (Waiting)
  return (
    <div
      className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6"
      onClick={() => unlockAudio()}
    >
      <div className="flex w-full max-w-[400px] flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
          <div className="flex items-center gap-2">
            <LogoMark size={24} />
            <span className="max-w-[175px] truncate font-display text-[15px] font-bold text-[var(--text-ink)]">
              {business.name}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LivePill label="Live" tone="mint" />
          </div>
        </header>

        {/* Precision Pocket Receipt */}
        <div className="tactile-card mt-4 overflow-hidden rounded-[6px] py-5">
          <div className="px-6">
            <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
              <span className="text-[var(--text-stone)]">Digital Ticket</span>
              <span className="text-[var(--text-muted)]">{business.join_code}</span>
            </div>

            <p className="mt-3 text-center font-mono text-[52px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
              {ticket.ticket_code}
            </p>
            <p className="mt-2.5 text-center text-[13px] font-medium text-[var(--text-stone)]">
              {subtitleParts.join(' · ')}
            </p>
          </div>

          <div className="my-4">
            <TicketTearLine />
          </div>

          <div className="px-6">
            <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-paper)] rounded-[4px]">
              <div className="p-3" aria-live="polite">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
                  Position
                </p>
                <p className="mt-1 font-mono text-[30px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
                  #{String(position).padStart(2, '0')}
                </p>
                <p
                  className={`mt-1.5 font-mono text-[10px] font-bold uppercase ${
                    position === 1 ? 'text-[var(--text-accent)]' : 'text-[var(--text-stone)]'
                  }`}
                >
                  {position === 1 ? 'Up Next' : `${waitingAheadCount} Ahead`}
                </p>
              </div>

              <div className="p-3">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
                  Est. Wait
                </p>
                <p className="mt-1 font-mono text-[30px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
                  ~{String(estWaitMin).padStart(2, '0')}m
                </p>
                <p className="mt-1.5 font-mono text-[10px] font-bold uppercase text-[var(--text-mint)]">
                  ~{avgPaceMin}m / guest
                </p>
              </div>
            </div>

            {/* 5-Segment Rectangular Meter */}
            <div className="mt-4">
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((seg) => {
                  const isActiveTip = seg === filledSegments;
                  const isDone = seg < filledSegments;
                  return (
                    <span
                      key={seg}
                      className={`h-2 rounded-[2px] ${
                        isActiveTip
                          ? 'bg-[var(--bg-accent)]'
                          : isDone
                          ? 'bg-[var(--bg-ink)]'
                          : 'bg-[var(--bg-inset)]'
                      }`}
                    />
                  );
                })}
              </div>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-stone)]">
                {servedAheadCount} served ahead · {waitingAheadCount} waiting ahead
              </p>
            </div>
          </div>
        </div>

        {/* Recessed Notice */}
        <div className="mt-4 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3 text-[12px] text-[var(--text-stone)]">
          Keep this tab open, your screen flips automatically when it&apos;s your turn.
        </div>

        {/* Leave Queue */}
        <div className="mt-auto pt-8">
          <button
            type="button"
            disabled={leaving}
            onClick={handleLeaveQueue}
            className="h-11 w-full rounded-[4px] border border-[var(--text-rose)]/25 bg-[var(--bg-rose-soft)] font-mono text-[12px] font-bold uppercase tracking-wider text-[var(--text-rose)] transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {leaving ? 'Leaving queue...' : 'Leave Queue'}
          </button>
          <MadeInPakistanFooter compact />
        </div>
      </div>
    </div>
  );
}

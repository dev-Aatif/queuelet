'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeRollingEtaMinutes } from '@/lib/queue';
import { playCalledChime, unlockAudio } from '@/lib/sound';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LivePill } from '@/components/ui/LivePill';
import { TicketTearLine } from '@/components/ui/TicketTearLine';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';

export function TicketViewClient({ ticketId }: { ticketId: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [allTickets, setAllTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const prevStatusRef = useRef<string | null>(null);
  const prevCalledAtRef = useRef<string | null>(null);

  useEffect(() => {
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
  }, [ticketId]);

  // Realtime subscription to business tickets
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
                playCalledChime();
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

  // 5-segment progress calculation
  const totalCohort = Math.max(1, waitingAheadCount + servedAheadCount + 1);
  const progressRatio =
    waitingAheadCount === 0 ? 0.85 : Math.min(0.95, servedAheadCount / totalCohort);
  const filledSegments = Math.max(1, Math.min(5, Math.round(progressRatio * 5)));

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
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-paper)]">
        <div className="tactile-card rounded-2xl px-6 py-4 font-mono text-[13px] text-[var(--text-stone)]">
          Loading your digital ticket...
        </div>
      </div>
    );
  }

  if (!ticket || !business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-paper)] px-4">
        <div className="tactile-card w-full max-w-[390px] rounded-[20px] p-6 text-center">
          <h1 className="font-display text-[22px] font-bold text-[var(--text-ink)]">
            Ticket not found
          </h1>
          <p className="mt-2 text-[14px] text-[var(--text-stone)]">
            This ticket may have been removed or expired.
          </p>
          <Link
            href="/join"
            className="tactile-accent mt-5 inline-flex w-full items-center justify-center rounded-[12px] py-3 text-[14px] font-bold"
          >
            Join a queue with code →
          </Link>
        </div>
      </div>
    );
  }

  // SCREEN 05: Called State ("Your Turn!")
  if (ticket.status === 'called') {
    return (
      <div
        className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6"
        onClick={() => unlockAudio()}
      >
        <div className="flex w-full max-w-[400px] flex-1 flex-col">
          <header className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2">
              <LogoMark size={24} />
              <span className="font-display text-[15px] font-bold text-[var(--text-ink)] truncate max-w-[165px]">
                {business.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <LivePill label="Called" tone="mint" />
            </div>
          </header>

          {/* Inverted Espresso-Dark + Signal Mint Ticket Card */}
          <div className="mt-2 overflow-hidden rounded-[20px] border-[1.5px] border-[#16A34A] bg-[#181715] pt-8 pb-5 text-center shadow-[0_14px_32px_-8px_rgba(22,163,74,0.22)]">
            <div className="px-6">
              <div className="mx-auto flex h-[74px] w-[74px] items-center justify-center rounded-full bg-[#16A34A]/20">
                <div className="flex h-[54px] w-[54px] items-center justify-center rounded-full bg-[#16A34A] text-white">
                  <Check className="h-7 w-7 stroke-[2.8]" />
                </div>
              </div>

              <p className="mt-4 font-mono text-[12px] font-bold tracking-[0.12em] text-[#4ADE80]">
                ● IT&apos;S YOUR TURN
              </p>

              <p className="mt-2 font-mono text-[56px] font-bold leading-none text-[#FDFCFA]">
                {ticket.ticket_code}
              </p>

              <h1 className="mt-3 font-display text-[22px] font-bold text-[#FDFCFA]">
                Head to the Counter
              </h1>
            </div>

            <div className="my-5">
              <TicketTearLine darkCard mintBorder />
            </div>

            <p className="px-6 font-mono text-[11px] font-medium text-[#A8A29A]">
              {ticket.customer_name.toUpperCase()} · CALLED JUST NOW
            </p>
          </div>

          <div className="mt-auto space-y-3 pt-8 text-center">
            {acknowledged ? (
              <div className="rounded-[12px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] py-3.5 text-[14px] font-semibold text-[var(--text-mint)]">
                Awesome — staff is waiting at the counter!
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAcknowledged(true)}
                className="tactile-mint h-[52px] w-full rounded-[12px] text-[15px] font-bold cursor-pointer"
              >
                I&apos;m heading over →
              </button>
            )}
            <p className="text-[13px] font-medium text-[var(--text-stone)]">
              Show <span className="font-mono font-bold">{ticket.ticket_code}</span> at pickup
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
        ? 'Thanks for visiting!'
        : ticket.status === 'skipped'
        ? 'Your ticket was skipped'
        : 'You left the queue';
    const desc =
      ticket.status === 'served'
        ? `Ticket ${ticket.ticket_code} has been marked served at ${business.name}.`
        : ticket.status === 'skipped'
        ? `Speak with the counter or grab a fresh ticket below.`
        : `Your spot (${ticket.ticket_code}) has been released.`;

    return (
      <div className="min-h-screen flex flex-col items-center bg-[var(--bg-paper)] px-4 py-6">
        <div className="flex w-full max-w-[400px] flex-1 flex-col">
          <header className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2">
              <LogoMark size={24} />
              <span className="font-display text-[15px] font-bold text-[var(--text-ink)]">
                {business.name}
              </span>
            </div>
            <ThemeToggle />
          </header>

          <div className="tactile-card mt-6 rounded-[20px] p-7 text-center">
            <p className="font-mono text-[11px] font-bold text-[var(--text-muted)]">
              {ticket.ticket_code}
            </p>
            <h1 className="mt-2 font-display text-[24px] font-bold text-[var(--text-ink)]">
              {title}
            </h1>
            <p className="mt-2 text-[14px] text-[var(--text-stone)]">{desc}</p>
            <Link
              href={`/j/${business.slug}`}
              className="tactile-accent mt-6 inline-flex h-12 w-full items-center justify-center rounded-[12px] text-[14px] font-bold"
            >
              Join Queue Again →
            </Link>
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
        <header className="flex items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <LogoMark size={24} />
            <span className="font-display text-[15px] font-bold text-[var(--text-ink)] truncate max-w-[175px]">
              {business.name}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LivePill label="Live" tone="mint" />
          </div>
        </header>

        {/* Physical Pocket Ticket Card */}
        <div className="tactile-card mt-2 overflow-hidden rounded-[20px] py-[22px]">
          <div className="px-6">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="font-bold text-[var(--text-stone)]">DIGITAL TICKET</span>
              <span className="text-[var(--text-muted)]">{business.join_code}</span>
            </div>

            <p className="mt-3 text-center font-mono text-[54px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
              {ticket.ticket_code}
            </p>
            <p className="mt-2.5 text-center text-[13px] font-medium text-[var(--text-stone)]">
              {ticket.customer_name}
              {ticket.note ? ` · ${ticket.note}` : ''}
            </p>
          </div>

          <div className="my-4">
            <TicketTearLine />
          </div>

          <div className="px-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  POSITION
                </p>
                <p className="mt-1 font-mono text-[32px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
                  #{String(position).padStart(2, '0')}
                </p>
                <p
                  className={`mt-1.5 font-mono text-[11px] font-bold ${
                    position === 1 ? 'text-[var(--text-accent)]' : 'text-[var(--text-stone)]'
                  }`}
                >
                  {position === 1 ? 'UP NEXT' : `${waitingAheadCount} AHEAD`}
                </p>
              </div>

              <div>
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  EST. WAIT
                </p>
                <p className="mt-1 font-mono text-[32px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
                  ~{String(estWaitMin).padStart(2, '0')}m
                </p>
                <p className="mt-1.5 font-mono text-[11px] font-medium text-[var(--text-mint)]">
                  ~{avgPaceMin}m / guest pace
                </p>
              </div>
            </div>

            {/* 5-Segment Tactile Progress Bar */}
            <div className="mt-5">
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((seg) => {
                  const isActiveTip = seg === filledSegments;
                  const isDone = seg < filledSegments;
                  return (
                    <span
                      key={seg}
                      className={`h-[7px] rounded-full ${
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
              <p className="mt-2 font-mono text-[11px] text-[var(--text-stone)]">
                {servedAheadCount} served ahead · {waitingAheadCount} waiting ahead
              </p>
            </div>
          </div>
        </div>

        {/* Recessed Notice */}
        <div className="mt-4 rounded-[12px] bg-[var(--bg-inset)] px-4 py-3.5 text-[13px] text-[var(--text-stone)]">
          Keep this tab open — your ticket flips automatically the instant you&apos;re called.
        </div>

        {/* Leave Queue */}
        <div className="mt-auto pt-8">
          <button
            type="button"
            disabled={leaving}
            onClick={handleLeaveQueue}
            className="h-12 w-full rounded-[12px] bg-[var(--bg-rose-soft)] text-[14px] font-medium text-[var(--text-rose)] transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {leaving ? 'Leaving queue...' : 'Leave queue'}
          </button>
          <MadeInPakistanFooter compact />
        </div>
      </div>
    </div>
  );
}

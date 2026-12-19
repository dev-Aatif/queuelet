'use client';

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, ExternalLink, Pause, Play, Plus, QrCode, X } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeQueueStats, formatElapsedCompact } from '@/lib/queue';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LivePill } from '@/components/ui/LivePill';
import { Keycap } from '@/components/ui/Keycap';
import { QRViewfinder } from '@/components/ui/QRViewfinder';
import { AddGuestModal } from '@/components/dashboard/AddGuestModal';

export function DashboardClient({ slug }: { slug: string }) {
  const router = useRouter();
  const [business, setBusiness] = useState<Business | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'SYNCED' | 'CONNECTING'>('CONNECTING');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => 'https://queuelet.app'
  );

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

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
            setError(`Queue "${slug}" was not found.`);
            setLoading(false);
          }
          return;
        }

        const typedBiz = biz as Business;
        if (!cancelled) setBusiness(typedBiz);

        const { data: tix, error: tixErr } = await supabase
          .from('queuelet_tickets')
          .select('*')
          .eq('business_id', typedBiz.id)
          .order('ticket_number', { ascending: true });

        if (tixErr) throw tixErr;
        if (!cancelled) {
          setTickets((tix as Ticket[]) ?? []);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load queue dashboard.');
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Realtime subscription to business & tickets
  useEffect(() => {
    if (!business?.id || !hasSupabaseEnv()) return;

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`dashboard-${business.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queuelet_businesses',
          filter: `id=eq.${business.id}`,
        },
        (payload) => {
          if (payload.eventType === 'UPDATE' && payload.new) {
            setBusiness(payload.new as Business);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queuelet_tickets',
          filter: `business_id=eq.${business.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const inserted = payload.new as Ticket;
            setTickets((prev) => {
              if (prev.some((t) => t.id === inserted.id)) return prev;
              return [...prev, inserted].sort((a, b) => a.ticket_number - b.ticket_number);
            });
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = payload.new as Ticket;
            setTickets((prev) =>
              prev
                .map((t) => (t.id === updated.id ? updated : t))
                .sort((a, b) => a.ticket_number - b.ticket_number)
            );
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = (payload.old as { id: string }).id;
            setTickets((prev) => prev.filter((t) => t.id !== deletedId));
          }
        }
      )
      .subscribe((status) => {
        setRealtimeStatus(status === 'SUBSCRIBED' ? 'SYNCED' : 'CONNECTING');
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [business?.id]);

  const waitingTickets = useMemo(
    () => tickets.filter((t) => t.status === 'waiting'),
    [tickets]
  );

  const nowServing = useMemo(() => {
    const called = tickets.filter((t) => t.status === 'called');
    if (called.length === 0) return null;
    return called[called.length - 1];
  }, [tickets]);

  const stats = useMemo(() => computeQueueStats(tickets), [tickets]);

  const qrCount = useMemo(
    () => waitingTickets.filter((t) => t.source === 'qr').length,
    [waitingTickets]
  );
  const manualOrWalkinCount = waitingTickets.length - qrCount;

  const handleTogglePause = useCallback(async () => {
    if (!business || busyAction) return;
    setBusyAction(true);
    const nextPaused = !business.is_paused;
    setBusiness((prev) => (prev ? { ...prev, is_paused: nextPaused } : prev));
    try {
      const supabase = getSupabaseClient();
      const { error: updErr } = await supabase
        .from('queuelet_businesses')
        .update({ is_paused: nextPaused })
        .eq('id', business.id);
      if (updErr) throw updErr;
    } catch {
      setBusiness((prev) => (prev ? { ...prev, is_paused: !nextPaused } : prev));
    } finally {
      setBusyAction(false);
    }
  }, [business, busyAction]);

  const handleCallNext = useCallback(async () => {
    if (!business || busyAction) return;
    const nextTicket = waitingTickets[0] ?? null;
    if (!nextTicket && !nowServing) return;

    setBusyAction(true);
    const nowIso = new Date().toISOString();
    const supabase = getSupabaseClient();

    try {
      if (nowServing) {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === nowServing.id ? { ...t, status: 'served', completed_at: nowIso } : t
          )
        );
        await supabase
          .from('queuelet_tickets')
          .update({ status: 'served', completed_at: nowIso })
          .eq('id', nowServing.id);
      }

      if (nextTicket) {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === nextTicket.id ? { ...t, status: 'called', called_at: nowIso } : t
          )
        );
        await supabase
          .from('queuelet_tickets')
          .update({ status: 'called', called_at: nowIso })
          .eq('id', nextTicket.id);
      }
    } finally {
      setBusyAction(false);
    }
  }, [business, busyAction, nowServing, waitingTickets]);

  const handleCallSpecific = useCallback(
    async (ticket: Ticket) => {
      if (busyAction) return;
      setBusyAction(true);
      const nowIso = new Date().toISOString();
      const supabase = getSupabaseClient();
      try {
        if (nowServing) {
          setTickets((prev) =>
            prev.map((t) =>
              t.id === nowServing.id ? { ...t, status: 'served', completed_at: nowIso } : t
            )
          );
          await supabase
            .from('queuelet_tickets')
            .update({ status: 'served', completed_at: nowIso })
            .eq('id', nowServing.id);
        }
        setTickets((prev) =>
          prev.map((t) =>
            t.id === ticket.id ? { ...t, status: 'called', called_at: nowIso } : t
          )
        );
        await supabase
          .from('queuelet_tickets')
          .update({ status: 'called', called_at: nowIso })
          .eq('id', ticket.id);
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, nowServing]
  );

  const handleSkipTicket = useCallback(async (ticket: Ticket) => {
    const nowIso = new Date().toISOString();
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id ? { ...t, status: 'skipped', completed_at: nowIso } : t
      )
    );
    const supabase = getSupabaseClient();
    await supabase
      .from('queuelet_tickets')
      .update({ status: 'skipped', completed_at: nowIso })
      .eq('id', ticket.id);
  }, []);

  const handleRemoveTicket = useCallback(async (ticket: Ticket) => {
    setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
    const supabase = getSupabaseClient();
    await supabase.from('queuelet_tickets').delete().eq('id', ticket.id);
  }, []);

  // Keyboard shortcuts (Space, P, Q, N)
  useEffect(() => {
    if (!business) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (addModalOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        void handleCallNext();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        void handleTogglePause();
      } else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        router.push(`/kiosk/${business.slug}`);
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setAddModalOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addModalOpen, business, handleCallNext, handleTogglePause, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-paper)]">
        <div className="tactile-card rounded-2xl px-6 py-4 font-mono text-[13px] text-[var(--text-stone)]">
          Loading live queue...
        </div>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-paper)] px-4">
        <div className="tactile-card max-w-md rounded-2xl p-6 text-center">
          <h1 className="font-display text-[22px] font-bold text-[var(--text-ink)]">
            Queue unavailable
          </h1>
          <p className="mt-2 text-[14px] text-[var(--text-stone)]">
            {error ?? 'Could not find this workspace.'}
          </p>
          <Link
            href="/"
            className="tactile-accent mt-5 inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-[14px] font-bold"
          >
            Create a new queue →
          </Link>
        </div>
      </div>
    );
  }

  const joinUrl = `${origin}/j/${business.slug}`;
  const upNext = waitingTickets[0] ?? null;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3.5 sm:px-10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <LogoMark size={30} />
              <span className="font-display text-[19px] font-bold tracking-tight text-[var(--text-ink)]">
                Queuelet
              </span>
            </Link>
            <span className="font-mono text-[15px] text-[var(--text-muted)]">/</span>
            <span className="text-[14px] font-medium text-[var(--text-stone)]">
              {business.name}
            </span>
            <LivePill
              label={business.is_paused ? 'PAUSED' : `LIVE · ${realtimeStatus}`}
              tone={business.is_paused ? 'amber' : 'mint'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ThemeToggle />

            <button
              type="button"
              onClick={handleTogglePause}
              className="tactile-btn inline-flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-ink)] cursor-pointer"
            >
              {business.is_paused ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              )}
              <Keycap>P</Keycap>
            </button>

            <Link
              href={`/kiosk/${business.slug}`}
              className="tactile-btn inline-flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-ink)]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Show QR</span>
              <Keycap>Q</Keycap>
            </Link>

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--bg-ink)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-inverse)] shadow-[var(--shadow-tactile)] transition active:translate-y-[1px] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Guest</span>
              <Keycap variant="dark">N</Keycap>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-5 py-7 sm:px-10">
        {business.is_paused && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-amber)] bg-[var(--bg-amber-soft)] px-5 py-3.5 text-[var(--text-amber)]">
            <div className="flex items-center gap-2.5 text-[14px] font-medium">
              <span className="h-2 w-2 rounded-full bg-[var(--border-amber)]" />
              <span>
                Queue is currently paused — new QR &amp; code check-ins are temporarily held.
              </span>
            </div>
            <button
              type="button"
              onClick={handleTogglePause}
              className="rounded-lg border border-[var(--border-amber)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-[12px] font-bold text-[var(--text-ink)] cursor-pointer"
            >
              Resume Queue
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-7 lg:grid-cols-[1fr_360px]">
          {/* Left Column */}
          <div className="space-y-6">
            {/* Now Serving Ticket-Stub Card */}
            <section className="tactile-card overflow-hidden rounded-[16px] px-6 pb-4 pt-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-accent-soft)] px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-[var(--text-accent)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--bg-accent)]" />
                  NOW SERVING
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {nowServing?.called_at
                    ? `CALLED ${formatElapsedCompact(nowServing.called_at, nowMs)} AGO`
                    : 'WAITING TO CALL'}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-5">
                {nowServing ? (
                  <div>
                    <div className="flex flex-wrap items-baseline gap-3.5">
                      <span className="font-mono text-[38px] font-bold leading-none text-[var(--text-ink)]">
                        {nowServing.ticket_code}
                      </span>
                      <span className="font-display text-[26px] font-bold leading-tight text-[var(--text-ink)]">
                        {nowServing.customer_name}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] text-[var(--text-stone)]">
                      {nowServing.source === 'qr'
                        ? 'QR Scan'
                        : nowServing.source === 'manual'
                        ? 'Manual Code'
                        : 'Walk-in'}{' '}
                      · Waited {formatElapsedCompact(nowServing.joined_at, nowMs)}
                      {nowServing.note ? ` · Note: ${nowServing.note}` : ''}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="font-display text-[24px] font-bold text-[var(--text-ink)]">
                      {upNext ? 'Ready for the next guest' : 'Counter is clear'}
                    </p>
                    <p className="mt-1 text-[13px] text-[var(--text-stone)]">
                      {upNext
                        ? `${upNext.ticket_code} ${upNext.customer_name} is waiting first in line.`
                        : 'Share your counter QR or add a walk-in guest to begin.'}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busyAction || (!upNext && !nowServing)}
                    onClick={handleCallNext}
                    className="tactile-accent inline-flex items-center gap-2.5 rounded-[12px] px-5 py-3.5 text-[15px] font-bold disabled:opacity-45 cursor-pointer"
                  >
                    <span>
                      {upNext
                        ? 'Call Next Customer →'
                        : nowServing
                        ? 'Complete Current ✓'
                        : 'Call Next Customer →'}
                    </span>
                    <Keycap variant="accent">Space</Keycap>
                  </button>

                  {nowServing && (
                    <button
                      type="button"
                      onClick={() => handleSkipTicket(nowServing)}
                      className="tactile-btn rounded-[10px] px-4 py-3 text-[13px] font-semibold text-[var(--text-ink)] cursor-pointer"
                    >
                      Skip
                    </button>
                  )}
                </div>
              </div>

              <div className="my-4 perforated-line" />

              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="font-medium text-[var(--text-stone)]">
                  {upNext
                    ? `NEXT UP: ${upNext.ticket_code} ${upNext.customer_name.toUpperCase()}`
                    : 'NEXT UP: NONE IN LINE'}
                </span>
                <span className="text-[var(--text-muted)]">
                  AVG PACE: {stats.avgPaceMinutes}M / GUEST
                </span>
              </div>
            </section>

            {/* Live Waiting Line Card */}
            <section className="tactile-card overflow-hidden rounded-[16px]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-[17px] font-bold text-[var(--text-ink)]">
                    Waiting Line
                  </h2>
                  <span className="rounded-[6px] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-ink)]">
                    {String(waitingTickets.length).padStart(2, '0')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--text-mint)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--bg-mint)]" />
                  <span>SUPABASE REALTIME · {realtimeStatus}</span>
                </div>
              </div>

              {waitingTickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <p className="font-display text-[17px] font-bold text-[var(--text-ink)]">
                    Waiting line is empty
                  </p>
                  <p className="mt-1 max-w-sm text-[13px] text-[var(--text-stone)]">
                    Scan the QR code on the right with your phone, or test the instant realtime sync in a second browser tab.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <a
                      href={`/j/${business.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tactile-btn inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[13px] font-semibold text-[var(--text-ink)]"
                    >
                      <span>Open simulated customer tab</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setAddModalOpen(true)}
                      className="tactile-accent inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[13px] font-bold cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Walk-in</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {waitingTickets.map((ticket, index) => {
                    const isUpNext = index === 0;
                    const sourceLabel =
                      ticket.source === 'qr'
                        ? isUpNext
                          ? 'UP NEXT · QR'
                          : 'QR'
                        : ticket.source === 'manual'
                        ? isUpNext
                          ? 'UP NEXT · CODE'
                          : 'CODE'
                        : isUpNext
                        ? 'UP NEXT · WALK-IN'
                        : 'WALK-IN';

                    return (
                      <div
                        key={ticket.id}
                        className={`relative flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 ${
                          isUpNext
                            ? 'border-l-[3px] border-l-[var(--bg-accent)] bg-[var(--bg-upnext)] pl-[21px]'
                            : 'bg-[var(--bg-card)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-3.5">
                          <span className="w-5 font-mono text-[12px] font-medium text-[var(--text-muted)]">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-[64px] font-mono text-[14px] font-bold text-[var(--text-ink)]">
                            {ticket.ticket_code}
                          </span>
                          <div>
                            <span className="text-[14px] font-semibold text-[var(--text-ink)]">
                              {ticket.customer_name}
                            </span>
                            {ticket.note && (
                              <span className="ml-2 text-[12px] text-[var(--text-stone)]">
                                · {ticket.note}
                              </span>
                            )}
                          </div>
                          <span
                            className={`rounded-[5px] px-2 py-0.5 font-mono text-[10px] font-medium ${
                              isUpNext
                                ? 'bg-[var(--bg-accent-soft)] text-[var(--text-accent)]'
                                : 'bg-[var(--bg-inset)] text-[var(--text-stone)]'
                            }`}
                          >
                            {sourceLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[12px] text-[var(--text-stone)]">
                            {formatElapsedCompact(ticket.joined_at, nowMs)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCallSpecific(ticket)}
                            className="rounded-[8px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] transition hover:border-[var(--border-accent)] cursor-pointer"
                          >
                            Call
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSkipTicket(ticket)}
                            className="rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
                          >
                            Skip
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveTicket(ticket)}
                            aria-label={`Remove ${ticket.customer_name}`}
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-rose-soft)] hover:text-[var(--text-rose)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Rail */}
          <aside className="space-y-6">
            {/* 2x2 Queue Statistics */}
            <div className="grid grid-cols-2 gap-3">
              <div className="tactile-card rounded-[14px] p-4">
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  WAITING
                </p>
                <p className="mt-1 font-display text-[30px] font-bold leading-tight text-[var(--text-ink)]">
                  {String(stats.waitingCount).padStart(2, '0')}
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {qrCount} QR · {manualOrWalkinCount} manual
                </p>
              </div>

              <div className="tactile-card rounded-[14px] p-4">
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  EST. WAIT
                </p>
                <p className="mt-1 font-display text-[30px] font-bold leading-tight text-[var(--text-ink)]">
                  {stats.estTotalWaitMinutes}m
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  ~{stats.avgPaceMinutes}m / guest
                </p>
              </div>

              <div className="tactile-card rounded-[14px] p-4">
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  SERVED
                </p>
                <p className="mt-1 font-display text-[30px] font-bold leading-tight text-[var(--text-ink)]">
                  {String(stats.servedTodayCount).padStart(2, '0')}
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {nowServing ? '1 at counter' : 'counter ready'}
                </p>
              </div>

              <div className="tactile-card rounded-[14px] p-4">
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  AVG WAIT
                </p>
                <p className="mt-1 font-display text-[30px] font-bold leading-tight text-[var(--text-ink)]">
                  {String(stats.avgWaitMinutes).padStart(2, '0')}m
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  live rolling avg
                </p>
              </div>
            </div>

            {/* Counter QR Card */}
            <div className="tactile-card flex flex-col items-center rounded-[16px] p-5 text-center">
              <h2 className="font-display text-[16px] font-bold text-[var(--text-ink)]">
                Counter QR
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-stone)]">
                Zero-install · Manual code:{' '}
                <span className="font-mono font-bold text-[var(--text-accent)]">
                  {business.join_code}
                </span>
              </p>

              <div className="my-4">
                <QRViewfinder value={joinUrl} size={184} />
              </div>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex max-w-full items-center gap-1.5 rounded-[8px] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
              >
                <span className="truncate">/j/{business.slug}</span>
                {copied ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--text-mint)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              <Link
                href={`/kiosk/${business.slug}`}
                className="tactile-btn mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-[10px] py-2.5 text-[13px] font-semibold text-[var(--text-ink)]"
              >
                <span>Open Kiosk View</span>
                <Keycap>Q</Keycap>
              </Link>
            </div>
          </aside>
        </div>
      </main>

      {addModalOpen && (
        <AddGuestModal
          open={addModalOpen}
          businessId={business.id}
          ticketPrefix={business.ticket_prefix}
          nextTicketNumber={business.next_ticket_number}
          waitingCount={waitingTickets.length}
          onClose={() => setAddModalOpen(false)}
          onCreated={(created) => {
            setTickets((prev) => {
              if (prev.some((t) => t.id === created.id)) return prev;
              return [...prev, created].sort((a, b) => a.ticket_number - b.ticket_number);
            });
          }}
        />
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Printer } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { computeQueueStats } from '@/lib/queue';
import type { Business, Ticket } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { Keycap } from '@/components/ui/Keycap';
import { LivePill } from '@/components/ui/LivePill';
import { QRViewfinder } from '@/components/ui/QRViewfinder';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';

interface KioskClientProps {
  slug: string;
  initialBusiness?: Business | null;
  initialTickets?: Ticket[];
}

export function KioskClient({
  slug,
  initialBusiness,
  initialTickets,
}: KioskClientProps) {
  const router = useRouter();
  const hasInitialData = initialBusiness !== undefined;
  const [business, setBusiness] = useState<Business | null>(initialBusiness ?? null);
  const [tickets, setTickets] = useState<Ticket[]>(initialTickets ?? []);
  const [loading, setLoading] = useState(!hasInitialData);

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => 'https://queuelet.app'
  );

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
      const { data: biz } = await supabase
        .from('queuelet_businesses')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (!biz) {
        if (!cancelled) setLoading(false);
        return;
      }
      const typedBiz = biz as Business;
      if (!cancelled) setBusiness(typedBiz);

      const { data: tix } = await supabase
        .from('queuelet_tickets')
        .select('*')
        .eq('business_id', typedBiz.id);
      if (!cancelled) {
        setTickets((tix as Ticket[]) ?? []);
        setLoading(false);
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
      .channel(`kiosk-${business.id}`)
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        router.push(`/dashboard/${slug}`);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router, slug]);

  const stats = useMemo(() => computeQueueStats(tickets), [tickets]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-paper)] px-4">
        <div className="tactile-card w-full max-w-[500px] overflow-hidden rounded-[8px] p-8">
          <div className="skeleton-bar mx-auto h-5 w-32" />
          <div className="skeleton-bar mx-auto mt-4 h-8 w-56" />
          <div className="skeleton-bar mx-auto my-7 h-56 w-56" />
          <div className="skeleton-bar mx-auto h-4 w-48" />
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-paper)]">
        <div className="tactile-card rounded-[6px] px-6 py-4 font-mono text-[12px] uppercase tracking-wider text-[var(--text-stone)]">
          Queue not found.
        </div>
      </div>
    );
  }

  const joinUrl = `${origin}/j/${business.slug}`;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
      {/* Precision Top Bar */}
      <header className="no-print border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3 sm:px-10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <LogoMark size={28} />
            <span className="font-display text-[17px] font-bold text-[var(--text-ink)]">
              Queuelet
            </span>
            <span className="h-4 w-[1px] bg-[var(--border-tactile)]" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-stone)]">
              Counter Kiosk
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => window.print()}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Standee</span>
            </button>
            <Link
              href={`/dashboard/${business.slug}`}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)]"
            >
              <span>Exit</span>
              <Keycap>Esc</Keycap>
            </Link>
          </div>
        </div>
      </header>

      {/* Centered Braun Display Unit */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8">
        <div className="print-card tactile-card w-full max-w-[500px] overflow-hidden rounded-[8px]">
          <div className="h-3 w-full border-b border-[var(--border-hairline)] braun-grille opacity-75" />

          <div className="flex flex-col items-center px-8 pb-8 pt-8 text-center sm:px-10">
            <LivePill
              label={business.is_paused ? 'Paused' : 'Open · No App Required'}
              tone={business.is_paused ? 'amber' : 'mint'}
            />

            <h1 className="mt-4 font-display text-[30px] font-bold leading-tight text-[var(--text-ink)]">
              {business.name}
            </h1>
            <p className="mt-1 text-[14px] text-[var(--text-stone)]">
              Scan with your phone camera to join the digital line
            </p>

            <div className="my-7">
              <QRViewfinder value={joinUrl} size={250} />
            </div>

            <div className="mb-5 w-full perforated-line" />

            <p className="font-mono text-[11px] font-bold uppercase tracking-wider tabular-nums text-[var(--text-stone)]">
              {String(stats.waitingCount).padStart(2, '0')} Waiting &nbsp;·&nbsp; ~
              {stats.estTotalWaitMinutes}m Wait &nbsp;·&nbsp; Code:{' '}
              <span className="text-[var(--text-accent)]">{business.join_code}</span>
            </p>
          </div>
        </div>

        <MadeInPakistanFooter compact />
      </main>
    </div>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pause,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import {
  computeQueueStats,
  formatElapsedCompact,
  parsePartyNote,
} from '@/lib/queue';
import { playDeskCallBeep, playNewGuestPop, unlockAudio } from '@/lib/sound';
import type { Business, Ticket, TicketStatus } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LivePill } from '@/components/ui/LivePill';
import { Keycap } from '@/components/ui/Keycap';
import { QRViewfinder } from '@/components/ui/QRViewfinder';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';
import { AddGuestModal } from '@/components/dashboard/AddGuestModal';
import { DemoGuideStrip } from '@/components/dashboard/DemoGuideStrip';
import { ServingTimer } from '@/components/dashboard/ServingTimer';
import { AccessKeyBanner } from '@/components/dashboard/AccessKeyBanner';

type ListTab = 'waiting' | 'served' | 'inactive';

interface UndoAction {
  ticketId: string;
  label: string;
  previousStatus: TicketStatus;
  previousCalledAt: string | null;
  previousCompletedAt: string | null;
}

interface DashboardClientProps {
  slug: string;
  initialBusiness?: Business | null;
  initialTickets?: Ticket[];
}

export function DashboardClient({
  slug,
  initialBusiness,
  initialTickets,
}: DashboardClientProps) {
  const router = useRouter();
  const hasInitialData = initialBusiness !== undefined;
  const [business, setBusiness] = useState<Business | null>(initialBusiness ?? null);
  const [tickets, setTickets] = useState<Ticket[]>(initialTickets ?? []);
  const [loading, setLoading] = useState(!hasInitialData);
  const [error, setError] = useState<string | null>(() => {
    if (!hasInitialData) return null;
    if (!hasSupabaseEnv()) return 'Missing Supabase environment variables.';
    if (initialBusiness === null) return `Queue "${slug}" was not found.`;
    return null;
  });
  const [realtimeStatus, setRealtimeStatus] = useState<'SYNCED' | 'CONNECTING'>('CONNECTING');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [sharedLink, setSharedLink] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [acknowledgedTicketId, setAcknowledgedTicketId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(true);
  const [keyBannerOverride, setKeyBannerOverride] = useState<boolean | null>(null);
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const [activeTab, setActiveTab] = useState<ListTab>('waiting');
  const [searchQuery, setSearchQuery] = useState('');
  const [undoToast, setUndoToast] = useState<UndoAction | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => 'https://queuelet.app'
  );

  const savedPin = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(`queuelet-pin:${slug}`);
      } catch {
        return null;
      }
    },
    () => null
  );

  const savedKeyAck = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(`queuelet-key-saved:${slug}`);
      } catch {
        return null;
      }
    },
    () => '1'
  );

  const showKeyBanner = Boolean(
    business?.desk_pin && (keyBannerOverride ?? savedKeyAck !== '1')
  );

  const isLocked = Boolean(business?.desk_pin && (unlockedPin ?? savedPin) !== business.desk_pin);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!undoToast) return;
    const t = setTimeout(() => setUndoToast(null), 5000);
    return () => clearTimeout(t);
  }, [undoToast]);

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
  }, [hasInitialData, slug]);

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
              if (soundEnabledRef.current && inserted.source !== 'walk-in') {
                playNewGuestPop();
              }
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
      .on('broadcast', { event: 'guest_on_the_way' }, ({ payload }) => {
        const tid = (payload as { ticketId?: string } | null)?.ticketId;
        if (tid) setAcknowledgedTicketId(tid);
      })
      .subscribe((status) => {
        setRealtimeStatus(status === 'SUBSCRIBED' ? 'SYNCED' : 'CONNECTING');
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [business?.id]);

  useEffect(() => {
    if (!business?.id || !hasSupabaseEnv()) return;
    const bizId = business.id;
    const supabase = getSupabaseClient();

    async function resync() {
      if (document.visibilityState !== 'visible') return;
      const [{ data: biz }, { data: tix }] = await Promise.all([
        supabase.from('queuelet_businesses').select('*').eq('id', bizId).maybeSingle(),
        supabase
          .from('queuelet_tickets')
          .select('*')
          .eq('business_id', bizId)
          .order('ticket_number', { ascending: true }),
      ]);
      if (biz) setBusiness(biz as Business);
      if (tix) setTickets(tix as Ticket[]);
    }

    const handleVisibility = () => {
      void resync();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [business?.id]);

  const waitingTickets = useMemo(
    () => tickets.filter((t) => t.status === 'waiting'),
    [tickets]
  );

  const servedTickets = useMemo(
    () => tickets.filter((t) => t.status === 'served').slice().reverse(),
    [tickets]
  );

  const inactiveTickets = useMemo(
    () => tickets.filter((t) => t.status === 'skipped' || t.status === 'left').slice().reverse(),
    [tickets]
  );

  const nowServing = useMemo(() => {
    const called = tickets.filter((t) => t.status === 'called');
    if (called.length === 0) return null;
    return called[called.length - 1];
  }, [tickets]);

  const stats = useMemo(() => computeQueueStats(tickets, nowMs), [tickets, nowMs]);

  const qrCount = useMemo(
    () => waitingTickets.filter((t) => t.source === 'qr').length,
    [waitingTickets]
  );
  const manualOrWalkinCount = waitingTickets.length - qrCount;

  const filteredRows = useMemo(() => {
    const base =
      activeTab === 'waiting'
        ? waitingTickets
        : activeTab === 'served'
        ? servedTickets
        : inactiveTickets;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.customer_name.toLowerCase().includes(q) ||
        t.ticket_code.toLowerCase().includes(q) ||
        (t.note?.toLowerCase().includes(q) ?? false)
    );
  }, [activeTab, inactiveTickets, searchQuery, servedTickets, waitingTickets]);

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

    unlockAudio();
    if (soundEnabledRef.current) {
      void playDeskCallBeep();
    }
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

  const handleCompleteCurrent = useCallback(async () => {
    if (!nowServing || busyAction) return;
    setBusyAction(true);
    const nowIso = new Date().toISOString();
    const snapshot: UndoAction = {
      ticketId: nowServing.id,
      label: `${nowServing.ticket_code} ${nowServing.customer_name} marked served`,
      previousStatus: nowServing.status,
      previousCalledAt: nowServing.called_at,
      previousCompletedAt: nowServing.completed_at,
    };

    try {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === nowServing.id ? { ...t, status: 'served', completed_at: nowIso } : t
        )
      );
      setUndoToast(snapshot);
      const supabase = getSupabaseClient();
      await supabase
        .from('queuelet_tickets')
        .update({ status: 'served', completed_at: nowIso })
        .eq('id', nowServing.id);
    } finally {
      setBusyAction(false);
    }
  }, [busyAction, nowServing]);

  const handleRecallCurrent = useCallback(async () => {
    if (!nowServing || busyAction) return;
    unlockAudio();
    if (soundEnabledRef.current) {
      void playDeskCallBeep();
    }
    setAcknowledgedTicketId(null);
    setBusyAction(true);
    const nowIso = new Date().toISOString();
    try {
      setTickets((prev) =>
        prev.map((t) => (t.id === nowServing.id ? { ...t, called_at: nowIso } : t))
      );
      const supabase = getSupabaseClient();
      await supabase
        .from('queuelet_tickets')
        .update({ called_at: nowIso })
        .eq('id', nowServing.id);
    } finally {
      setBusyAction(false);
    }
  }, [busyAction, nowServing]);

  const handleCallSpecific = useCallback(
    async (ticket: Ticket) => {
      if (busyAction) return;
      unlockAudio();
      if (soundEnabledRef.current) {
        void playDeskCallBeep();
      }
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
    setUndoToast({
      ticketId: ticket.id,
      label: `${ticket.ticket_code} ${ticket.customer_name} skipped`,
      previousStatus: ticket.status,
      previousCalledAt: ticket.called_at,
      previousCompletedAt: ticket.completed_at,
    });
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

  const handleRequeueTicket = useCallback(async (ticket: Ticket) => {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? { ...t, status: 'waiting', called_at: null, completed_at: null }
          : t
      )
    );
    const supabase = getSupabaseClient();
    await supabase
      .from('queuelet_tickets')
      .update({ status: 'waiting', called_at: null, completed_at: null })
      .eq('id', ticket.id);
  }, []);

  const handleUndoToast = useCallback(async () => {
    if (!undoToast) return;
    const action = undoToast;
    setUndoToast(null);
    setTickets((prev) =>
      prev.map((t) =>
        t.id === action.ticketId
          ? {
              ...t,
              status: action.previousStatus,
              called_at: action.previousCalledAt,
              completed_at: action.previousCompletedAt,
            }
          : t
      )
    );
    const supabase = getSupabaseClient();
    await supabase
      .from('queuelet_tickets')
      .update({
        status: action.previousStatus,
        called_at: action.previousCalledAt,
        completed_at: action.previousCompletedAt,
      })
      .eq('id', action.ticketId);
  }, [undoToast]);

  const handleMoveWaiting = useCallback(
    async (index: number, direction: 'up' | 'down') => {
      const targetIdx = direction === 'up' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= waitingTickets.length) return;

      const current = waitingTickets[index];
      const adjacent = waitingTickets[targetIdx];
      const numA = current.ticket_number;
      const numB = adjacent.ticket_number;

      setTickets((prev) =>
        prev
          .map((t) => {
            if (t.id === current.id) return { ...t, ticket_number: numB };
            if (t.id === adjacent.id) return { ...t, ticket_number: numA };
            return t;
          })
          .sort((a, b) => a.ticket_number - b.ticket_number)
      );

      const supabase = getSupabaseClient();
      await Promise.all([
        supabase.from('queuelet_tickets').update({ ticket_number: numB }).eq('id', current.id),
        supabase.from('queuelet_tickets').update({ ticket_number: numA }).eq('id', adjacent.id),
      ]);
    },
    [waitingTickets]
  );

  const handleRemoveTicket = useCallback(async (ticket: Ticket) => {
    setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
    const supabase = getSupabaseClient();
    await supabase.from('queuelet_tickets').delete().eq('id', ticket.id);
  }, []);

  const handleSeedDemoGuests = useCallback(async () => {
    if (!business || seedingDemo) return;
    setSeedingDemo(true);
    try {
      const supabase = getSupabaseClient();
      const samples = [
        { p_customer_name: 'Bilal Ahmed', p_note: '3-5 people · Karak Chai', p_source: 'qr' as const },
        { p_customer_name: 'Ayesha Siddiqui', p_note: '2 people · Window table', p_source: 'manual' as const },
        { p_customer_name: 'Hamza Tariq', p_note: 'Solo (1)', p_source: 'walk-in' as const },
      ];
      const inserted: Ticket[] = [];
      for (const sample of samples) {
        const { data } = await supabase.rpc('create_queuelet_ticket', {
          p_business_id: business.id,
          p_customer_name: sample.p_customer_name,
          p_note: sample.p_note,
          p_source: sample.p_source,
        });
        if (data) {
          inserted.push(data as Ticket);
        }
      }
      if (inserted.length > 0) {
        setTickets((prev) => {
          const merged = [...prev];
          for (const row of inserted) {
            if (!merged.some((t) => t.id === row.id)) merged.push(row);
          }
          return merged.sort((a, b) => a.ticket_number - b.ticket_number);
        });
      }
    } finally {
      setSeedingDemo(false);
    }
  }, [business, seedingDemo]);

  // Keyboard shortcuts (Space, P, Q, N)
  useEffect(() => {
    if (!business || isLocked) return;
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
  }, [addModalOpen, business, handleCallNext, handleTogglePause, isLocked, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3 sm:px-10">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between">
            <div className="skeleton-bar h-7 w-44" />
            <div className="skeleton-bar h-8 w-52" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1360px] flex-1 space-y-6 px-5 py-6 sm:px-10">
          <div className="tactile-card grid grid-cols-2 gap-4 rounded-[6px] p-5 lg:grid-cols-4">
            <div className="skeleton-bar h-16" />
            <div className="skeleton-bar h-16" />
            <div className="skeleton-bar h-16" />
            <div className="skeleton-bar h-16" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-6">
              <div className="tactile-card h-36 rounded-[6px] p-6">
                <div className="skeleton-bar h-full w-full" />
              </div>
              <div className="tactile-card h-64 rounded-[6px] p-6">
                <div className="skeleton-bar h-full w-full" />
              </div>
            </div>
            <div className="tactile-card h-80 rounded-[6px] p-5">
              <div className="skeleton-bar h-full w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-paper)] px-4">
        <div className="tactile-card max-w-md rounded-[6px] p-6 text-center">
          <h1 className="font-display text-[20px] font-bold text-[var(--text-ink)]">
            Queue unavailable
          </h1>
          <p className="mt-2 text-[13px] text-[var(--text-stone)]">
            {error ?? 'Could not find this workspace.'}
          </p>
          <Link
            href="/"
            className="tactile-accent mt-5 inline-flex items-center justify-center rounded-[4px] px-5 py-2.5 text-[13px] font-bold uppercase tracking-wide"
          >
            Create a new queue →
          </Link>
        </div>
      </div>
    );
  }

  function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!business?.desk_pin) return;
    const cleaned = pinEntry.trim();
    if (cleaned !== business.desk_pin) {
      setPinError('Incorrect 4-digit Counter PIN.');
      return;
    }
    try {
      localStorage.setItem(`queuelet-pin:${business.slug}`, cleaned);
    } catch {
      // Ignore storage errors
    }
    setPinError(null);
    setPinEntry('');
    setUnlockedPin(cleaned);
  }

  function handleLockCounter() {
    if (!business) return;
    try {
      localStorage.removeItem(`queuelet-pin:${business.slug}`);
    } catch {
      // Ignore storage errors
    }
    setUnlockedPin('');
    setPinEntry('');
    setPinError(null);
  }

  function handleDismissKeyBanner() {
    if (!business) return;
    try {
      localStorage.setItem(`queuelet-key-saved:${business.slug}`, '1');
    } catch {
      // Ignore storage errors
    }
    setKeyBannerOverride(false);
  }

  if (isLocked) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
        <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3 sm:px-10">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <LogoMark size={28} />
              <span className="font-display text-[17px] font-bold tracking-tight text-[var(--text-ink)]">
                Queuelet
              </span>
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-10">
          <div className="tactile-card w-full max-w-[400px] overflow-hidden rounded-[6px]">
            <div className="h-2.5 w-full border-b border-[var(--border-hairline)] braun-grille opacity-70" />
            <div className="p-6 sm:p-7">
              <div className="flex items-center gap-2 text-[var(--text-accent)]">
                <Lock className="h-4 w-4" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
                  Staff Desk Protected
                </span>
              </div>
              <h1 className="mt-2 font-display text-[22px] font-bold text-[var(--text-ink)]">
                {business.name}
              </h1>
              <p className="mt-1 text-[13px] text-[var(--text-stone)]">
                Enter the 4-digit Counter PIN to manage this queue.
              </p>

              <form onSubmit={handleUnlockSubmit} className="mt-5 space-y-4">
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={4}
                  value={pinEntry}
                  onChange={(e) => {
                    setPinEntry(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                    if (pinError) setPinError(null);
                  }}
                  placeholder="••••"
                  className="h-12 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-4 text-center font-mono text-[22px] font-bold tracking-[0.35em] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                />

                {pinError && (
                  <div className="rounded-[4px] border border-[var(--text-rose)]/30 bg-[var(--bg-rose-soft)] px-3 py-2 text-[12px] text-[var(--text-rose)]">
                    {pinError}
                  </div>
                )}

                <button
                  type="submit"
                  className="tactile-accent h-11 w-full rounded-[4px] text-[13px] font-bold uppercase tracking-wide cursor-pointer"
                >
                  Unlock Counter Desk
                </button>
              </form>

              <div className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-center">
                <Link
                  href={`/j/${business.slug}`}
                  className="font-mono text-[11px] font-semibold text-[var(--text-stone)] hover:text-[var(--text-accent)]"
                >
                  Looking to join the line as a guest? Open /j/{business.slug} →
                </Link>
              </div>
            </div>
          </div>
        </main>

        <MadeInPakistanFooter />
      </div>
    );
  }

  const joinUrl = `${origin}/j/${business.slug}`;
  const upNext = waitingTickets[0] ?? null;
  const canReorder = activeTab === 'waiting' && searchQuery.trim().length === 0;
  const nowServingNote = nowServing ? parsePartyNote(nowServing.note) : null;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleCopyCode() {
    if (!business) return;
    try {
      await navigator.clipboard.writeText(business.join_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleShareQueue() {
    if (!business) return;
    const shareText = `Join the live queue at ${business.name} (no app needed) or enter code ${business.join_code}:`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${business.name}, Live Queue`,
          text: shareText,
          url: joinUrl,
        });
        return;
      } catch {
        // Fall through to clipboard fallback if cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${joinUrl}`);
      setSharedLink(true);
      setTimeout(() => setSharedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
      {/* Precision 2-Zone Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3 sm:px-10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3.5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <LogoMark size={28} />
              <span className="font-display text-[17px] font-bold tracking-tight text-[var(--text-ink)]">
                Queuelet
              </span>
            </Link>

            <span className="hidden h-5 w-[1px] bg-[var(--border-tactile)] sm:inline-block" />

            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-[15px] font-bold leading-tight text-[var(--text-ink)]">
                  {business.name}
                </h1>
                <LivePill
                  label={business.is_paused ? 'Paused' : 'Open'}
                  tone={business.is_paused ? 'amber' : 'mint'}
                />
                {realtimeStatus !== 'SYNCED' && (
                  <LivePill label="Reconnecting" tone="amber" />
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-stone)]">
                <span>{business.category}</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  title="Copy manual join code"
                  className="inline-flex items-center gap-1 font-bold text-[var(--text-ink)] hover:text-[var(--text-accent)] cursor-pointer"
                >
                  <span>Code: {business.join_code}</span>
                  {copiedCode ? (
                    <Check className="h-3 w-3 text-[var(--text-mint)]" />
                  ) : (
                    <Copy className="h-3 w-3 text-[var(--text-muted)]" />
                  )}
                </button>
                {business.desk_pin && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      title={showPin ? 'Hide counter PIN' : 'Show counter PIN'}
                      className="inline-flex items-center gap-1 font-bold text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
                    >
                      <span>PIN: {showPin ? business.desk_pin : '••••'}</span>
                      {showPin ? (
                        <EyeOff className="h-3 w-3" />
                      ) : (
                        <Eye className="h-3 w-3" />
                      )}
                    </button>
                    {!showKeyBanner && (
                      <>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => setKeyBannerOverride(true)}
                          title="Copy or download your counter code & PIN"
                          className="inline-flex items-center gap-1 font-bold text-[var(--text-accent)] hover:underline cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>Save Key</span>
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!showGuide && (
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5 text-[var(--text-accent)]" />
                <span>Demo Guide</span>
              </button>
            )}

            <ThemeToggle />

            {business.desk_pin && (
              <button
                type="button"
                onClick={handleLockCounter}
                title="Lock counter desk"
                aria-label="Lock counter desk"
                className="tactile-btn inline-flex h-[32px] w-[32px] items-center justify-center rounded-[4px] text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
              >
                <Lock className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                unlockAudio();
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) {
                  void playDeskCallBeep();
                }
              }}
              title={soundEnabled ? 'Mute desk sound' : 'Enable desk sound'}
              aria-label={soundEnabled ? 'Mute desk sound' : 'Enable desk sound'}
              className="tactile-btn inline-flex h-[32px] w-[32px] items-center justify-center rounded-[4px] text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <Link
              href={`/kiosk/${business.slug}`}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Kiosk</span>
              <Keycap>Q</Keycap>
            </Link>

            <button
              type="button"
              onClick={handleTogglePause}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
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

            <span className="hidden h-5 w-[1px] bg-[var(--border-hairline)] sm:inline-block" />

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--bg-ink)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-inverse)] shadow-[var(--shadow-tactile)] transition active:translate-y-[1px] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Walk-in</span>
              <Keycap variant="dark">N</Keycap>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-5 py-6 sm:px-10">
        {showKeyBanner && business.desk_pin && (
          <AccessKeyBanner
            businessName={business.name}
            slug={business.slug}
            joinCode={business.join_code}
            deskPin={business.desk_pin}
            origin={origin}
            onDismiss={handleDismissKeyBanner}
          />
        )}

        {business.is_paused && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--border-amber)] bg-[var(--bg-amber-soft)] px-4 py-2.5 text-[var(--text-amber)]">
            <div className="flex items-center gap-2 text-[13px] font-medium">
              <span className="h-2 w-2 rounded-full bg-[var(--border-amber)]" />
              <span>
                Queue paused. New QR and code check-ins are temporarily held.
              </span>
            </div>
            <button
              type="button"
              onClick={handleTogglePause}
              className="rounded-[4px] border border-[var(--border-amber)] bg-[var(--bg-card)] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-ink)] cursor-pointer"
            >
              Resume
            </button>
          </div>
        )}

        {showGuide && (
          <DemoGuideStrip
            hasGuests={tickets.length > 0}
            hasCalled={tickets.some((t) => t.status === 'called' || t.status === 'served')}
            hasAcknowledged={acknowledgedTicketId !== null}
            onDismiss={() => setShowGuide(false)}
          />
        )}

        {/* Braun Instrument Strip: 4-Column Hairline Grid */}
        <section
          aria-label="Queue telemetry"
          className="tactile-card mb-6 grid grid-cols-2 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[6px] lg:grid-cols-4 lg:divide-x lg:divide-y-0"
        >
          <div className="p-4 sm:px-5">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Waiting Now
            </p>
            <p className="mt-1.5 font-mono text-[30px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
              {String(stats.waitingCount).padStart(2, '0')}
            </p>
            <p className="mt-2 text-[12px] text-[var(--text-stone)]">
              {stats.waitingCount > 0 ? (
                <>
                  Longest wait:{' '}
                  <span
                    className={`font-mono font-bold ${
                      stats.longestWaitingMinutes >= 20
                        ? 'text-[var(--text-rose)]'
                        : stats.longestWaitingMinutes >= 10
                        ? 'text-[var(--text-amber)]'
                        : 'text-[var(--text-ink)]'
                    }`}
                  >
                    {stats.longestWaitingMinutes}m
                  </span>
                </>
              ) : (
                'Line is clear'
              )}
            </p>
          </div>

          <div className="border-l border-[var(--border-hairline)] p-4 sm:px-5 lg:border-l-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Est. Wait (Back)
            </p>
            <p className="mt-1.5 font-mono text-[30px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
              {stats.estTotalWaitMinutes}m
            </p>
            <p className="mt-2 text-[12px] text-[var(--text-stone)]">
              Pace: <span className="font-mono font-bold">~{stats.avgPaceMinutes}m</span> / guest
            </p>
          </div>

          <div className="p-4 sm:px-5">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Served Today
            </p>
            <p className="mt-1.5 font-mono text-[30px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
              {String(stats.servedTodayCount).padStart(2, '0')}
            </p>
            <p className="mt-2 text-[12px] text-[var(--text-stone)]">
              {stats.skippedOrLeftCount} skipped/left · {qrCount} QR / {manualOrWalkinCount} manual
            </p>
          </div>

          <div className="border-l border-[var(--border-hairline)] p-4 sm:px-5 lg:border-l-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Avg. Wait
            </p>
            <p className="mt-1.5 font-mono text-[30px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
              {String(stats.avgWaitMinutes).padStart(2, '0')}m
            </p>
            <p className="mt-2 text-[12px] text-[var(--text-stone)]">
              Peak today: <span className="font-mono font-bold">{stats.peakWaitMinutes}m</span>
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          {/* Left Column */}
          <div className="space-y-6">
            {/* Now Serving Faceplate */}
            <section
              aria-live="polite"
              className="tactile-card overflow-hidden rounded-[6px] px-6 pb-4 pt-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-accent)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--bg-accent)]" />
                    Now Serving
                  </span>
                  {nowServing && acknowledgedTicketId === nowServing.id && (
                    <span className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--border-mint)] bg-[var(--bg-mint-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-mint)]">
                      On the way ✓
                    </span>
                  )}
                </div>

                {/* Recessed LCD Timer Well */}
                <ServingTimer calledAt={nowServing?.called_at ?? null} />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-5">
                {nowServing ? (
                  <div>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="font-mono text-[38px] font-bold leading-none tabular-nums text-[var(--text-ink)]">
                        {nowServing.ticket_code}
                      </span>
                      <span className="font-display text-[24px] font-bold leading-tight text-[var(--text-ink)]">
                        {nowServing.customer_name}
                      </span>
                      {nowServingNote?.partyLabel && (
                        <span className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-ink)]">
                          <Users className="h-3 w-3 text-[var(--text-stone)]" />
                          {nowServingNote.partyLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[13px] text-[var(--text-stone)]">
                      {nowServing.source === 'qr'
                        ? 'QR Scan'
                        : nowServing.source === 'manual'
                        ? 'Manual Code'
                        : 'Walk-in'}
                      {' · '}Waited {formatElapsedCompact(nowServing.joined_at, nowMs)}
                      {nowServingNote?.extraNote ? ` · ${nowServingNote.extraNote}` : ''}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="font-display text-[22px] font-bold text-[var(--text-ink)]">
                      {upNext ? 'Ready for next guest' : 'Counter is clear'}
                    </p>
                    <p className="mt-1 text-[13px] text-[var(--text-stone)]">
                      {upNext
                        ? `${upNext.ticket_code} ${upNext.customer_name} is first in line.`
                        : 'Share your counter QR or add a walk-in guest.'}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction || (!upNext && !nowServing)}
                    onClick={handleCallNext}
                    className="tactile-accent inline-flex items-center gap-2 rounded-[4px] px-4 py-2.5 text-[13px] font-bold uppercase tracking-wide disabled:opacity-45 cursor-pointer"
                  >
                    <span>
                      {upNext
                        ? 'Call Next →'
                        : nowServing
                        ? 'Complete ✓'
                        : 'Call Next →'}
                    </span>
                    <Keycap variant="accent">Space</Keycap>
                  </button>

                  {nowServing && upNext && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleCompleteCurrent}
                      title="Mark current guest served without calling next"
                      className="tactile-btn inline-flex items-center gap-1 rounded-[4px] px-3 py-2 text-[12px] font-semibold text-[var(--text-mint)] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Done</span>
                    </button>
                  )}

                  {nowServing && (
                    <>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleRecallCurrent}
                        title="Re-ping customer's phone"
                        className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-3 py-2 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>Recall</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleSkipTicket(nowServing)}
                        className="tactile-btn rounded-[4px] px-3 py-2 text-[12px] font-semibold text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
                      >
                        Skip
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="my-4 perforated-line" />

              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                <span className="font-bold text-[var(--text-stone)]">
                  {upNext
                    ? `Next: ${upNext.ticket_code} ${upNext.customer_name}`
                    : 'Next: None in line'}
                </span>
                <span className="text-[var(--text-muted)]">
                  Pace: {stats.avgPaceMinutes}m / guest
                </span>
              </div>
            </section>

            {/* Granular Queue List */}
            <section className="tactile-card overflow-hidden rounded-[6px]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3">
                <div className="inline-flex items-center gap-0.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('waiting')}
                    className={`rounded-[3px] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition cursor-pointer ${
                      activeTab === 'waiting'
                        ? 'bg-[var(--bg-card)] text-[var(--text-ink)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    Waiting ({waitingTickets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('served')}
                    className={`rounded-[3px] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition cursor-pointer ${
                      activeTab === 'served'
                        ? 'bg-[var(--bg-card)] text-[var(--text-ink)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    Served ({servedTickets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('inactive')}
                    className={`rounded-[3px] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition cursor-pointer ${
                      activeTab === 'inactive'
                        ? 'bg-[var(--bg-card)] text-[var(--text-ink)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    Skipped / Left ({inactiveTickets.length})
                  </button>
                </div>

                {tickets.length > 0 && (
                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter name or #ticket…"
                      className="h-8 w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-paper)] pl-8 pr-3 text-[12px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {filteredRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  {searchQuery.trim() ? (
                    <>
                      <p className="font-display text-[15px] font-bold text-[var(--text-ink)]">
                        No matching guests
                      </p>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="mt-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-accent)] hover:underline cursor-pointer"
                      >
                        Clear filter
                      </button>
                    </>
                  ) : activeTab === 'waiting' ? (
                    <>
                      <p className="font-display text-[16px] font-bold text-[var(--text-ink)]">
                        Waiting line is empty
                      </p>
                      <p className="mt-1 max-w-sm text-[13px] text-[var(--text-stone)]">
                        Scan the counter QR with your phone, or open a customer tab on this laptop to test live sync.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                        <a
                          href={`/j/${business.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-4 py-2 text-[12px] font-semibold text-[var(--text-ink)]"
                        >
                          <span>Open customer tab</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        {tickets.length === 0 && (
                          <button
                            type="button"
                            disabled={seedingDemo}
                            onClick={handleSeedDemoGuests}
                            className="tactile-btn inline-flex items-center gap-1.5 rounded-[4px] px-4 py-2 text-[12px] font-semibold text-[var(--text-ink)] disabled:opacity-50 cursor-pointer"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[var(--text-accent)]" />
                            <span>{seedingDemo ? 'Loading…' : 'Load 3 Demo Guests'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setAddModalOpen(true)}
                          className="tactile-accent inline-flex items-center gap-1.5 rounded-[4px] px-4 py-2 text-[12px] font-bold uppercase tracking-wide cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Walk-in</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-[13px] text-[var(--text-stone)]">
                      {activeTab === 'served'
                        ? 'No guests marked served yet.'
                        : 'No skipped or cancelled guests.'}
                    </p>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {filteredRows.map((ticket, index) => {
                    const isUpNext = activeTab === 'waiting' && index === 0 && !searchQuery.trim();
                    const parsed = parsePartyNote(ticket.note);
                    const waitMins = Math.max(
                      0,
                      Math.floor((nowMs - Date.parse(ticket.joined_at)) / 60000)
                    );
                    const heatClass =
                      waitMins >= 20
                        ? 'bg-[var(--bg-rose-soft)] text-[var(--text-rose)]'
                        : waitMins >= 10
                        ? 'bg-[var(--bg-amber-soft)] text-[var(--text-amber)]'
                        : 'bg-[var(--bg-inset)] text-[var(--text-stone)]';

                    const sourceLabel =
                      ticket.source === 'qr'
                        ? 'QR'
                        : ticket.source === 'manual'
                        ? 'CODE'
                        : 'WALK-IN';

                    return (
                      <div
                        key={ticket.id}
                        className={`relative flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${
                          isUpNext
                            ? 'border-l-[3px] border-l-[var(--bg-accent)] bg-[var(--bg-upnext)] pl-[17px]'
                            : 'bg-[var(--bg-card)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          {activeTab === 'waiting' && (
                            <span className="w-5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                              {String(index + 1).padStart(2, '0')}
                            </span>
                          )}
                          <span className="min-w-[62px] font-mono text-[14px] font-bold tabular-nums text-[var(--text-ink)]">
                            {ticket.ticket_code}
                          </span>
                          <span className="text-[14px] font-semibold text-[var(--text-ink)]">
                            {ticket.customer_name}
                          </span>
                          {parsed.partyLabel && (
                            <span className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-ink)]">
                              <Users className="h-2.5 w-2.5 text-[var(--text-stone)]" />
                              {parsed.partyLabel}
                            </span>
                          )}
                          {parsed.extraNote && (
                            <span className="text-[12px] text-[var(--text-stone)]">
                              · {parsed.extraNote}
                            </span>
                          )}
                          <span
                            className={`rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              isUpNext
                                ? 'bg-[var(--bg-accent-soft)] text-[var(--text-accent)]'
                                : 'bg-[var(--bg-inset)] text-[var(--text-stone)]'
                            }`}
                          >
                            {isUpNext ? `Next · ${sourceLabel}` : sourceLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {activeTab === 'waiting' ? (
                            <>
                              <span
                                className={`rounded-[3px] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${heatClass}`}
                              >
                                {formatElapsedCompact(ticket.joined_at, nowMs)}
                              </span>

                              {canReorder && (
                                <div className="inline-flex items-center rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-paper)]">
                                  <button
                                    type="button"
                                    disabled={index === 0}
                                    onClick={() => handleMoveWaiting(index, 'up')}
                                    title="Move up"
                                    aria-label={`Move ${ticket.customer_name} up`}
                                    className="p-1 text-[var(--text-stone)] hover:text-[var(--text-ink)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={index === waitingTickets.length - 1}
                                    onClick={() => handleMoveWaiting(index, 'down')}
                                    title="Move down"
                                    aria-label={`Move ${ticket.customer_name} down`}
                                    className="border-l border-[var(--border-hairline)] p-1 text-[var(--text-stone)] hover:text-[var(--text-ink)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => handleCallSpecific(ticket)}
                                className="rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-2.5 py-1 text-[12px] font-semibold text-[var(--text-ink)] transition hover:border-[var(--border-accent)] cursor-pointer"
                              >
                                Call
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSkipTicket(ticket)}
                                className="rounded-[4px] px-2 py-1 text-[12px] font-medium text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
                              >
                                Skip
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveTicket(ticket)}
                                aria-label={`Remove ${ticket.customer_name}`}
                                className="rounded-[4px] p-1 text-[var(--text-muted)] hover:bg-[var(--bg-rose-soft)] hover:text-[var(--text-rose)] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : activeTab === 'served' ? (
                            <span className="font-mono text-[10px] font-bold uppercase text-[var(--text-mint)]">
                              Served
                            </span>
                          ) : (
                            <>
                              <span className="font-mono text-[10px] font-bold uppercase text-[var(--text-muted)]">
                                {ticket.status}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRequeueTicket(ticket)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-2.5 py-1 text-[12px] font-semibold text-[var(--text-ink)] hover:border-[var(--border-accent)] cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Re-queue</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Rail: Counter QR */}
          <aside className="space-y-5">
            <div className="tactile-card overflow-hidden rounded-[6px]">
              <div className="h-2 w-full border-b border-[var(--border-hairline)] braun-grille opacity-70" />
              <div className="flex flex-col items-center p-5 text-center">
                <h2 className="font-display text-[15px] font-bold uppercase tracking-wide text-[var(--text-ink)]">
                  Counter QR
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--text-stone)]">
                  Code:{' '}
                  <span className="font-mono font-bold text-[var(--text-accent)]">
                    {business.join_code}
                  </span>
                </p>

                <div className="my-4">
                  <QRViewfinder value={joinUrl} size={180} />
                </div>

                <div className="flex w-full items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
                  >
                    <span className="truncate">/j/{business.slug}</span>
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--text-mint)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleShareQueue}
                    title="Share queue invite"
                    className="tactile-btn inline-flex shrink-0 items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-ink)] cursor-pointer"
                  >
                    {sharedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--text-mint)]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5 text-[var(--text-accent)]" />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3.5 grid w-full grid-cols-2 gap-2">
                  <Link
                    href={`/kiosk/${business.slug}`}
                    className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-[4px] py-2 text-[12px] font-semibold text-[var(--text-ink)]"
                  >
                    <span>Kiosk</span>
                    <Keycap>Q</Keycap>
                  </Link>
                  <a
                    href={`/j/${business.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-[4px] py-2 text-[12px] font-semibold text-[var(--text-ink)]"
                  >
                    <span>Test Join</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <MadeInPakistanFooter />

      {/* 5-Second Undo Toast */}
      {undoToast && (
        <div className="fixed right-5 bottom-5 z-40 flex items-center gap-3 rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-ink)] px-4 py-2.5 text-[13px] font-medium text-[var(--text-inverse)] shadow-[var(--shadow-float)]">
          <span>{undoToast.label}</span>
          <button
            type="button"
            onClick={handleUndoToast}
            className="inline-flex items-center gap-1 rounded-[3px] bg-[var(--bg-accent)] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
        </div>
      )}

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

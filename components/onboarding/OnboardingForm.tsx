'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Lock, RefreshCw } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { slugifyBusinessName, toJoinCode } from '@/lib/queue';
import type { BusinessCategory } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { MadeInPakistanFooter } from '@/components/ui/MadeInPakistanFooter';

const CATEGORIES: BusinessCategory[] = [
  'Café / Chai',
  'Restaurant',
  'Clinic',
  'Salon / Barber',
  'Bakery / Mart',
];

const CATEGORY_SAMPLES: Record<BusinessCategory, readonly string[]> = {
  'Café / Chai': [
    'Pak Tea House',
    'Chaaye Khana',
    'Quetta Alamgir Hotel',
    'Cafe 1969',
    'Coffee Wagera',
  ],
  Restaurant: [
    'Savour Foods',
    'Student Biryani',
    'Zahid Nihari',
    "Cooco's Den",
    'Butt Karahi',
  ],
  Clinic: [
    'Shifa Outpatient Clinic',
    'Chughtai Lab',
    'Cosmetique Clinic',
    'Aga Khan Lab',
  ],
  'Salon / Barber': [
    'Depilex Salon',
    "Nabila's Salon",
    'Toni & Guy Gulberg',
    'Tariq Amin Salon',
  ],
  'Bakery / Mart': [
    'Tehzeeb Bakers',
    'United King',
    'Gourmet Bakers',
    'Pie in the Sky',
  ],
};

const ALL_SAMPLE_NAMES = new Set<string>(Object.values(CATEGORY_SAMPLES).flat());

const TICKET_FORMATS: { label: string; prefix: string }[] = [
  { label: '#A-001', prefix: 'A' },
  { label: '#Q-001', prefix: 'Q' },
  { label: '#001', prefix: '' },
];

type OnboardingMode = 'create' | 'reopen';

export function OnboardingForm() {
  const router = useRouter();
  const [mode, setMode] = useState<OnboardingMode>('create');

  // New Counter state
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<BusinessCategory>('Café / Chai');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [ticketPrefix, setTicketPrefix] = useState<string>('A');
  const [deskPin, setDeskPin] = useState('2480');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Open Existing Counter state
  const [reopenCode, setReopenCode] = useState('');
  const [reopenPin, setReopenPin] = useState('');
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);

  const categorySamples = CATEGORY_SAMPLES[category];
  const effectiveName = businessName.trim() || categorySamples[0];
  const previewSlug = useMemo(() => slugifyBusinessName(effectiveName), [effectiveName]);
  const previewCode = useMemo(() => toJoinCode(previewSlug), [previewSlug]);

  function handleCycleSample() {
    const currentIdx = categorySamples.indexOf(businessName.trim());
    const nextIdx =
      currentIdx >= 0
        ? (currentIdx + 1) % categorySamples.length
        : sampleIndex % categorySamples.length;
    setBusinessName(categorySamples[nextIdx]);
    setSampleIndex((nextIdx + 1) % categorySamples.length);
    if (error) setError(null);
  }

  function handleCategoryChange(nextCategory: BusinessCategory) {
    setCategory(nextCategory);
    const nextSamples = CATEGORY_SAMPLES[nextCategory];
    if (businessName.trim() && ALL_SAMPLE_NAMES.has(businessName.trim())) {
      setBusinessName(nextSamples[0]);
      setSampleIndex(1);
    } else {
      setSampleIndex(0);
    }
    if (error) setError(null);
  }

  function handleRandomPin() {
    const random = String(Math.floor(1000 + Math.random() * 9000));
    setDeskPin(random);
    if (error) setError(null);
  }

  async function handleLaunch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanName = businessName.trim();
    if (!cleanName) {
      setError('Please enter your restaurant, café, or business name.');
      return;
    }

    if (!/^\d{4}$/.test(deskPin)) {
      setError('Please enter a 4-digit Counter PIN so customers cannot open your staff desk.');
      return;
    }

    if (!hasSupabaseEnv()) {
      setError('Supabase environment variables are missing. Check .env.local.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const baseSlug = slugifyBusinessName(cleanName);
      const baseCode = toJoinCode(baseSlug);

      let slug = baseSlug;
      let joinCode = baseCode;
      let includePin = true;

      for (let attempt = 0; attempt < 4; attempt++) {
        const payload = {
          owner_id: null,
          name: cleanName,
          slug,
          join_code: joinCode,
          category,
          ticket_prefix: ticketPrefix,
          ...(includePin ? { desk_pin: deskPin } : {}),
        };

        const { data, error: insertErr } = await supabase
          .from('queuelet_businesses')
          .insert(payload)
          .select('slug')
          .single();

        if (!insertErr && data) {
          try {
            localStorage.setItem(`queuelet-pin:${data.slug}`, deskPin);
          } catch {
            // Ignore storage errors
          }
          router.push(`/dashboard/${data.slug}`);
          return;
        }

        // Fallback cleanly if desk_pin column hasn't been added to Supabase yet
        if (
          insertErr &&
          includePin &&
          (insertErr.code === '42703' || insertErr.message?.includes('desk_pin'))
        ) {
          includePin = false;
          continue;
        }

        if (insertErr && insertErr.code === '23505') {
          const suffix = Math.random().toString(36).slice(2, 5);
          slug = `${baseSlug}-${suffix}`;
          joinCode = `${baseCode.slice(0, 8)}-${suffix.toUpperCase()}`;
          continue;
        }

        throw insertErr;
      }

      throw new Error('Could not generate a unique queue link. Please try another name.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create queue. Ensure the Supabase migration has been applied.'
      );
      setSubmitting(false);
    }
  }

  async function handleReopen(e: React.FormEvent) {
    e.preventDefault();
    setReopenError(null);

    const cleanCode = reopenCode.trim().toUpperCase();
    if (cleanCode.length < 2) {
      setReopenError('Enter your counter code (for example, SAVOUR-FOODS).');
      return;
    }

    if (!hasSupabaseEnv()) {
      setReopenError('Supabase environment variables are missing. Check .env.local.');
      return;
    }

    setReopening(true);
    try {
      const supabase = getSupabaseClient();
      const { data: biz, error: lookupErr } = await supabase
        .from('queuelet_businesses')
        .select('slug, desk_pin')
        .or(`join_code.eq.${cleanCode},slug.eq.${cleanCode.toLowerCase()}`)
        .maybeSingle();

      if (lookupErr) throw lookupErr;
      if (!biz) {
        setReopenError('No counter found with that code. Check spelling and try again.');
        setReopening(false);
        return;
      }

      const typedBiz = biz as { slug: string; desk_pin?: string | null };
      if (typedBiz.desk_pin && typedBiz.desk_pin !== reopenPin.trim()) {
        setReopenError('Incorrect 4-digit Counter PIN.');
        setReopening(false);
        return;
      }

      if (typedBiz.desk_pin) {
        try {
          localStorage.setItem(`queuelet-pin:${typedBiz.slug}`, typedBiz.desk_pin);
        } catch {
          // Ignore storage errors
        }
      }

      router.push(`/dashboard/${typedBiz.slug}`);
    } catch (err) {
      setReopenError(err instanceof Error ? err.message : 'Unable to open counter.');
      setReopening(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
      {/* Precision Header Bar */}
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3 sm:px-10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <LogoMark size={28} />
            <span className="font-display text-[17px] font-bold tracking-tight text-[var(--text-ink)]">
              Queuelet
            </span>
            <span className="hidden h-4 w-[1px] bg-[var(--border-tactile)] sm:inline-block" />
            <span className="hidden font-mono text-[11px] uppercase tracking-wider text-[var(--text-stone)] sm:inline">
              Digital Queue System
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/join"
              className="tactile-btn inline-flex items-center rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)]"
            >
              Join with code
            </Link>

            <ThemeToggle showLabels />
          </div>
        </div>
      </header>

      {/* Center Stage */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="tactile-card w-full max-w-[540px] overflow-hidden rounded-[6px]">
          <div className="h-2.5 w-full border-b border-[var(--border-hairline)] braun-grille opacity-70" />

          {/* Mode Switch: New Counter vs Open Existing */}
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-6 py-2.5 sm:px-9">
            <div className="grid grid-cols-2 gap-1 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('create');
                  setReopenError(null);
                }}
                className={`rounded-[3px] py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  mode === 'create'
                    ? 'bg-[var(--bg-ink)] text-[var(--text-inverse)]'
                    : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                }`}
              >
                New Counter
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reopen');
                  setError(null);
                }}
                className={`rounded-[3px] py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  mode === 'reopen'
                    ? 'bg-[var(--bg-ink)] text-[var(--text-inverse)]'
                    : 'text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                }`}
              >
                Open Existing
              </button>
            </div>
          </div>

          <div className="p-6 sm:px-9 sm:py-8">
            {mode === 'create' ? (
              <>
                <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight text-[var(--text-ink)]">
                  Name your space
                </h1>
                <p className="mt-1 text-[13px] text-[var(--text-stone)]">
                  Creates your live counter display, QR code, and 4-digit staff PIN.
                </p>

                <form onSubmit={handleLaunch} className="mt-6 space-y-5">
                  {/* Category Switches */}
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
                      Category
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {CATEGORIES.map((item) => {
                        const active = category === item;
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => handleCategoryChange(item)}
                            className={`rounded-[4px] px-3 py-1.5 text-[12px] transition cursor-pointer ${
                              active
                                ? 'bg-[var(--bg-ink)] font-semibold text-[var(--text-inverse)]'
                                : 'border border-[var(--border-tactile)] bg-[var(--bg-paper)] font-medium text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="business-name"
                        className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
                      >
                        Restaurant, café, or business name
                      </label>
                      <button
                        type="button"
                        onClick={handleCycleSample}
                        className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-accent)] hover:underline cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Try sample
                      </button>
                    </div>
                    <input
                      id="business-name"
                      type="text"
                      autoFocus
                      value={businessName}
                      onChange={(e) => {
                        setBusinessName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={`e.g. ${categorySamples.slice(0, 3).join(', ')}`}
                      className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] font-semibold text-[var(--text-ink)] placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                    />
                  </div>

                  {/* Recessed Readout Well */}
                  <div className="grid grid-cols-1 gap-3 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3 sm:grid-cols-2 sm:gap-0">
                    <div className="sm:pr-4">
                      <p className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
                        Direct URL
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[12px] font-bold text-[var(--text-ink)]">
                        /j/{previewSlug}
                      </p>
                    </div>
                    <div className="sm:border-l sm:border-[var(--border-tactile)] sm:pl-4">
                      <p className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
                        Counter Code
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[12px] font-bold text-[var(--text-accent)]">
                        {previewCode}
                      </p>
                    </div>
                  </div>

                  {/* Ticket Format + 4-Digit Desk PIN */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_165px]">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
                        Ticket Number Format
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {TICKET_FORMATS.map((fmt) => {
                          const active = ticketPrefix === fmt.prefix;
                          return (
                            <button
                              key={fmt.label}
                              type="button"
                              onClick={() => setTicketPrefix(fmt.prefix)}
                              className={`rounded-[4px] px-3 py-1.5 font-mono text-[12px] transition cursor-pointer ${
                                active
                                  ? 'bg-[var(--bg-ink)] font-bold text-[var(--text-inverse)]'
                                  : 'border border-[var(--border-tactile)] bg-[var(--bg-paper)] font-medium text-[var(--text-stone)] hover:text-[var(--text-ink)]'
                              }`}
                            >
                              {fmt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="desk-pin"
                          className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
                        >
                          4-Digit PIN
                        </label>
                        <button
                          type="button"
                          onClick={handleRandomPin}
                          className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-accent)] hover:underline cursor-pointer"
                        >
                          Random
                        </button>
                      </div>
                      <input
                        id="desk-pin"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={deskPin}
                        onChange={(e) => {
                          setDeskPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                          if (error) setError(null);
                        }}
                        placeholder="2480"
                        className="mt-1.5 h-10 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3 text-center font-mono text-[15px] font-bold tracking-[0.25em] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-[var(--text-stone)]">
                        Save this PIN to reopen your desk later.
                      </p>
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-[4px] border border-[var(--text-rose)]/30 bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="tactile-accent inline-flex h-12 w-full items-center justify-center gap-2 rounded-[4px] text-[14px] font-bold uppercase tracking-wide disabled:opacity-60 cursor-pointer"
                  >
                    <span>{submitting ? 'Initializing queue...' : 'Launch Live Queue'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-[var(--text-accent)]" />
                  <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight text-[var(--text-ink)]">
                    Open existing counter
                  </h1>
                </div>
                <p className="mt-1 text-[13px] text-[var(--text-stone)]">
                  Signed out or switched laptops? Enter your counter code and 4-digit PIN to resume.
                </p>

                <form onSubmit={handleReopen} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="reopen-code"
                      className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
                    >
                      Counter Code
                    </label>
                    <input
                      id="reopen-code"
                      type="text"
                      autoFocus
                      required
                      value={reopenCode}
                      onChange={(e) => {
                        setReopenCode(e.target.value.toUpperCase());
                        if (reopenError) setReopenError(null);
                      }}
                      placeholder="SAVOUR-FOODS"
                      className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 font-mono text-[16px] font-bold tracking-wide text-[var(--text-ink)] placeholder:font-medium placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reopen-pin"
                      className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
                    >
                      4-Digit Counter PIN
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="reopen-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={reopenPin}
                        onChange={(e) => {
                          setReopenPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                          if (reopenError) setReopenError(null);
                        }}
                        placeholder="••••"
                        className="h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] pl-10 pr-3.5 font-mono text-[16px] font-bold tracking-[0.25em] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {reopenError && (
                    <div className="rounded-[4px] border border-[var(--text-rose)]/30 bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
                      {reopenError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={reopening}
                    className="tactile-accent inline-flex h-12 w-full items-center justify-center gap-2 rounded-[4px] text-[14px] font-bold uppercase tracking-wide disabled:opacity-60 cursor-pointer"
                  >
                    <span>{reopening ? 'Opening counter...' : 'Resume Counter Desk'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      <MadeInPakistanFooter />
    </div>
  );
}

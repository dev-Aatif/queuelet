'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, LogOut, Sparkles } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { slugifyBusinessName, toJoinCode } from '@/lib/queue';
import type { BusinessCategory } from '@/lib/types';
import { LogoMark } from '@/components/ui/LogoMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AuthModal } from '@/components/auth/AuthModal';

const CATEGORIES: BusinessCategory[] = ['Café', 'Restaurant', 'Clinic', 'Salon', 'Retail'];
const TICKET_FORMATS: { label: string; prefix: string }[] = [
  { label: '#A-001', prefix: 'A' },
  { label: '#Q-001', prefix: 'Q' },
  { label: '#001', prefix: '' },
];

export function OnboardingForm() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<BusinessCategory>('Café');
  const [ticketPrefix, setTicketPrefix] = useState<string>('A');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentSlug, setRecentSlug] = useState<string | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedSlug = localStorage.getItem('queuelet-recent-slug');
      if (savedSlug) setRecentSlug(savedSlug);
    } catch {
      // Ignore storage errors
    }

    if (!hasSupabaseEnv()) return;
    const supabase = getSupabaseClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUserEmail(data.user.email ?? 'Signed in');
        setUserId(data.user.id);
      }
    });
  }, []);

  const effectiveName = businessName.trim() || 'Roast & Co. Coffee';
  const previewSlug = useMemo(() => slugifyBusinessName(effectiveName), [effectiveName]);
  const previewCode = useMemo(() => toJoinCode(previewSlug), [previewSlug]);

  async function handleSignOut() {
    if (!hasSupabaseEnv()) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setUserEmail(null);
    setUserId(null);
  }

  async function handleLaunch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanName = businessName.trim();
    if (!cleanName) {
      setError('Please enter your restaurant or business name.');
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

      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error: insertErr } = await supabase
          .from('queuelet_businesses')
          .insert({
            owner_id: userId,
            name: cleanName,
            slug,
            join_code: joinCode,
            category,
            ticket_prefix: ticketPrefix,
          })
          .select('slug')
          .single();

        if (!insertErr && data) {
          try {
            localStorage.setItem('queuelet-recent-slug', data.slug);
          } catch {
            // Ignore storage errors
          }
          router.push(`/dashboard/${data.slug}`);
          return;
        }

        // Handle duplicate slug/join_code cleanly so demos never get blocked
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

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-paper)]">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-10">
        <div className="flex items-center gap-3">
          <LogoMark size={30} />
          <span className="font-display text-[19px] font-bold tracking-tight text-[var(--text-ink)]">
            Queuelet
          </span>
          <span className="rounded-[6px] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-stone)]">
            STEP 01 / 01
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/join"
            className="tactile-btn inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)]"
          >
            Join with code
          </Link>

          {userEmail ? (
            <div className="inline-flex items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-[12px] text-[var(--text-stone)]">
              <span className="max-w-[140px] truncate font-mono text-[11px]">{userEmail}</span>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                className="text-[var(--text-muted)] hover:text-[var(--text-ink)] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="tactile-btn rounded-[10px] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-ink)] cursor-pointer"
            >
              Sign in
            </button>
          )}

          <ThemeToggle showLabels />
        </div>
      </header>

      {/* Center Stage */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-12 pt-4">
        <div className="w-full max-w-[580px] rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 shadow-[var(--shadow-float)] sm:px-11 sm:py-9">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-accent-soft)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--text-accent)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--bg-accent)]" />
            QUICK SETUP · 30 SECONDS
          </div>

          <h1 className="mt-4 font-display text-[32px] font-bold leading-tight tracking-tight text-[var(--text-ink)]">
            Name your space.
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--text-stone)]">
            We&apos;ll spin up your live queue, counter QR, and manual join code instantly.
          </p>

          <form onSubmit={handleLaunch} className="mt-6 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="business-name"
                  className="text-[13px] font-semibold text-[var(--text-ink)]"
                >
                  Restaurant or business name
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setBusinessName('Roast & Co. Coffee');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--text-accent)] hover:underline cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  Use sample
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
                placeholder="Roast & Co. Coffee"
                className="mt-1.5 h-[52px] w-full rounded-[10px] border-[1.5px] border-[var(--border-accent)] bg-[var(--bg-card)] px-4 text-[16px] font-semibold text-[var(--text-ink)] placeholder:font-normal placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>

            {/* Auto-generated Link & Manual Join Code Preview Tray */}
            <div className="grid grid-cols-1 gap-3 rounded-[12px] bg-[var(--bg-inset)] px-4 py-3 sm:grid-cols-2 sm:gap-0">
              <div className="sm:pr-4">
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  DIRECT LINK
                </p>
                <p className="mt-0.5 truncate font-mono text-[12px] font-bold text-[var(--text-ink)]">
                  queuelet.app/j/{previewSlug}
                </p>
              </div>
              <div className="sm:border-l sm:border-[var(--border-tactile)] sm:pl-4">
                <p className="font-mono text-[10px] font-medium tracking-wider text-[var(--text-stone)]">
                  MANUAL JOIN CODE
                </p>
                <p className="mt-0.5 truncate font-mono text-[12px] font-bold text-[var(--text-accent)]">
                  {previewCode}
                </p>
              </div>
            </div>

            {/* Category Chips */}
            <div>
              <p className="text-[13px] font-semibold text-[var(--text-ink)]">Category</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {CATEGORIES.map((item) => {
                  const active = category === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCategory(item)}
                      className={`rounded-[9px] px-3.5 py-2 text-[13px] transition cursor-pointer ${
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

            {/* Ticket Format Chips */}
            <div>
              <p className="text-[13px] font-semibold text-[var(--text-ink)]">Ticket format</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {TICKET_FORMATS.map((fmt) => {
                  const active = ticketPrefix === fmt.prefix;
                  return (
                    <button
                      key={fmt.label}
                      type="button"
                      onClick={() => setTicketPrefix(fmt.prefix)}
                      className={`rounded-[9px] px-3.5 py-1.5 font-mono text-[12px] transition cursor-pointer ${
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

            {error && (
              <div className="rounded-[10px] bg-[var(--bg-rose-soft)] px-4 py-2.5 text-[13px] text-[var(--text-rose)]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="tactile-accent inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-bold disabled:opacity-60 cursor-pointer"
            >
              <span>{submitting ? 'Spinning up queue...' : 'Launch Live Queue'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        {recentSlug && (
          <div className="mt-5 flex items-center gap-2 text-[13px] text-[var(--text-stone)]">
            <span>Previous queue on this device:</span>
            <Link
              href={`/dashboard/${recentSlug}`}
              className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[12px] font-semibold text-[var(--text-ink)] hover:underline"
            >
              /dashboard/{recentSlug} →
            </Link>
          </div>
        )}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(email, id) => {
          setUserEmail(email);
          setUserId(id);
        }}
      />
    </div>
  );
}

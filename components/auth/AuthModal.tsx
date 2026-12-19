'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getSupabaseClient, hasSupabaseEnv } from '@/lib/supabase';
import { Keycap } from '@/components/ui/Keycap';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (email: string, userId: string) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!hasSupabaseEnv()) {
      setError('Supabase environment variables are not configured.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      if (mode === 'signin') {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        if (data.user) {
          onSuccess(data.user.email ?? email.trim(), data.user.id);
          onClose();
        }
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpErr) throw signUpErr;
        if (data.user && data.session) {
          onSuccess(data.user.email ?? email.trim(), data.user.id);
          onClose();
        } else {
          setMessage('Account created. Check your inbox if confirmation is enabled.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] rounded-[6px] border border-[var(--border-tactile)] bg-[var(--bg-card)] p-6 shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-accent)]">
              Business Account (Optional)
            </p>
            <h2 className="mt-1 font-display text-[20px] font-bold text-[var(--text-ink)]">
              {mode === 'signin' ? 'Sign in to Queuelet' : 'Create business account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center gap-1.5 rounded-[4px] p-1 text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
          >
            <Keycap>Esc</Keycap>
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@chaikhana.pk"
              className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[14px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[14px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-[4px] bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-[4px] bg-[var(--bg-mint-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-mint)]">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="tactile-accent h-11 w-full rounded-[4px] text-[13px] font-bold uppercase tracking-wide disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? 'Working...'
              : mode === 'signin'
              ? 'Sign in →'
              : 'Create account →'}
          </button>
        </form>

        <div className="mt-4 text-center text-[12px] text-[var(--text-stone)]">
          {mode === 'signin' ? (
            <>
              New to Queuelet?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setMessage(null);
                }}
                className="font-semibold text-[var(--text-accent)] hover:underline cursor-pointer"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setMessage(null);
                }}
                className="font-semibold text-[var(--text-accent)] hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

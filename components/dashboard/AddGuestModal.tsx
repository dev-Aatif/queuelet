'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { formatTicketCode } from '@/lib/queue';
import type { Ticket } from '@/lib/types';
import { Keycap } from '@/components/ui/Keycap';

interface AddGuestModalProps {
  open: boolean;
  businessId: string;
  ticketPrefix: string;
  nextTicketNumber: number;
  waitingCount: number;
  onClose: () => void;
  onCreated: (ticket: Ticket) => void;
}

export function AddGuestModal({
  open,
  businessId,
  ticketPrefix,
  nextTicketNumber,
  waitingCount,
  onClose,
  onCreated,
}: AddGuestModalProps) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setNote('');
    setPhone('');
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const nextCode = formatTicketCode(ticketPrefix, nextTicketNumber);
  const nextPosition = String(waitingCount + 1).padStart(2, '0');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Guest name is required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc('create_queuelet_ticket', {
        p_business_id: businessId,
        p_customer_name: cleanName,
        p_note: note.trim() || null,
        p_phone: phone.trim() || null,
        p_source: 'walk-in',
      });

      if (rpcErr) throw rpcErr;
      if (data) {
        onCreated(data as Ticket);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add walk-in guest');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] rounded-[20px] border border-[var(--border-tactile)] bg-[var(--bg-card)] p-7 shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-bold tracking-wider text-[var(--text-accent)]">
              MANUAL REGISTRATION
            </p>
            <h2 className="mt-1 font-display text-[22px] font-bold text-[var(--text-ink)]">
              Add Walk-in Guest
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center gap-1.5 rounded-lg p-1 text-[var(--text-stone)] hover:text-[var(--text-ink)] cursor-pointer"
          >
            <Keycap>Esc</Keycap>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-[10px] bg-[var(--bg-accent-soft)] px-3.5 py-2.5 font-mono text-[11px] font-bold text-[var(--text-accent)]">
          <span>AUTO-ASSIGNING TICKET {nextCode}</span>
          <span className="font-medium">POSITION #{nextPosition}</span>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="walkin-name"
              className="block text-[13px] font-semibold text-[var(--text-ink)]"
            >
              Guest name
            </label>
            <input
              id="walkin-name"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Priya Nair"
              className="mt-1.5 h-12 w-full rounded-[10px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] font-medium text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="walkin-note"
              className="block text-[13px] font-semibold text-[var(--text-ink)]"
            >
              Party size / Note (optional)
            </label>
            <input
              id="walkin-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Table for 2, window seat"
              className="mt-1.5 h-12 w-full rounded-[10px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="walkin-phone"
              className="block text-[13px] font-semibold text-[var(--text-ink)]"
            >
              Phone (optional)
            </label>
            <input
              id="walkin-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 234-8910"
              className="mt-1.5 h-12 w-full rounded-[10px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3.5 text-[15px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-[10px] bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="tactile-btn h-12 rounded-[11px] px-5 text-[14px] font-semibold text-[var(--text-ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="tactile-accent inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[11px] px-4 text-[14px] font-bold disabled:opacity-60 cursor-pointer"
            >
              <span>{submitting ? 'Adding...' : 'Add to Waiting Line →'}</span>
              <Keycap variant="accent">Enter</Keycap>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { formatPartyNote, formatTicketCode, PARTY_SIZE_OPTIONS } from '@/lib/queue';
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
  const [partySize, setPartySize] = useState<string>(PARTY_SIZE_OPTIONS[0]);
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
        p_note: formatPartyNote(partySize, note),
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-[6px] border border-[var(--border-tactile)] bg-[var(--bg-card)] p-6 shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-accent)]">
              Walk-in Registration
            </p>
            <h2 className="mt-1 font-display text-[20px] font-bold text-[var(--text-ink)]">
              Add Walk-in Guest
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

        <div className="mt-4 flex items-center justify-between rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 font-mono text-[11px] font-bold text-[var(--text-ink)]">
          <span>NEXT TICKET: {nextCode}</span>
          <span className="text-[var(--text-stone)]">POS #{nextPosition}</span>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_150px]">
            <div>
              <label
                htmlFor="walkin-name"
                className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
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
                placeholder="Ayesha Siddiqui"
                className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3 text-[14px] font-medium text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="walkin-party"
                className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
              >
                Party size
              </label>
              <div className="relative mt-1.5">
                <select
                  id="walkin-party"
                  required
                  value={partySize}
                  onChange={(e) => setPartySize(e.target.value)}
                  className="h-11 w-full appearance-none rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] pl-3 pr-8 text-[14px] font-medium text-[var(--text-ink)] focus:border-[var(--border-accent)] focus:outline-none cursor-pointer"
                >
                  {PARTY_SIZE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-[var(--text-stone)]" />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="walkin-note"
              className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
            >
              Note (optional)
            </label>
            <input
              id="walkin-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Indoor table, Karak Chai"
              className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3 text-[14px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="walkin-phone"
              className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-stone)]"
            >
              Phone (optional)
            </label>
            <input
              id="walkin-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+92 300 1234567"
              className="mt-1.5 h-11 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3 text-[14px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-[4px] bg-[var(--bg-rose-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-rose)]">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="tactile-btn h-11 rounded-[4px] px-4 text-[13px] font-semibold text-[var(--text-ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="tactile-accent inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[4px] px-4 text-[13px] font-bold uppercase tracking-wide disabled:opacity-60 cursor-pointer"
            >
              <span>{submitting ? 'Adding...' : 'Add Guest →'}</span>
              <Keycap variant="accent">Enter</Keycap>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

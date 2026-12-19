import type { QueueStats, Ticket } from './types';

export const PARTY_SIZE_OPTIONS = [
  '1 person',
  '2 people',
  '3 people',
  '4 people',
  '5 people',
  '6 people',
  '7–8 people',
  '9+ group',
] as const;

/**
 * Formats a required party size selection with an optional extra note for storage.
 */
export function formatPartyNote(partySize: string, extraNote?: string): string {
  const cleanParty = partySize.trim() || '1 person';
  const cleanExtra = extraNote?.trim();
  return cleanExtra ? `${cleanParty} · ${cleanExtra}` : cleanParty;
}

/**
 * Extracts a structured party size label and optional note from a stored ticket note.
 */
export function parsePartyNote(rawNote: string | null): {
  partyLabel: string | null;
  extraNote: string | null;
} {
  if (!rawNote) return { partyLabel: null, extraNote: null };
  const trimmed = rawNote.trim();
  const match = trimmed.match(
    /^(\d+(?:–\d+|\+)?\s+(?:person|people|group))(?:\s*·\s*(.*))?$/i
  );
  if (!match) {
    return { partyLabel: null, extraNote: trimmed || null };
  }
  return {
    partyLabel: match[1],
    extraNote: match[2]?.trim() || null,
  };
}

/**
 * Converts a business name into a URL-safe slug (e.g. "Chai Khana" -> "chai-khana").
 */
export function slugifyBusinessName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return cleaned.slice(0, 36) || 'my-queue';
}

/**
 * Derives a short, human-typable uppercase counter code from a slug (e.g. "CHAI-KHANA").
 */
export function toJoinCode(slug: string): string {
  const parts = slug.split('-').filter(Boolean);
  if (parts.length === 0) return 'QUEUE-1';
  const joined = parts.slice(0, 2).join('-').toUpperCase();
  return joined.slice(0, 12);
}

/**
 * Formats a sequential ticket number with an optional prefix (e.g. ("A", 42) -> "#A-042").
 */
export function formatTicketCode(prefix: string, ticketNumber: number): string {
  const padded = String(Math.max(1, ticketNumber)).padStart(3, '0');
  const cleanPrefix = prefix.trim().toUpperCase();
  return cleanPrefix ? `#${cleanPrefix}-${padded}` : `#${padded}`;
}

/**
 * Computes rolling median service pace (in minutes/guest) and estimated wait for a given 1-based position.
 */
export function computeRollingEtaMinutes(
  tickets: Ticket[],
  position: number
): { avgPaceMin: number; estWaitMin: number } {
  const durations = tickets
    .filter((t) => (t.status === 'called' || t.status === 'served') && t.called_at)
    .slice(-10)
    .map((t) => {
      const start = Date.parse(t.joined_at);
      const end = Date.parse(t.called_at as string);
      const diffMin = (end - start) / 60000;
      return Number.isFinite(diffMin) && diffMin > 0.2 ? Math.min(diffMin, 45) : null;
    })
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  let avgPaceMin = 3;
  if (durations.length >= 3) {
    const mid = Math.floor(durations.length / 2);
    const median =
      durations.length % 2 === 0
        ? (durations[mid - 1] + durations[mid]) / 2
        : durations[mid];
    avgPaceMin = Math.max(1, Math.min(15, Math.round((median / 2) * 10) / 10));
  }

  const safePos = Math.max(0, position);
  const estWaitMin = safePos === 0 ? 0 : Math.max(1, Math.round(safePos * avgPaceMin));

  return { avgPaceMin, estWaitMin };
}

/**
 * Computes actionable dashboard summary metrics from the current business ticket list.
 */
export function computeQueueStats(
  tickets: Ticket[],
  nowMs: number = Date.now()
): QueueStats {
  const waiting = tickets.filter((t) => t.status === 'waiting');
  const servedOrCalled = tickets.filter(
    (t) => t.status === 'served' || t.status === 'called'
  );

  const waitDurations = servedOrCalled
    .filter((t) => t.called_at)
    .map((t) => Math.max(1, Math.round((Date.parse(t.called_at!) - Date.parse(t.joined_at)) / 60000)));

  const avgWaitMinutes =
    waitDurations.length > 0
      ? Math.round(waitDurations.reduce((a, b) => a + b, 0) / waitDurations.length)
      : 0;

  const peakWaitMinutes =
    waitDurations.length > 0 ? Math.max(...waitDurations) : 0;

  const activeWaitMins = waiting.map((t) =>
    Math.max(0, Math.floor((nowMs - Date.parse(t.joined_at)) / 60000))
  );
  const longestWaitingMinutes =
    activeWaitMins.length > 0 ? Math.max(...activeWaitMins) : 0;

  const skippedOrLeftCount = tickets.filter(
    (t) => t.status === 'skipped' || t.status === 'left'
  ).length;

  const { avgPaceMin, estWaitMin } = computeRollingEtaMinutes(tickets, waiting.length);

  return {
    waitingCount: waiting.length,
    servedTodayCount: tickets.filter((t) => t.status === 'served').length,
    skippedOrLeftCount,
    avgPaceMinutes: avgPaceMin,
    avgWaitMinutes,
    longestWaitingMinutes,
    peakWaitMinutes,
    estTotalWaitMinutes: estWaitMin,
  };
}

/**
 * Formats an elapsed duration such as "08m" or "<1m".
 */
export function formatElapsedCompact(iso: string, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins < 1) return '<1m';
  return `${String(mins).padStart(2, '0')}m`;
}

/**
 * Formats a live mm:ss serving timer (e.g. "01:14").
 */
export function formatElapsedTimer(iso: string, nowMs: number = Date.now()): string {
  const totalSec = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

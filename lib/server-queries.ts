import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { Business, Ticket } from './types';

function createServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false },
  });
}

function sortTickets(rows: Ticket[] | null | undefined): Ticket[] {
  if (!Array.isArray(rows)) return [];
  return [...rows].sort((a, b) => a.ticket_number - b.ticket_number);
}

/**
 * Fetches a business and all its tickets in a single relational PostgREST query,
 * cached per server request via React.cache so generateMetadata + page share 1 DB call.
 */
export const fetchBusinessWithTicketsBySlug = cache(
  async (
    slug: string
  ): Promise<{
    business: Business | null;
    tickets: Ticket[];
    hasEnv: boolean;
  }> => {
    const supabase = createServerSupabase();
    if (!supabase) {
      return { business: null, tickets: [], hasEnv: false };
    }

    try {
      const { data, error } = await supabase
        .from('queuelet_businesses')
        .select('*, queuelet_tickets(*)')
        .eq('slug', slug)
        .maybeSingle();

      if (error || !data) {
        return { business: null, tickets: [], hasEnv: true };
      }

      const raw = data as Business & { queuelet_tickets?: Ticket[] };
      const { queuelet_tickets, ...business } = raw;
      return {
        business,
        tickets: sortTickets(queuelet_tickets),
        hasEnv: true,
      };
    } catch {
      return { business: null, tickets: [], hasEnv: true };
    }
  }
);

/**
 * Fetches a single ticket, its parent business, and sibling tickets in 1 relational query.
 */
export const fetchTicketBundle = cache(
  async (
    ticketId: string
  ): Promise<{
    ticket: Ticket | null;
    business: Business | null;
    allTickets: Ticket[];
    hasEnv: boolean;
  }> => {
    const supabase = createServerSupabase();
    if (!supabase) {
      return { ticket: null, business: null, allTickets: [], hasEnv: false };
    }

    try {
      const { data, error } = await supabase
        .from('queuelet_tickets')
        .select('*, queuelet_businesses(*, queuelet_tickets(*))')
        .eq('id', ticketId)
        .maybeSingle();

      if (error || !data) {
        return { ticket: null, business: null, allTickets: [], hasEnv: true };
      }

      type JoinedBiz = Business & { queuelet_tickets?: Ticket[] };
      const raw = data as Ticket & {
        queuelet_businesses?: JoinedBiz | JoinedBiz[] | null;
      };
      const { queuelet_businesses, ...ticket } = raw;

      const joinedBiz = Array.isArray(queuelet_businesses)
        ? queuelet_businesses[0] ?? null
        : queuelet_businesses ?? null;

      if (!joinedBiz) {
        return { ticket, business: null, allTickets: [], hasEnv: true };
      }

      const { queuelet_tickets, ...business } = joinedBiz;
      return {
        ticket,
        business,
        allTickets: sortTickets(queuelet_tickets),
        hasEnv: true,
      };
    } catch {
      return { ticket: null, business: null, allTickets: [], hasEnv: true };
    }
  }
);

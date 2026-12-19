export type BusinessCategory =
  | 'Café / Chai'
  | 'Restaurant'
  | 'Clinic'
  | 'Salon / Barber'
  | 'Bakery / Mart';

export type TicketSource = 'qr' | 'manual' | 'walk-in';

export type TicketStatus = 'waiting' | 'called' | 'served' | 'skipped' | 'left';

export interface Business {
  id: string;
  owner_id: string | null;
  name: string;
  slug: string;
  join_code: string;
  category: string;
  ticket_prefix: string;
  next_ticket_number: number;
  is_paused: boolean;
  desk_pin?: string | null;
  created_at: string;
}

export interface Ticket {
  id: string;
  business_id: string;
  ticket_number: number;
  ticket_code: string;
  customer_name: string;
  note: string | null;
  phone: string | null;
  source: TicketSource;
  status: TicketStatus;
  joined_at: string;
  called_at: string | null;
  completed_at: string | null;
}

export interface QueueStats {
  waitingCount: number;
  servedTodayCount: number;
  skippedOrLeftCount: number;
  avgPaceMinutes: number;
  avgWaitMinutes: number;
  longestWaitingMinutes: number;
  peakWaitMinutes: number;
  estTotalWaitMinutes: number;
}

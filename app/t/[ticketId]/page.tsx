import { TicketViewClient } from '@/components/customer/TicketViewClient';
import { fetchTicketBundle } from '@/lib/server-queries';

export const dynamic = 'force-dynamic';

export default async function TicketPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  const { ticket, business, allTickets } = await fetchTicketBundle(ticketId);
  return (
    <TicketViewClient
      ticketId={ticketId}
      initialTicket={ticket}
      initialBusiness={business}
      initialAllTickets={allTickets}
    />
  );
}

import { TicketViewClient } from '@/components/customer/TicketViewClient';

export default async function TicketPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  return <TicketViewClient ticketId={ticketId} />;
}

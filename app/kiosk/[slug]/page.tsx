import { KioskClient } from '@/components/kiosk/KioskClient';
import { fetchBusinessWithTicketsBySlug } from '@/lib/server-queries';

export const dynamic = 'force-dynamic';

export default async function KioskPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { business, tickets } = await fetchBusinessWithTicketsBySlug(slug);
  return (
    <KioskClient
      slug={slug}
      initialBusiness={business}
      initialTickets={tickets}
    />
  );
}

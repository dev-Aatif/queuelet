import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { fetchBusinessWithTicketsBySlug } from '@/lib/server-queries';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { business, tickets } = await fetchBusinessWithTicketsBySlug(slug);
  return (
    <DashboardClient
      slug={slug}
      initialBusiness={business}
      initialTickets={tickets}
    />
  );
}

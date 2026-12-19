import type { Metadata } from 'next';
import { JoinQueueClient } from '@/components/customer/JoinQueueClient';
import { fetchBusinessWithTicketsBySlug } from '@/lib/server-queries';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const fallbackTitle = 'Join Live Queue | Queuelet';
  const fallbackDesc =
    'Scan or tap to grab a live digital queue ticket, no app required.';

  const { business } = await fetchBusinessWithTicketsBySlug(slug);

  if (!business) {
    return {
      title: fallbackTitle,
      description: fallbackDesc,
      openGraph: {
        title: fallbackTitle,
        description: fallbackDesc,
        type: 'website',
      },
    };
  }

  const title = `${business.name}, Join Live Queue | Queuelet`;
  const description = `Skip the paper waitlist at ${business.name} (${business.category}). Scan or tap to grab a live digital ticket, no app required. Code: ${business.join_code}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
    },
  };
}

export default async function JoinQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { business, tickets } = await fetchBusinessWithTicketsBySlug(slug);
  return (
    <JoinQueueClient
      slug={slug}
      initialBusiness={business}
      initialTickets={tickets}
    />
  );
}

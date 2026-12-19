import { JoinQueueClient } from '@/components/customer/JoinQueueClient';

export default async function JoinQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <JoinQueueClient slug={slug} />;
}

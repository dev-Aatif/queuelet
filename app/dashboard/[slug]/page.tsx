import { DashboardClient } from '@/components/dashboard/DashboardClient';

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DashboardClient slug={slug} />;
}

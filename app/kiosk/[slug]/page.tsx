import { KioskClient } from '@/components/kiosk/KioskClient';

export default async function KioskPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <KioskClient slug={slug} />;
}

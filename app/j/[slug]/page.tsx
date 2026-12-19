import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { JoinQueueClient } from '@/components/customer/JoinQueueClient';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const fallbackTitle = 'Join Live Queue | Queuelet';
  const fallbackDesc =
    'Scan or tap to grab a live digital queue ticket — no app required.';

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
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

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false },
    });
    const { data: biz } = await supabase
      .from('queuelet_businesses')
      .select('name, category, join_code')
      .eq('slug', slug)
      .maybeSingle();

    if (!biz) {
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

    const title = `${biz.name} — Join Live Queue | Queuelet`;
    const description = `Skip the paper waitlist at ${biz.name} (${biz.category}). Scan or tap to grab a live digital ticket — no app required. Code: ${biz.join_code}.`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'website',
      },
    };
  } catch {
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
}

export default async function JoinQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <JoinQueueClient slug={slug} />;
}

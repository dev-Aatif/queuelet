import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';

const ibmPlexSans = IBM_Plex_Sans({
  variable: '--font-sans',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
  weight: ['400', '500', '700'],
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ECEBE6' },
    { media: '(prefers-color-scheme: dark)', color: '#141413' },
  ],
};

export const metadata: Metadata = {
  title: 'Queuelet, Zero-Install Digital Queue',
  description:
    'Precision digital queue for small businesses. Scan a QR code or enter a code, no app download required.',
  openGraph: {
    title: 'Queuelet, Zero-Install Digital Queue',
    description:
      'Precision digital queue for small businesses. Scan a QR code or enter a code, no app download required.',
    type: 'website',
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('queuelet-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.dataset.theme = saved;
    } else {
      document.documentElement.dataset.theme = 'light';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${ibmPlexSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        {supabaseUrl && <link rel="preconnect" href={supabaseUrl} />}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-[var(--bg-paper)] text-[var(--text-ink)] transition-colors duration-150">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}

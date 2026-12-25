import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SplashScreen } from '@/components/splash-screen';
import { SerwistProviderWrapper } from '@/components/providers/serwist-provider-wrapper';

export const metadata: Metadata = {
  title: {
    default: 'ENGLISH AIdol',
    template: '%s · ENGLISH AIdol',
  },
  description:
    'An offline-first English learning workspace for grammar, vocabulary, reading, writing and AI tutoring.',
  applicationName: 'ENGLISH AIdol',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'ENGLISH AIdol',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#0B0B0F',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <a
          href="#main-content"
          className="sr-only rounded-lg bg-emerald-600 px-4 py-2 text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
        >
          Skip to content
        </a>
        <SplashScreen />
        <SerwistProviderWrapper>{children}</SerwistProviderWrapper>
      </body>
    </html>
  );
}

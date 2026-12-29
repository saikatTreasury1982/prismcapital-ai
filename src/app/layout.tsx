import '@mantine/core/styles.css';
import '@/ui/theme/tokens.css';
import './prism.css';
import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import { AppProviders } from '@/ui/theme/AppProviders';

export const metadata: Metadata = { title: 'Prism Capital', robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" {...mantineHtmlProps} data-tw-theme="ink" data-tw-glass="" className={GeistSans.variable}>
      <head>
        <ColorSchemeScript defaultColorScheme="auto" />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { I18nProvider } from '../lib/i18n';

export const metadata: Metadata = {
  title: 'Terra Link',
  description: 'Trazabilidad y debida diligencia de cacao',
  // Sin manifiesto global: solo el productor puede instalar la plataforma como aplicación (lib/producer-app.tsx).
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-circulo-verde-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-circulo-verde-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon-180x180.png', sizes: '180x180' }],
  },
  other: { 'msapplication-TileColor': '#173D35', 'msapplication-TileImage': '/mstile-150x150.png' },
};
export const viewport: Viewport = { themeColor: '#173D35' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body><I18nProvider>{children}</I18nProvider></body>
    </html>
  );
}

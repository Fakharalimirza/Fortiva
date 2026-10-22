
import type {Metadata} from 'next';
import {NextIntlClientProvider} from 'next-intl';
import {getMessages, unstable_setRequestLocale} from 'next-intl/server';
import { Inter, Sora, Cairo, Tajawal } from 'next/font/google';
import '../globals.css';
import { Toaster } from "@/components/ui/toaster";
import ClientHeader from '@/components/layout/client-header';
import Footer from '@/components/layout/footer';
import { ThemeProvider } from '@/components/theme-provider';
import LenisProvider from '@/components/lenis-provider';
import Spotlight from '@/components/spotlight';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const sora = Sora({
  subsets: ['latin'],
  display: 'swap',
  weight: ['600', '700', '800'],
  variable: '--font-sora',
});

const cairo = Cairo({
  subsets: ['latin', 'arabic'],
  display: 'swap',
  weight: ['600', '700', '800'],
  variable: '--font-cairo',
});

const tajawal = Tajawal({
  subsets: ['latin', 'arabic'],
  display: 'swap',
  weight: ['400', '500', '700'],
  variable: '--font-tajawal',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fortivaservice.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  icons: {
    icon: '/icon.svg',
  },
  title: {
    default: 'Fortiva Conveniencer Documents Clearing Services EST. - Documents Clearing in Dubai',
    template: '%s | Fortiva Documents Clearing Services',
  },
  description: 'Licensed documents clearing, typing, translation, attestation follow-up, and copying services in Dubai. Request a service online today!',
  keywords: ['documents clearing dubai', 'typing services dubai', 'translation services dubai', 'attestation services dubai', 'documents copying dubai', 'takhlees dubai', 'tasheel services', 'mofa attestation dubai', 'legal translation dubai'],
  openGraph: {
    title: {
        default: 'Fortiva Conveniencer Documents Clearing Services EST. - Documents Clearing in Dubai',
        template: '%s | Fortiva Documents Clearing Services',
    },
    description: 'Your trusted partner for documents clearing, typing, translation, and attestation follow-up in Dubai.',
    url: '/',
    siteName: 'Fortiva Conveniencer Documents Clearing Services EST.',
    images: [
      {
        url: '/og-image.png', // Must be an absolute URL
        width: 1200,
        height: 630,
        alt: 'Fortiva Documents Clearing Services',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: {
        default: 'Fortiva Conveniencer Documents Clearing Services EST. - Documents Clearing in Dubai',
        template: '%s | Fortiva Documents Clearing Services',
    },
    description: 'Your trusted partner for documents clearing, typing, translation, and attestation follow-up in Dubai.',
    images: ['/og-image.png'], // Must be an absolute URL
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export function generateStaticParams() {
  return [{locale: 'en'}, {locale: 'ar'}];
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} suppressHydrationWarning className={`${inter.variable} ${sora.variable} ${cairo.variable} ${tajawal.variable}`}>
      <body className="font-body antialiased" suppressHydrationWarning>
        <LenisProvider />
        <Spotlight />
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <div className="flex flex-col min-h-screen overflow-x-hidden">
              <ClientHeader />
              <main className="flex-grow">
                {children}
              </main>
              <Footer />
            </div>
            <Toaster />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

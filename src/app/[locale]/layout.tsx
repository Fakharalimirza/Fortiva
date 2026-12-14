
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
import { SiteSettingsProvider } from '@/components/site-settings-provider';
import { getSiteSettings } from '@/lib/internal/settings-service';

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
  // Arabic glyphs only: Latin text uses Inter/Sora first. Not preloaded, so English pages never
  // download it; the browser fetches it on demand when Arabic text renders (unicode-range).
  subsets: ['arabic'],
  preload: false,
  display: 'swap',
  weight: ['600', '700', '800'],
  variable: '--font-cairo',
});

const tajawal = Tajawal({
  // Arabic glyphs only: Latin text uses Inter/Sora first. Not preloaded, so English pages never
  // download it; the browser fetches it on demand when Arabic text renders (unicode-range).
  subsets: ['arabic'],
  preload: false,
  display: 'swap',
  weight: ['400', '500', '700'],
  variable: '--font-tajawal',
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const settings = await getSiteSettings(locale);
  const siteUrl = settings.url || process.env.NEXT_PUBLIC_SITE_URL || 'https://fortivaservice.com';
  const title = `${settings.companyName} - ${settings.tagline || 'Documents Clearing'}`;
  const description =
    locale === 'ar'
      ? 'خدمات إنجاز المعاملات، الطباعة، الترجمة ومتابعة التصديق في دبي. اطلب خدمتك أونلاين اليوم.'
      : 'Licensed documents clearing, typing, translation, attestation follow-up, and copying services in Dubai. Request a service online today!';

  return {
    metadataBase: new URL(siteUrl),
    icons: {
      icon: settings.iconUrl || '/icon.svg',
      shortcut: settings.iconUrl || '/icon.svg',
      apple: settings.iconUrl || '/icon.svg',
    },
    title: {
      default: title,
      template: `%s | ${settings.shortName}`,
    },
    description,
    keywords: [
      'documents clearing dubai',
      'typing services dubai',
      'translation services dubai',
      'attestation services dubai',
      'documents copying dubai',
      'takhlees dubai',
      'tasheel services',
      'mofa attestation dubai',
      'legal translation dubai',
    ],
    openGraph: {
      title,
      description,
      url: '/',
      siteName: settings.companyName,
      images: [
        {
          url: settings.logoUrl || '/og-image.png',
          width: 1200,
          height: 630,
          alt: settings.companyName,
        },
      ],
      locale: locale === 'ar' ? 'ar_AE' : 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [settings.logoUrl || '/og-image.png'],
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
}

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
  const siteSettings = await getSiteSettings(locale);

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
            <SiteSettingsProvider settings={siteSettings}>
              <div className="flex flex-col min-h-screen overflow-x-clip">
                <ClientHeader />
                <main className="flex-grow">
                  {children}
                </main>
                <Footer />
              </div>
              <Toaster />
            </SiteSettingsProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

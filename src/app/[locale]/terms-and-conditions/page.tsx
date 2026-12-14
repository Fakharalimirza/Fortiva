import { permanentRedirect } from 'next/navigation';

// Terms were merged into the combined "Terms & Conditions & Privacy Policy"
// page. Keep this route so old links and bookmarks land there (308) instead of 404.
export default async function OldTermsAndConditionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  permanentRedirect(`/${locale === 'ar' ? 'ar' : 'en'}/privacy-policy`);
}

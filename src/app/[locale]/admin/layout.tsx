import type { Metadata } from 'next';

// Keeps the admin area out of search engines and gives it its own page title.
export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}

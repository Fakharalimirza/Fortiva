
import type {NextConfig} from 'next';

const withNextIntl = require('next-intl/plugin')('./src/i18n.ts');

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    serverActions: {
      // Default is 1 MB, too small for customer document uploads. One upload
      // carries at most 25 MB of files (see src/lib/internal/documents.ts).
      bodySizeLimit: '30mb',
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'fortivaservice.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  webpack: (config) => {
    // Explicit @ alias for Linux/CageFS where tsconfig paths may not be resolved
    const path = require('path');
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      '@': path.resolve(__dirname, './src'),
    };
    return config;
  },
};

export default withNextIntl(nextConfig);

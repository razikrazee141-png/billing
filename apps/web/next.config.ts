import path from 'node:path';
import type { NextConfig } from 'next';

const monorepoRoot = path.resolve(__dirname, '../..');

const nextConfig: NextConfig = {
  outputFileTracingRoot: monorepoRoot,
  turbopack: {
    root: monorepoRoot,
  },
  transpilePackages: [
    '@techmithra/shared-types',
    '@techmithra/validation',
    '@techmithra/gst-engine',
    '@techmithra/billing-core',
    '@techmithra/design-tokens',
  ],
};

export default nextConfig;

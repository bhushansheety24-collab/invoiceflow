import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The API route reuses backend/src, so files are traced from the monorepo root.
  outputFileTracingRoot: path.join(__dirname, '..'),
  // These rely on runtime requires and must not be bundled.
  serverExternalPackages: ['@nestjs/common', '@prisma/client', 'class-transformer', 'class-validator'],
};

export default nextConfig;

import type { NextConfig } from 'next';

// Lint roda na raiz (pnpm lint).
const config: NextConfig = { eslint: { ignoreDuringBuilds: true } };

export default config;

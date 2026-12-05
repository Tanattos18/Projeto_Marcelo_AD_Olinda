import type { NextConfig } from 'next';

const config: NextConfig = {
  // Lint roda na raiz (pnpm lint).
  eslint: { ignoreDuringBuilds: true },
  // Uploads (fotos, anexos) passam por server actions; padrão do Next é 1 MB.
  experimental: { serverActions: { bodySizeLimit: '25mb' } },
};

export default config;

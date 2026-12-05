import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
  // Lint roda na raiz (pnpm lint).
  eslint: { ignoreDuringBuilds: true },
  // Uploads (fotos, anexos) passam por server actions; padrão do Next é 1 MB.
  experimental: { serverActions: { bodySizeLimit: '25mb' } },
  poweredByHeader: false,
  // Saída enxuta para a imagem Docker (F14).
  // NEXT_DIST_DIR permite um build de verificação sem mexer no .next do servidor de desenvolvimento.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  output: 'standalone',
  // Monorepo: inclui packages/shared no rastreamento da saída standalone.
  outputFileTracingRoot: path.join(__dirname, '../../'),
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default config;

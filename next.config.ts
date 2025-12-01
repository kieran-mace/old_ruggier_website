import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Standalone output for deployment (Render, Docker, etc.)
  output: 'standalone',

  // Allow images from any source during migration
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
}

export default nextConfig

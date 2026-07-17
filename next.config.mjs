/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      // Laminate photos are compressed to ~150-300KB client-side before being
      // sent through server actions; 3mb leaves comfortable headroom.
      bodySizeLimit: '3mb',
    },
  },
};

export default nextConfig;

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    // Stamps each deploy so an open tab can tell when a newer one is live
    // (src/app/components/app-updater.js). Empty locally, which turns that off.
    NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || process.env.BUILD_ID || '',
  },
  experimental: {
    serverActions: {
      // Laminate photos are compressed to ~150-300KB client-side before being
      // sent through server actions; 3mb leaves comfortable headroom.
      bodySizeLimit: '3mb',
    },
  },
};

export default nextConfig;

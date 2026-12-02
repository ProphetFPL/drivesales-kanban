import type { NextConfig } from "next";

// Every page in this app is behind a login and shows live, per-user data,
// so pages render dynamically on each request. Cache Components (static
// shell + "use cache") is therefore left off to keep data flow simple.
const nextConfig: NextConfig = {
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      // Google profile photos (avatar_url comes from the Google identity)
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  experimental: {
    serverActions: {
      // Attachments are uploaded straight to Supabase Storage via signed URLs,
      // so server action bodies stay small.
      bodySizeLimit: "1mb",
    },
  },
};

export default nextConfig;

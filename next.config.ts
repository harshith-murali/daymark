import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Daymark is a fully dynamic, per-user app: every page reads the signed-in user's data.
  cacheComponents: false,
  devIndicators: false,
  serverExternalPackages: ["@prisma/adapter-pg", "pg"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

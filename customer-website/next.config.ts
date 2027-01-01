import type { NextConfig } from "next";

const mediaHosts = [
  process.env.NEXT_PUBLIC_MEDIA_HOST,
  process.env.NEXT_PUBLIC_MEDIA_CDN_HOST,
].filter((hostname): hostname is string => Boolean(hostname));

const mediaProtocol = process.env.NEXT_PUBLIC_MEDIA_PROTOCOL === "http" ? "http" : "https";
const mediaPort = process.env.NEXT_PUBLIC_MEDIA_PORT;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    remotePatterns: [
      { protocol: "http", hostname: "127.0.0.1", port: "9000" },
      { protocol: "http", hostname: "localhost", port: "9000" },
      { protocol: "http", hostname: "127.0.0.1", port: "8000" },
      { protocol: "http", hostname: "localhost", port: "8000" },
      ...mediaHosts.map((hostname) => ({
        protocol: mediaProtocol as "http" | "https",
        hostname,
        ...(mediaPort ? { port: mediaPort } : {}),
      })),
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ]
  },
};

export default nextConfig;

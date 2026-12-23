import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Browsers ignore this over plain http, so it changes nothing on your own computer.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Every signed-in page shows private student records, so nothing is prerendered or
  // kept mounted after navigation (students share devices).
  cacheComponents: false,
  devIndicators: false, // Its round badge covers the Home button on a phone.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  turbopack: {
    // Without this, a stray package-lock.json in a parent folder makes Next.js pick the wrong folder.
    root: import.meta.dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;

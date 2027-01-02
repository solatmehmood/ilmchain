import type { NextConfig } from "next";

// A Vercel production deploy must never ship the mock demo app (public demo logins, fake data).
if (process.env.VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_BACKEND !== "supabase") {
  throw new Error("Production requires NEXT_PUBLIC_BACKEND=supabase and the Supabase keys.");
}

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  devIndicators: false,
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  // The School Owner portal was /executive; old bookmarks and links keep working.
  async redirects() {
    return [{ source: "/executive/:path*", destination: "/owner/:path*", permanent: false }];
  },
  async headers() {
    return [
      // Pages get their full policy from middleware (it needs a fresh code per view); API answers keep the base one.
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }] },
      // These routes answer with NextResponse directly, so the no-store header of apiOk does not reach them.
      { source: "/api/auth/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

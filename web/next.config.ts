import type { NextConfig } from "next";

// A Vercel production deploy must never ship the mock demo app (public demo logins, fake data).
if (process.env.VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_BACKEND !== "supabase") {
  throw new Error("Production requires NEXT_PUBLIC_BACKEND=supabase and the Supabase keys.");
}

// Scripts, data and frames may only come from the places the app really uses. Inline scripts stay allowed:
// the prerendered pages and the print windows need them, so this limits what injected code can reach.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
// Preview deployments (staging) carry Vercel's own toolbar script.
const toolbar = process.env.VERCEL_ENV === "preview" ? "https://vercel.live" : "";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${process.env.NODE_ENV === "development" ? "'unsafe-eval'" : ""} ${toolbar}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: ${supabase} ${toolbar}`,
  `media-src 'self' data: blob: ${supabase}`,
  `connect-src 'self' data: blob: ${supabase} ${supabase.replace(/^http/, "ws")} ${toolbar}`,
  `frame-src 'self' blob: ${supabase} https://www.youtube-nocookie.com https://player.vimeo.com ${toolbar}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
]
  .join("; ")
  .replace(/ +/g, " ");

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
      // These routes answer with NextResponse directly, so the no-store header of apiOk does not reach them.
      { source: "/api/auth/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: CSP },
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

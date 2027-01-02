/**
 * Scripts, data and frames may only come from the places the app really uses. An inline script runs only with
 * the code made for that one page view, so text injected into a page cannot run.
 */
export function contentSecurityPolicy({ nonce, supabaseUrl, env }: { nonce: string; supabaseUrl: string; env: string }): string {
  const db = supabaseUrl ? new URL(supabaseUrl).origin : "";
  // Preview deployments (staging) carry Vercel's own toolbar.
  const toolbar = env === "preview" ? "https://vercel.live" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${env === "development" ? "'unsafe-eval'" : ""} ${toolbar}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src 'self' data: blob: ${db} ${toolbar}`,
    `media-src 'self' data: blob: ${db}`,
    `connect-src 'self' data: blob: ${db} ${db.replace(/^http/, "ws")} ${toolbar}`,
    `frame-src 'self' blob: ${db} https://www.youtube-nocookie.com https://player.vimeo.com ${toolbar}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ]
    .map((d) => d.replace(/ +/g, " ").trim())
    .join("; ");
}

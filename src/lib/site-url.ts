/**
 * Resolves the canonical public origin for metadata, Open Graph, robots.txt, and sitemap.xml.
 * Supports explicit NEXT_PUBLIC_APP_URL and Vercel-provided production/preview URLs.
 */
export function getPublicSiteUrl(): URL {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    "http://localhost:3000",
  ];

  for (const candidate of candidates) {
    if (!candidate || !candidate.trim()) {
      continue;
    }
    try {
      return new URL(candidate.trim());
    } catch {
      continue;
    }
  }

  return new URL("http://localhost:3000");
}

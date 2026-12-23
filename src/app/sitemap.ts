import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getPublicSiteUrl();

  return [
    {
      url: siteUrl.origin,
      lastModified: new Date("2026-12-23T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}

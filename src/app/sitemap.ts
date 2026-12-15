import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { getActiveTools } from "@/registry/tools";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const activeTools = getActiveTools();

  return [
    {
      url: `${SITE_URL}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    ...activeTools.map((tool) => ({
      url: `${SITE_URL}${tool.slug}/`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
  ];
}

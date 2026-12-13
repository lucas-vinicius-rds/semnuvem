import type { MetadataRoute } from "next";
import { getActiveTools } from "@/registry/tools";

export const dynamic = "force-static";

const BASE_URL = "https://semnuvem.com.br";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const activeTools = getActiveTools();

  return [
    {
      url: `${BASE_URL}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    ...activeTools.map((tool) => ({
      url: `${BASE_URL}${tool.slug}/`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
  ];
}

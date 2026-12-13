import type { Metadata } from "next";
import { getToolById, type ToolId } from "@/registry/tools";

export function buildToolMetadata(toolId: ToolId): Metadata {
  const tool = getToolById(toolId);
  if (!tool) {
    return {};
  }

  return {
    title: tool.seo.metaTitle,
    description: tool.seo.metaDescription,
    alternates: {
      canonical: `${tool.slug}/`,
    },
    openGraph: {
      title: tool.seo.metaTitle,
      description: tool.seo.metaDescription,
      url: `${tool.slug}/`,
      type: "website",
      locale: "pt_BR",
    },
    twitter: {
      card: "summary_large_image",
      title: tool.seo.metaTitle,
      description: tool.seo.metaDescription,
    },
  };
}

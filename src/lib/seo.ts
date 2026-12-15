import type { Metadata } from "next";
import { getToolById, type ToolId } from "@/registry/tools";

/** Base public URL of the site, configurable via NEXT_PUBLIC_SITE_URL. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://semnuvem.vercel.app"
).replace(/\/+$/, "");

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

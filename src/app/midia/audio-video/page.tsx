import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { MediaStudioTool } from "@/components/tools/MediaStudioTool";

export const metadata = buildToolMetadata("media-studio");

export default function MediaStudioPage() {
  return <MediaStudioTool />;
}

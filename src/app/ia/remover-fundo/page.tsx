import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { RemoveBackgroundTool } from "@/components/tools/RemoveBackgroundTool";

export const metadata = buildToolMetadata("ai-remove-bg");

export default function RemoveBackgroundPage() {
  return <RemoveBackgroundTool />;
}

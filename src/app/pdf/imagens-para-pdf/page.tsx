import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { ImagesToPdfTool } from "@/components/tools/ImagesToPdfTool";

export const metadata = buildToolMetadata("images-to-pdf");

export default function ImagesToPdfPage() {
  return <ImagesToPdfTool />;
}

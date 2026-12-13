import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { ImageConvertTool } from "@/components/tools/ImageConvertTool";

export const metadata = buildToolMetadata("image-convert");

export default function ImageConvertPage() {
  return <ImageConvertTool />;
}

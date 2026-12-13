import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { ImageCompressTool } from "@/components/tools/ImageCompressTool";

export const metadata = buildToolMetadata("image-compress");

export default function ImageCompressPage() {
  return <ImageCompressTool />;
}

import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { PdfConverterTool } from "@/components/tools/PdfConverterTool";

export const metadata = buildToolMetadata("pdf-convert");

export default function PdfConverterPage() {
  return <PdfConverterTool />;
}

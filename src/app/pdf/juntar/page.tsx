import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { PdfMergeTool } from "@/components/tools/PdfMergeTool";

export const metadata = buildToolMetadata("pdf-merge");

export default function PdfMergePage() {
  return <PdfMergeTool />;
}

import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { PdfOrganizeTool } from "@/components/tools/PdfOrganizeTool";

export const metadata = buildToolMetadata("pdf-organize");

export default function PdfOrganizePage() {
  return <PdfOrganizeTool />;
}

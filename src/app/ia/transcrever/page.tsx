import React from "react";
import { buildToolMetadata } from "@/lib/seo";
import { TranscribeAudioTool } from "@/components/tools/TranscribeAudioTool";

export const metadata = buildToolMetadata("ai-transcribe");

export default function TranscribeAudioPage() {
  return <TranscribeAudioTool />;
}

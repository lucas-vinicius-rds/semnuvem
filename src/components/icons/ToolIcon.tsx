import React from "react";
import {
  ArrowLeftRight,
  AudioLines,
  Combine,
  Eraser,
  FileCode2,
  FileText,
  Film,
  Gauge,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  Scissors,
  Sparkles,
} from "lucide-react";
import type { CategoryMeta } from "@/registry/categories";
import type { ToolIconName } from "@/registry/tools";

export function ToolIcon({
  name,
  className = "h-5 w-5",
}: {
  name: ToolIconName;
  className?: string;
}) {
  switch (name) {
    case "Combine":
      return <Combine className={className} />;
    case "LayoutGrid":
      return <LayoutGrid className={className} />;
    case "Images":
      return <Images className={className} />;
    case "ArrowLeftRight":
      return <ArrowLeftRight className={className} />;
    case "Gauge":
      return <Gauge className={className} />;
    case "Eraser":
      return <Eraser className={className} />;
    case "Scissors":
      return <Scissors className={className} />;
    case "AudioLines":
      return <AudioLines className={className} />;
    case "FileCode2":
      return <FileCode2 className={className} />;
  }
}

export function CategoryIcon({
  name,
  className = "h-4 w-4",
}: {
  name: CategoryMeta["iconName"];
  className?: string;
}) {
  switch (name) {
    case "FileText":
      return <FileText className={className} />;
    case "Image":
      return <ImageIcon className={className} />;
    case "Film":
      return <Film className={className} />;
    case "Sparkles":
      return <Sparkles className={className} />;
  }
}

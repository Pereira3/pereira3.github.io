import type { LucideIcon } from "lucide-react";
import { Archive, GraduationCap } from "lucide-react";
import type { ArchiveCategoryId } from "@/data/archiveCategories";

// Icon shown for each archive category: on the Archive page, in search and on its
// link preview.
export const categoryIcons: Record<ArchiveCategoryId, LucideIcon> = {
	university: GraduationCap,
	personal: Archive,
};

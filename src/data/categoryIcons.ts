import type { LucideIcon } from "lucide-react";
import { Archive, GraduationCap } from "lucide-react";
import type { ArchiveCategoryId } from "@/data/archiveCategories";

// Icon shown for each archive category, in the sidebar and on the Home page.
export const categoryIcons: Record<ArchiveCategoryId, LucideIcon> = {
	university: GraduationCap,
	personal: Archive,
};

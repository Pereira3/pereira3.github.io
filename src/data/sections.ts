// The site's three lists of projects, each a page of tiles: Apps (/apps), Projects
// (/projects) and Archive (/archive). The menu shows one entry per section, and the
// page of any project counts as part of its section there.
import type { LucideIcon } from "lucide-react";
import { Archive, Blocks, FolderGit2 } from "lucide-react";
import type { LinkTile } from "@/components/LinkTiles/LinkTiles";
import {
	archiveCategoriesInUse,
	getArchivedProjects,
	integratedProjects,
	ongoingProjects,
} from "@/data/catalog";
import type { Project } from "@/data/catalog";
import { categoryIcons } from "@/data/categoryIcons";
import { projectIcon } from "@/data/projectIcons";

// The sections' addresses: no project can be given one (see TAKEN in catalog.ts, which
// has its own copy because this file is built from the catalog).
export type SectionId = "apps" | "projects" | "archive";

// The first three are fixed: Sidebar.tsx and SiteSearch.tsx name them in this order.

export type Section = {
	id: SectionId; // the page's address: /<id>
	title: string; // in the menu and as the page's title
	lead: string; // the sentence under the title
	icon: LucideIcon;
	count: string; // "3 Apps": how many it holds, for its tile on Home
	tiles: LinkTile[];
};

// "1 Project", "5 Projects"
export function countOf(items: unknown[], one: string, many: string): string {
	return items.length === 1 ? `1 ${one}` : `${items.length} ${many}`;
}

const projectTile = (project: Project): LinkTile => ({
	to: `/${project.slug}`,
	title: project.title,
	summary: project.summary ?? project.description,
	icon: projectIcon(
		project.id,
		project.status === "integrated" ? "integrated" : "ongoing",
	),
});

export const sections: Section[] = [
	{
		id: "apps",
		title: "Apps",
		lead: "Projects that run right here, in your browser.",
		icon: Blocks,
		count: countOf(integratedProjects, "App", "Apps"),
		tiles: integratedProjects.map(projectTile),
	},
	{
		id: "projects",
		title: "Projects",
		lead: "What I'm working on now, each with its latest changes.",
		icon: FolderGit2,
		count: countOf(ongoingProjects, "Project", "Projects"),
		tiles: ongoingProjects.map(projectTile),
	},
	{
		id: "archive",
		title: "Archive",
		lead: "Finished and paused work, from university and from my own time.",
		icon: Archive,
		count: countOf(
			archiveCategoriesInUse.flatMap((category) =>
				getArchivedProjects(category.id),
			),
			"Project",
			"Projects",
		),
		tiles: archiveCategoriesInUse.map((category) => ({
			to: `/${category.id}`,
			title: category.title,
			summary: countOf(
				getArchivedProjects(category.id),
				"Project",
				"Projects",
			),
			icon: categoryIcons[category.id],
		})),
	},
];

// Which menu entry a page belongs to, from the first part of its address: "home",
// "notes", "account", a section's id, or null for an address the site doesn't have.
export function menuEntryOf(pathname: string): string | null {
	const [name] = pathname.split("/").filter(Boolean);
	if (!name) return "home";
	if (name === "notes" || name === "account") return name;
	return (
		sections.find(
			(section) =>
				section.id === name ||
				section.tiles.some((tile) => tile.to === `/${name}`),
		)?.id ?? null
	);
}

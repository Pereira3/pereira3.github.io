import type { LucideIcon } from "lucide-react";
import {
	AppWindow,
	AudioLines,
	CircleCheckBig,
	FolderGit2,
	House,
	Newspaper,
	NotebookPen,
	UserRound,
} from "lucide-react";
// "?inline" puts the pictures inside the site's code, so they show with the text around
// them, not a moment later as files of their own would.
import locrussLogo from "@/assets/icons/locruss.png?inline";
import websiteLogo from "@/assets/icons/website.png?inline";

// A sidebar icon: one of Lucide's, or the address of a project's own logo. A logo is
// drawn in the text's color like the other icons, so it fits both themes; it only
// gives the shape, so it needs a transparent background.
export type ProjectIcon = LucideIcon | string;

// The icons of the site's own pages, in the sidebar and on their link preview cards.
export const pageIcons = {
	home: House,
	notes: NotebookPen,
	account: UserRound,
} satisfies Record<string, LucideIcon>;

// Each project's icon in the sidebar, by its id (the repo's name in lowercase, or its
// id in the registry). A project not listed gets its section's usual icon.
const projectIcons: Record<string, ProjectIcon> = {
	news: Newspaper,
	"spotify-stats": AudioLines,
	"are-you-human": CircleCheckBig,
	locruss: locrussLogo,
	"pereira3.github.io": websiteLogo,
};

export function projectIcon(
	id: string,
	fallback: "integrated" | "ongoing",
): ProjectIcon {
	return (
		projectIcons[id] ?? (fallback === "integrated" ? AppWindow : FolderGit2)
	);
}

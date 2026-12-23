// The preview card each page shows when its link is pasted in Discord, WhatsApp, Slack and
// the like: a title, a text and a small picture on the right. Those apps read the page's
// HTML without running the site, so the build writes one small HTML file per page with
// its card (see pageCardFiles in vite.config.ts). New projects and notes get one
// automatically.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LucideIcon } from "lucide-react";
import {
	archiveCategoriesInUse,
	integratedProjects,
	ongoingProjects,
} from "@/data/catalog";
import type { Project } from "@/data/catalog";
import { categoryIcons } from "@/data/categoryIcons";
import { notes } from "@/data/notes";
import { areYouHumanIntro, notFound, notesLead } from "@/data/pageLeads";
import { profile } from "@/data/profile";
import { pageIcons, projectIcon } from "@/data/projectIcons";
import { sections } from "@/data/sections";
import { steps } from "@/projects/AreYouHuman/steps";
import { pageTitle } from "@/utils/pageTitle";

// The card's picture. The build draws it on a dark rounded square, like an app icon.
export type CardImage =
	| { svg: string } // a sidebar icon, drawn as SVG
	| { picture: string } // a picture's address, like a logo or a file in public/
	| { file: string }; // a file in public/ that's already a finished card picture

export type PageCard = {
	// The page's address, e.g. "/locruss"; null for the "Page not found" card,
	// shown for any address the site doesn't have.
	path: string | null;
	title: string;
	description?: string; // without one, the card shows just the title and picture
	image: CardImage;
};

const ICON_COLOR = "#c9ccd1";

// A sidebar icon, as the build draws it on the card.
const icon = (Icon: LucideIcon): CardImage => ({
	svg: renderToStaticMarkup(
		createElement(Icon, { size: 144, color: ICON_COLOR, strokeWidth: 1.5 }),
	),
});

// The site's atom, on the cards of the site itself.
const SITE_ICON: CardImage = { picture: "/website_icon.png" };

// Projects whose card shows something other than their sidebar icon, by project id.
const projectImages: Record<string, CardImage> = {
	locruss: { file: "/cards/locruss.png" }, // its app icon, which has its own square
	"pereira3.github.io": SITE_ICON, // the sidebar's copy is too small for a card
};

// The game's card invites people to play, with its start screen's text.
const projectDescriptions: Record<string, string> = {
	"are-you-human": `Prove you're human. ${areYouHumanIntro(steps.length)}`,
};

// A card's text is one paragraph: line breaks become spaces.
const oneParagraph = (text: string) => text.replace(/\s*\n+\s*/g, " ").trim();

// "University projects" -> "University Projects"
const titleCase = (text: string) =>
	text.replace(/\b\w/g, (letter) => letter.toUpperCase());

// A note's first paragraph as plain text, without its Markdown marks, cut at a word if
// it's long. Headings, lists, quotes and code before it are skipped.
const EXCERPT_LENGTH = 200;
function excerpt(markdown: string): string {
	const paragraph =
		markdown
			.replace(/^```[\s\S]*?^```.*$/gm, "") // code blocks
			.split(/\n\s*\n/)
			.find((block) => /^\s*[^\s#>\-*\d]/.test(block)) ?? "";
	const text = oneParagraph(
		paragraph
			.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // [text](link) -> text
			.replace(/[*_`]/g, ""), // bold, italic, inline code
	);
	if (text.length <= EXCERPT_LENGTH) return text;
	const cut = text.slice(0, EXCERPT_LENGTH);
	return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

function projectCard(project: Project, fallback: "integrated" | "ongoing") {
	const sidebarIcon = projectIcon(project.id, fallback);
	return {
		path: `/${project.slug}`,
		title: pageTitle(project.title),
		description:
			projectDescriptions[project.id] ??
			project.description ??
			oneParagraph(profile.intro),
		image:
			projectImages[project.id] ??
			(typeof sidebarIcon === "string"
				? { picture: sidebarIcon }
				: icon(sidebarIcon)),
	};
}

// What the site is, for the home page's card: the same words as index.html.
const SITE_DESCRIPTION =
	"Personal website with my current projects and archived work.";

export function pageCards(): PageCard[] {
	return [
		{
			path: "/",
			title: pageTitle(),
			description: SITE_DESCRIPTION,
			image: SITE_ICON,
		},
		{
			path: "/notes",
			title: pageTitle("Personal Notes"),
			description: notesLead,
			image: icon(pageIcons.notes),
		},
		...notes.map((note) => ({
			path: `/notes/${note.id}`,
			title: pageTitle(note.title),
			description: excerpt(note.body) || notesLead,
			image: icon(pageIcons.notes),
		})),
		{
			path: "/account",
			title: pageTitle("Account"),
			description:
				"Sign in to keep your Are You Human? scores on the leaderboard.",
			image: icon(pageIcons.account),
		},
		...sections.map((section) => ({
			path: `/${section.id}`,
			title: pageTitle(section.title),
			description: section.lead,
			image: icon(section.icon),
		})),
		...integratedProjects.map((project) =>
			projectCard(project, "integrated"),
		),
		...ongoingProjects.map((project) => projectCard(project, "ongoing")),
		...archiveCategoriesInUse.map((category) => ({
			path: `/${category.id}`,
			title: pageTitle(titleCase(category.title)),
			description: category.description,
			image: icon(categoryIcons[category.id]),
		})),
		{
			path: null,
			title: pageTitle("Page not found"),
			// "The page you are looking for doesn't want to show itself, ..., or does
			// not exist."
			description: `${notFound.lead.replace(/:$/, "")} ${notFound.reasons
				.map((reason) => reason[0].toLowerCase() + reason.slice(1))
				.join(", ")
				.replace(/, ([^,]*)$/, ", or $1")}.`,
			image: SITE_ICON,
		},
	];
}

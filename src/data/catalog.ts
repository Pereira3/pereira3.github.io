// Every project on the site, put together from three places:
// - GitHub: each public repo with the topic "portfolio" gives a project its name,
//   description, technologies, status and "Made with AI" label (see repoTopics.ts);
// - projects.ts: the optional "Show details" content, by repo name, and the few projects
//   whose repo is in someone else's account (written there like a GitHub repo);
// - src/projects/registry.ts: projects that run inside this site.
// Nothing here needs editing to add a project.
import {
	ARCHIVE_CATEGORY_IDS,
	archiveCategories,
} from "@/data/archiveCategories";
import type { ArchiveCategoryId } from "@/data/archiveCategories";
import { portfolioRepos } from "@/data/githubRepos";
import { otherRepos, projectDetails } from "@/data/projects";
import type { ProjectDetails } from "@/data/projects";
import { readTopics } from "@/data/repoTopics";
import { topicLabel } from "@/data/topicLabels";
import { GITHUB_USER } from "@/data/profile";
import { integratedProjects as registry } from "@/projects/registry";

type ProjectInfo = {
	id: string; // the repo's name in lowercase
	slug: string; // the page's address, /<slug>, for integrated and ongoing projects
	title: string;
	description?: string;
	summary?: string; // what its tile says, shorter than its description (integrated projects only)
	note?: string; // a side remark, shown from a "?" after the description (integrated projects only)
	repoUrl?: string;
	year?: number;
	pushedAt?: string; // the last push, to the minute (see PortfolioRepo)
	tags: string[]; // technology labels, e.g. "Spring Boot"
	madeWithAi: boolean;
	// true for this site itself, whose commits are read from git rather than GitHub
	// (see src/data/commits.ts)
	thisSite: boolean;
	details?: ProjectDetails; // without it, the card has no "Show details" button
};

export type Project =
	| (ProjectInfo & { status: "integrated" })
	| (ProjectInfo & { status: "ongoing" })
	| (ProjectInfo & { status: "archived"; category: ArchiveCategoryId });

// Hyphens and underscores in a repo's name read as spaces: "my-app" -> "my app".
function titleFromName(name: string): string {
	return name.replace(/[-_]+/g, " ");
}

// Your repos from GitHub, then the ones from other accounts written in projects.ts.
const fromGitHub: Project[] = [...portfolioRepos, ...otherRepos].map((repo) => {
	const topics = readTopics(repo.topics);
	const details = projectDetails[repo.name];
	const info: ProjectInfo = {
		id: repo.name.toLowerCase(),
		slug: "", // set below, once every project is known
		title: details?.title ?? titleFromName(repo.name),
		description: repo.description ?? undefined,
		repoUrl: repo.url,
		year: new Date(repo.pushedAt).getUTCFullYear(),
		pushedAt: repo.pushedAt,
		tags: topics.technologies.map(topicLabel),
		madeWithAi: topics.madeWithAi,
		thisSite:
			repo.name.toLowerCase() ===
			`${GITHUB_USER.toLowerCase()}.github.io`,
		// The title isn't part of the "Show details" panel, so it alone doesn't make one.
		details:
			details && Object.keys(details).some((key) => key !== "title")
				? details
				: undefined,
	};
	return topics.status === "archived"
		? { ...info, status: "archived", category: topics.category! }
		: { ...info, status: topics.status };
});

// Integrated projects with no repo of their own: described in the registry itself.
const githubIds = new Set(fromGitHub.map((project) => project.id));
const fromRegistry: Project[] = Object.entries(registry)
	.filter(([id]) => !githubIds.has(id))
	.map(([id, entry]) => ({
		id,
		slug: "", // set below
		title: entry.title ?? titleFromName(id),
		description: entry.description,
		summary: entry.summary,
		note: entry.note,
		tags: (entry.technologies ?? []).map(topicLabel),
		madeWithAi: entry.madeWithAi ?? false,
		thisSite: false,
		status: "integrated",
	}));

// Most recently pushed first, to the minute, then by title. ISO times in UTC sort as text.
// Integrated projects with no repo have no time, so they come after the others.
export const projects: Project[] = [...fromRegistry, ...fromGitHub].sort(
	(a, b) =>
		(b.pushedAt ?? "").localeCompare(a.pushedAt ?? "") ||
		a.title.localeCompare(b.title),
);

// Every page lives at the top level, /<name>, so a project's address can't be a name the
// site already uses: its own pages, the archive categories, or the folders the build
// makes (assets, cards) and its two fixed files (index.html, 404.html).
const TAKEN = new Set<string>([
	"notes",
	"account",
	// The sections' pages (see sections.ts).
	"apps",
	"projects",
	"archive",
	"assets",
	"cards",
	"index",
	"404",
	...ARCHIVE_CATEGORY_IDS,
]);

// Addresses that read better than the repo's name.
const SLUG_RENAMES: Record<string, string> = {
	[`${GITHUB_USER.toLowerCase()}.github.io`]: "personal-website",
};

// A project's address is its repo's name (or rename). Should that be taken, it gets
// "-project" added, then a number, so a new repo never breaks another page. Projects
// are named in the order above, so an address only moves if its own name is taken.
for (const project of projects) {
	const name = SLUG_RENAMES[project.id] ?? project.id;
	let slug = name;
	for (let n = 1; TAKEN.has(slug); n++)
		slug = n === 1 ? `${name}-project` : `${name}-project-${n}`;
	TAKEN.add(slug);
	project.slug = slug;
}

// The integrated or ongoing project at /<slug>, if there is one.
export function projectAt(slug: string | undefined) {
	return projects.find(
		(project) => project.slug === slug && project.status !== "archived",
	);
}

export const integratedProjects = projects.filter(
	(project) => project.status === "integrated",
);

export const ongoingProjects = projects.filter(
	(project) => project.status === "ongoing",
);

export function getArchivedProjects(categoryId: ArchiveCategoryId) {
	return projects.filter(
		(project) =>
			project.status === "archived" && project.category === categoryId,
	);
}

export const archiveCategoriesInUse = archiveCategories.filter(
	(category) => getArchivedProjects(category.id).length > 0,
);

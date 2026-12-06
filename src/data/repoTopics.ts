// What a repo's GitHub topics mean to the site. Besides "portfolio", which puts a repo on
// the site at all (see scripts/githubRepos.ts), some topics set where and how the
// project shows, and every other topic is a technology label.
// Relative imports only: vite.config.ts uses this file too, and doesn't know "@/".
import { ARCHIVE_CATEGORY_IDS } from "./archiveCategories.ts";
import type { ArchiveCategoryId } from "./archiveCategories.ts";

// Where the project shows. Exactly one per repo.
// "ongoing"    -> under "Ongoing projects", with its own page
// "archived"   -> under "Archived projects", on its category's page; also needs one of
//                 the category topics ("university" or "personal", see archiveCategories.ts)
// "integrated" -> under "Integrated projects": runs inside this site, so its code must be
//                 in src/projects/registry.ts under the repo's name in lowercase
export const STATUS_TOPICS = ["ongoing", "archived", "integrated"] as const;
type Status = (typeof STATUS_TOPICS)[number];

// Shows the "Made with AI" label on the project.
const AI_TOPIC = "made-with-ai";

type RepoTopics = {
	status: Status;
	category?: ArchiveCategoryId; // set when status is "archived"
	madeWithAi: boolean;
	technologies: string[]; // every other topic, still as written on GitHub
	problems: string[]; // anything to fix on GitHub; the build lists them
};

function isStatus(topic: string): topic is Status {
	return (STATUS_TOPICS as readonly string[]).includes(topic);
}

function isCategory(topic: string): topic is ArchiveCategoryId {
	return (ARCHIVE_CATEGORY_IDS as readonly string[]).includes(topic);
}

// Sorts a repo's topics into what they mean. A repo set up wrong still shows, in the
// closest sensible place, and the problem is noted so the build can point it out:
// - no status: shown as ongoing;
// - more than one status: the first one counts;
// - archived without a category: shown under "personal".
export function readTopics(topics: string[]): RepoTopics {
	const statuses = topics.filter(isStatus);
	const categories = topics.filter(isCategory);
	const problems: string[] = [];

	if (statuses.length === 0) {
		problems.push(
			`has no status topic (${STATUS_TOPICS.join(", ")}), so it shows as ongoing`,
		);
	} else if (statuses.length > 1) {
		problems.push(
			`has more than one status topic (${statuses.join(", ")}); only ${statuses[0]} counts`,
		);
	}
	const status = statuses[0] ?? "ongoing";

	let category: ArchiveCategoryId | undefined;
	if (status === "archived") {
		category = categories[0];
		if (!category) {
			category = "personal";
			problems.push(
				`is archived without a category topic (${ARCHIVE_CATEGORY_IDS.join(", ")}), so it shows under personal`,
			);
		}
	}

	return {
		status,
		category,
		madeWithAi: topics.includes(AI_TOPIC),
		technologies: topics.filter(
			(topic) =>
				!isStatus(topic) && !isCategory(topic) && topic !== AI_TOPIC,
		),
		problems,
	};
}

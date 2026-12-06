// Reads your public GitHub repos tagged "portfolio", and the latest commits of the ongoing
// ones, when the site is built (see vite.config.ts).
// Plain TypeScript with no packages.
import type { Commit } from "../src/data/commits.ts";
import type { PortfolioRepo } from "../src/data/githubRepos.ts";
import { GITHUB_USER } from "../src/data/profile.ts";
import { STATUS_TOPICS } from "../src/data/repoTopics.ts";

function isStatusTopic(topic: string): boolean {
	return (STATUS_TOPICS as readonly string[]).includes(topic);
}

// The topic that puts a repo on the site. Add it in the repo's About settings on GitHub.
const PORTFOLIO_TOPIC = "portfolio";

// The fields this site reads from GitHub's answer.
type ApiRepo = {
	name: string;
	html_url: string;
	description: string | null;
	topics?: string[];
	pushed_at: string;
};

// The fields this site reads from GitHub's list of a repo's commits.
type ApiCommit = {
	sha: string;
	commit: { message: string; committer: { date: string } };
};

// What every request to GitHub sends. `token` is optional; GitHub allows more requests
// with one (the deploy passes its own GITHUB_TOKEN).
function headers(token?: string): Record<string, string> {
	const result: Record<string, string> = {
		Accept: "application/vnd.github+json",
		"User-Agent": "personal-site-build",
	};
	if (token) result.Authorization = `Bearer ${token}`;
	return result;
}

// Public repos only: GitHub's list of a user's repos never includes private ones.
// Forks count too, so a fork of someone else's project (like a team project) can be
// listed by giving it the topic. `token` is optional; GitHub allows more requests with one
// (the deploy passes its own GITHUB_TOKEN).
export async function fetchPortfolioRepos(
	token?: string,
): Promise<PortfolioRepo[]> {
	const repos: ApiRepo[] = [];
	// GitHub returns at most 100 repos per page; keep asking until a page isn't full.
	for (let page = 1; ; page++) {
		const response = await fetch(
			`https://api.github.com/users/${GITHUB_USER}/repos?type=owner&per_page=100&page=${page}`,
			{ headers: headers(token) },
		);
		if (!response.ok) {
			throw new Error(
				`GitHub answered ${response.status} ${response.statusText} when listing repos`,
			);
		}
		const batch = (await response.json()) as ApiRepo[];
		repos.push(...batch);
		if (batch.length < 100) break;
	}

	// A repo set up for the site but without "portfolio" (often a typo in it) is skipped,
	// so say so: otherwise it would just be missing, with no hint why.
	for (const repo of repos) {
		const topics = repo.topics ?? [];
		if (
			!topics.includes(PORTFOLIO_TOPIC) &&
			topics.some((topic) => isStatusTopic(topic))
		) {
			console.warn(
				`${repo.name} has a status topic but not "${PORTFOLIO_TOPIC}", so it isn't on the site. Its topics: ${topics.join(", ")}`,
			);
		}
	}

	return repos
		.filter((repo) => repo.topics?.includes(PORTFOLIO_TOPIC))
		.map((repo) => ({
			name: repo.name,
			url: repo.html_url,
			description: repo.description?.trim() || null,
			topics: (repo.topics ?? []).filter(
				(topic) => topic !== PORTFOLIO_TOPIC,
			),
			// To the minute: seconds don't matter for the order.
			pushedAt: `${repo.pushed_at.slice(0, 16)}Z`,
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

// The latest `count` commits of a public repo, newest first, from its URL, e.g.
// "https://github.com/Pereira3/Lychnos". Only what the site shows is kept: the hash, the
// first line of the message and the date; no author names or emails. An empty repo
// (GitHub answers 409) has none.
export async function fetchCommits(
	repoUrl: string,
	count: number,
	token?: string,
): Promise<Commit[]> {
	const path = new URL(repoUrl).pathname; // "/Pereira3/Lychnos"
	const response = await fetch(
		`https://api.github.com/repos${path}/commits?per_page=${count}`,
		{ headers: headers(token) },
	);
	if (response.status === 409) return [];
	if (!response.ok) {
		throw new Error(
			`GitHub answered ${response.status} ${response.statusText} when listing the commits of ${path}`,
		);
	}
	const commits = (await response.json()) as ApiCommit[];
	return commits.map((commit) => ({
		hash: commit.sha,
		message: commit.commit.message.split("\n")[0],
		date: commit.commit.committer.date,
	}));
}

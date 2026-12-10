import { execSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import { fetchCommits, fetchPortfolioRepos } from "./scripts/githubRepos.ts";
import type { CommitList } from "./src/data/commits.ts";
import { GITHUB_USER } from "./src/data/profile.ts";
import type { PortfolioRepo } from "./src/data/githubRepos.ts";
import { otherRepos, projectDetails } from "./src/data/projects.ts";
import { readTopics } from "./src/data/repoTopics.ts";
import { topicLabels } from "./src/data/topicLabels.ts";

// The most a project's page can show; it shows as many as fit on screen (see
// CommitHistory.tsx). The deploy fetches the site's whole history, and GitHub gives any
// number, so this is the only place to change it.
const COMMITS_KEPT = 30;

// The latest commits, read from git when the site is built, so the page needs no
// request to GitHub. Each deploy builds again, so the live list is always up to date.
// Reads one more than it keeps, to tell whether older commits exist.
// Empty when git isn't available, and the page then only links to the history.
function latestCommits() {
	try {
		const log = execSync(
			// Fields separated by \x1f, commits by \x1e: neither appears in a message.
			// %H = hash, %s = subject, %cI = committer date (ISO 8601)
			`git log -n ${COMMITS_KEPT + 1} --format=%H%x1f%s%x1f%cI%x1e`,
			{ encoding: "utf8" },
		);
		return log
			.split("\x1e")
			.map((entry) => entry.trim())
			.filter(Boolean)
			.map((entry) => {
				const [hash, message, date] = entry.split("\x1f");
				return { hash, message, date };
			});
	} catch {
		return [];
	}
}

// Lists, in the build's output, anything about the repos worth fixing. None of it stops
// the build: each repo still shows, in the closest sensible way.
function pointOutProblems(repos: PortfolioRepo[]) {
	const notes: string[] = [];
	const all = [...repos, ...otherRepos];
	for (const repo of all) {
		const topics = readTopics(repo.topics);
		for (const problem of topics.problems)
			notes.push(`${repo.name} ${problem}`);
		const unlabeled = topics.technologies.filter(
			(topic) => !(topic in topicLabels),
		);
		if (unlabeled.length > 0) {
			notes.push(
				`${repo.name} has topics with no label in src/data/topicLabels.ts: ${unlabeled.join(", ")}`,
			);
		}
	}
	const names = new Set(all.map((repo) => repo.name));
	for (const name of Object.keys(projectDetails)) {
		if (!names.has(name)) {
			notes.push(
				`src/data/projects.ts has details for ${name}, but no public repo with that name has the topic "portfolio", and it isn't in otherRepos`,
			);
		}
	}
	if (notes.length > 0) {
		console.warn(`\nPortfolio repos to check:\n- ${notes.join("\n- ")}\n`);
	}
}

// Your public repos tagged "portfolio" on GitHub, read when the site is built, so the page
// needs no request to GitHub (see scripts/githubRepos.ts). On the deploy (CI is set) a
// failure stops the build, so the live site never loses its cards to a GitHub hiccup.
// On your computer it only warns, and the site builds without them.
async function portfolioRepos() {
	try {
		const repos = await fetchPortfolioRepos(process.env.GITHUB_TOKEN);
		pointOutProblems(repos);
		return repos;
	} catch (error) {
		if (process.env.CI) throw error;
		console.warn(`Couldn't read the repos from GitHub: ${error}`);
		return [];
	}
}

// The latest commits of every other ongoing project, read from GitHub, by project id
// (the repo's name in lowercase). This site's own come from git (latestCommits).
// They're as recent as the last deploy: after pushing to one of these repos, use "Run
// workflow" on GitHub (see the README) to show the new commits.
// Like the repos, a failure stops the deploy but only warns on your computer.
async function ongoingCommits(
	repos: PortfolioRepo[],
): Promise<Record<string, CommitList>> {
	const siteName = `${GITHUB_USER}.github.io`.toLowerCase();
	const ongoing = [...repos, ...otherRepos].filter(
		(repo) =>
			readTopics(repo.topics).status === "ongoing" &&
			repo.name.toLowerCase() !== siteName,
	);
	const result: Record<string, CommitList> = {};
	for (const repo of ongoing) {
		try {
			const commits = await fetchCommits(
				repo.url,
				COMMITS_KEPT + 1,
				process.env.GITHUB_TOKEN,
			);
			result[repo.name.toLowerCase()] = {
				commits: commits.slice(0, COMMITS_KEPT),
				wholeHistory:
					commits.length > 0 && commits.length <= COMMITS_KEPT,
			};
		} catch (error) {
			if (process.env.CI) throw error;
			console.warn(`Couldn't read the commits of ${repo.name}: ${error}`);
		}
	}
	return result;
}

// Your GitHub profile picture, shown on the Home page. It's downloaded when the site is
// built and saved with it, so visitors' browsers never contact GitHub; a new picture on
// GitHub shows after the next deploy. Like the repos, a failure stops the deploy but only
// warns on your computer, where the page then shows no picture.
type Avatar = { fileName: string; type: string; data: Buffer };

async function githubAvatar(): Promise<Avatar | null> {
	try {
		// GitHub redirects this to the picture itself, 320 pixels wide (shown at up to 176).
		const response = await fetch(
			`https://github.com/${GITHUB_USER}.png?size=320`,
		);
		if (!response.ok) {
			throw new Error(
				`GitHub answered ${response.status} ${response.statusText}`,
			);
		}
		// Usually a JPEG, but a picture uploaded as PNG may stay one.
		const type = response.headers.get("content-type") ?? "image/jpeg";
		return {
			fileName: type === "image/png" ? "avatar.png" : "avatar.jpg",
			type,
			data: Buffer.from(await response.arrayBuffer()),
		};
	} catch (error) {
		if (process.env.CI) throw error;
		console.warn(`Couldn't download your GitHub profile picture: ${error}`);
		return null;
	}
}

// The published page's content security policy: the browser may only run scripts,
// styles, images and fonts from this site, and only talk to this site and the
// leaderboard's Supabase project. Even if some text on the page were ever turned into
// code, it couldn't load anything from elsewhere or send data anywhere else.
// Styles allow inline values, which React uses for things like the car's position.
// Added to the built page only: the dev server needs inline scripts of its own.
// GitHub Pages can't send headers, so this is a <meta> tag.
const SECURITY_POLICY = [
	"default-src 'self'",
	"script-src 'self'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data:",
	"font-src 'self'",
	"connect-src 'self' https://rndrcuucwpipdhlzvfpb.supabase.co",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'",
].join("; ");

function securityPolicy(): Plugin {
	return {
		name: "security-policy",
		apply: "build",
		transformIndexHtml: () => [
			{
				tag: "meta",
				attrs: {
					"http-equiv": "Content-Security-Policy",
					content: SECURITY_POLICY,
				},
				injectTo: "head-prepend",
			},
		],
	};
}

// Serves the picture while developing and saves it next to the site when building.
function avatarFile(avatar: Avatar | null): Plugin {
	return {
		name: "github-avatar",
		configureServer(server) {
			if (!avatar) return;
			server.middlewares.use(
				`/${avatar.fileName}`,
				(_request, response) => {
					response.setHeader("Content-Type", avatar.type);
					response.end(avatar.data);
				},
			);
		},
		generateBundle() {
			if (!avatar) return;
			this.emitFile({
				type: "asset",
				fileName: avatar.fileName,
				source: avatar.data,
			});
		},
	};
}

const commits = latestCommits();
const repos = await portfolioRepos();
const repoCommits = await ongoingCommits(repos);
const avatar = await githubAvatar();

// base "/" is right for a repo named <username>.github.io.
// If you deploy from another repo name, change it to "/<repo-name>/".
export default defineConfig({
	plugins: [react(), avatarFile(avatar), securityPolicy()],
	base: "/",
	resolve: {
		tsconfigPaths: true,
	},
	// Read in src/data/commits.ts.
	define: {
		__COMMITS__: JSON.stringify(commits.slice(0, COMMITS_KEPT)),
		// The list holds the site's whole history: there are commits, and none older.
		__WHOLE_HISTORY__: JSON.stringify(
			commits.length > 0 && commits.length <= COMMITS_KEPT,
		),
		// Read in src/data/githubRepos.ts.
		__PORTFOLIO_REPOS__: JSON.stringify(repos),
		__REPO_COMMITS__: JSON.stringify(repoCommits),
		// Read in src/data/avatar.ts.
		__AVATAR__: JSON.stringify(avatar ? `/${avatar.fileName}` : null),
	},
});

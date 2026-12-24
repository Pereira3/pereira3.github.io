import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import react from "@vitejs/plugin-react";
import { createServer, defineConfig } from "vite";
import type { Plugin } from "vite";
import { fetchCommits, fetchPortfolioRepos } from "./scripts/githubRepos.ts";
import type { CommitList } from "./src/data/commits.ts";
import { GITHUB_USER, SITE_URL } from "./src/data/profile.ts";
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
// leaderboard's Supabase project, plus the sites of the feeds News reads (see
// src/projects/News/feeds.ts). Even if some text on the page were ever turned into code, it couldn't load anything from elsewhere or send data anywhere else.
// Styles allow inline values, which React uses for things like the car's position.
// Added to the built page only: the dev server needs inline scripts of its own.
// GitHub Pages can't send headers, so this is a <meta> tag.
// 'wasm-unsafe-eval' lets the page start WebAssembly (the Spotify Stats engine, a file
// of this site). Despite the name, it doesn't allow eval or any other code from text.
const SECURITY_POLICY = [
	"default-src 'self'",
	"script-src 'self' 'wasm-unsafe-eval'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data:",
	"font-src 'self'",
	"connect-src 'self' https://rndrcuucwpipdhlzvfpb.supabase.co https://rss.nytimes.com https://thenextweb.com https://www.ign.com",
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

// A page's preview card, as src/data/pageCards.ts gives it. Written again here because
// that file reads the site's code, which this config can't import.
type CardImage = { svg: string } | { picture: string } | { file: string };
type PageCard = {
	path: string | null;
	title: string;
	description?: string;
	image: CardImage;
};

const escapeHtml = (text: string) =>
	text
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");

// The tags apps like Discord read to draw a link's preview card (see pageCards.ts):
// "summary" asks for the small picture on the right rather than a big one on top.
function cardTags(card: PageCard, image: string): string {
	const tags = {
		...(card.description && { description: card.description }),
		"og:type": "website",
		"og:title": card.title,
		...(card.description && { "og:description": card.description }),
		"og:image": SITE_URL + image,
		...(card.path && { "og:url": SITE_URL + card.path }),
		"twitter:card": "summary",
	};
	return Object.entries(tags)
		.map(([name, content]) => {
			const key = name.startsWith("og:") ? "property" : "name";
			return `<meta ${key}="${name}" content="${escapeHtml(content)}" />`;
		})
		.join("\n\t\t");
}

// Where a page's file goes: "/" -> index.html, "/locruss" -> locruss.html, which GitHub
// Pages serves at /locruss. The "Page not found" card goes in 404.html, which GitHub
// Pages serves for any other address.
const cardFile = (path: string | null) =>
	path === null
		? "404.html"
		: path === "/"
			? "index.html"
			: `${path.slice(1)}.html`;

// Card pictures are 256 pixels square: the icon on a dark rounded square, like an app
// icon, with the colors of Locruss's (public/cards/locruss.png).
const CARD_SIZE = 256;
const CARD_BACKGROUND = `<rect width="${CARD_SIZE}" height="${CARD_SIZE}" rx="56" fill="#171a23" />`;

// Draws a card's picture into the built site, once per different picture, and returns
// its address. A picture's name comes from its content, so a changed one gets a new
// address and apps that remember the old one show the new one.
async function cardPicture(
	image: CardImage,
	root: string,
	outDir: string,
): Promise<string> {
	if ("file" in image) return image.file;
	let content: string;
	if ("svg" in image) {
		// A sidebar icon, 144 pixels wide, in the middle.
		const offset = (CARD_SIZE - 144) / 2;
		content = `<g transform="translate(${offset} ${offset})">${image.svg}</g>`;
	} else {
		// A picture from public/ ("/website_icon.png") or from the site's code
		// ("/src/assets/..."), 208 pixels wide, in the middle.
		const path = image.picture.startsWith("/src/")
			? join(root, image.picture)
			: join(root, "public", image.picture);
		const data = (await readFile(path)).toString("base64");
		const offset = (CARD_SIZE - 208) / 2;
		content = `<image href="data:image/png;base64,${data}" x="${offset}" y="${offset}" width="208" height="208" />`;
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_SIZE}" height="${CARD_SIZE}">${CARD_BACKGROUND}${content}</svg>`;
	const name = `/cards/${createHash("sha256").update(svg).digest("hex").slice(0, 12)}.png`;
	const file = join(outDir, name);
	await mkdir(dirname(file), { recursive: true });
	await writeFile(file, new Resvg(svg).render().asPng());
	return name;
}

// Once the site is built, writes a copy of its page for every address, each with its
// own preview card. Every copy runs the same site, which shows the page for its address.
// The cards are read through Vite, with this build's data, so they always match the pages.
function pageCardFiles(define: Record<string, string>): Plugin {
	let root = "";
	let outDir = "";
	return {
		name: "page-cards",
		apply: "build",
		configResolved(config) {
			root = config.root;
			outDir = resolve(config.root, config.build.outDir);
		},
		async closeBundle() {
			const loader = await createServer({
				configFile: false,
				logLevel: "error",
				appType: "custom",
				server: { middlewareMode: true, hmr: false, ws: false },
				resolve: { tsconfigPaths: true },
				define,
				// Its own cache, and no dependency scan, so a build never disturbs a
				// dev server that's running at the same time.
				cacheDir: "node_modules/.vite-page-cards",
				optimizeDeps: { noDiscovery: true, include: [] },
			});
			try {
				const { pageCards } = (await loader.ssrLoadModule(
					"/src/data/pageCards.ts",
				)) as { pageCards: () => PageCard[] };
				const page = (
					await readFile(join(outDir, "index.html"), "utf8")
				)
					// Each copy gets its card's description in place of the site's.
					.replace(/\s*<meta\s+name="description"[^>]*>/, "");
				const cards = pageCards();
				// Two pages at one address would overwrite each other's file. catalog.ts
				// keeps project addresses apart; this catches anything else.
				const files = cards.map((card) => cardFile(card.path));
				const twice = files.find(
					(file, i) => files.indexOf(file) !== i,
				);
				if (twice)
					throw new Error(`Two pages would be written to ${twice}.`);
				for (const card of cards) {
					const image = await cardPicture(card.image, root, outDir);
					// A page with pages under it, like /notes and /notes/<id>, has both
					// notes.html and a notes folder. Should GitHub Pages answer /notes
					// with the folder (redirecting to /notes/), notes/index.html is the
					// same page, so it still opens with its card.
					const under =
						card.path !== null &&
						card.path !== "/" &&
						cards.some((other) =>
							other.path?.startsWith(`${card.path}/`),
						);
					for (const name of [
						cardFile(card.path),
						...(under ? [`${card.path!.slice(1)}/index.html`] : []),
					]) {
						const file = join(outDir, name);
						await mkdir(dirname(file), { recursive: true });
						await writeFile(
							file,
							page.replace(
								"</head>",
								// A function, so a "$" in a title or description is
								// kept as it is instead of being read as a pattern.
								() => `\t${cardTags(card, image)}\n\t</head>`,
							),
						);
					}
				}
			} finally {
				await loader.close();
			}
		},
	};
}

const commits = latestCommits();
const repos = await portfolioRepos();
const repoCommits = await ongoingCommits(repos);
const avatar = await githubAvatar();

// The build's data, given to the site as global constants.
const define = {
	// Read in src/data/commits.ts.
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
};

// base "/" is right for a repo named <username>.github.io.
// If you deploy from another repo name, change it to "/<repo-name>/".
export default defineConfig({
	plugins: [
		react(),
		avatarFile(avatar),
		securityPolicy(),
		pageCardFiles(define),
	],
	base: "/",
	resolve: {
		tsconfigPaths: true,
	},
	define,
});

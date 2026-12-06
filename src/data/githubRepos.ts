// A public repo tagged with the "portfolio" topic on GitHub. Everything in it comes from
// the repo's page on GitHub, as written there: nothing is read from its code or README.
export type PortfolioRepo = {
	name: string; // the repo's name, e.g. "Lychnos"
	url: string; // e.g. "https://github.com/Pereira3/Lychnos"
	description: string | null; // the About description; null when it's empty
	// the About topics, without "portfolio", e.g. ["ongoing", "rust", "tauri"]; what each
	// one means is in src/data/repoTopics.ts
	topics: string[];
	// when the repo was last pushed to, to the minute, in UTC, e.g. "2026-12-04T10:21Z";
	// projects are sorted by it, and its year is the one shown
	pushedAt: string;
};

// Filled in by vite.config.ts when the site is built (see scripts/githubRepos.ts).
declare const __PORTFOLIO_REPOS__: PortfolioRepo[];

// Your public repos tagged "portfolio", sorted by name. src/data/catalog.ts turns them
// into the site's projects.
export const portfolioRepos: PortfolioRepo[] = __PORTFOLIO_REPOS__;

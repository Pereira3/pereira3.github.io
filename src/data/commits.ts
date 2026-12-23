export type Commit = {
	hash: string;
	message: string; // the first line only
	date: string; // ISO 8601, e.g. "2026-10-07T14:32:00+01:00"
};

// A project's latest commits, newest first, up to COMMITS_KEPT in vite.config.ts.
export type CommitList = {
	commits: Commit[];
	wholeHistory: boolean; // true when `commits` is the whole history, nothing left out
};

// Filled in by vite.config.ts when the site is built.
declare const __COMMITS__: Commit[];
declare const __WHOLE_HISTORY__: boolean;
declare const __REPO_COMMITS__: Record<string, CommitList>;

// This site's own commits, read from git.
export const siteCommits: CommitList = {
	commits: __COMMITS__,
	wholeHistory: __WHOLE_HISTORY__,
};

// Every other ongoing project's commits, read from GitHub (see scripts/githubRepos.ts),
// by project id: the repo's name in lowercase. Only public commits of public repos, and
// only what the list needs: the hash (for the link to the commit), the first line of the
// message and the date.
export const repoCommits: Record<string, CommitList> = __REPO_COMMITS__;

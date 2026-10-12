type Commit = {
	hash: string;
	message: string; // the first line only
	date: string; // ISO 8601, e.g. "2026-10-07T14:32:00+01:00"
};

// Filled in by vite.config.ts when the site is built.
declare const __COMMITS__: Commit[];
declare const __WHOLE_HISTORY__: boolean;

// The site's latest commits, newest first, up to COMMITS_KEPT in vite.config.ts.
export const commits: Commit[] = __COMMITS__;

// True when `commits` is the site's whole history, with no older commits left out.
export const wholeHistory: boolean = __WHOLE_HISTORY__;

import { execSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The most the page can show; it shows as many as fit on screen (see CommitHistory.tsx).
// The deploy fetches the whole history, so this is the only place to change it.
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

const commits = latestCommits();

// base "/" is right for a repo named <username>.github.io.
// If you deploy from another repo name, change it to "/<repo-name>/".
export default defineConfig({
	plugins: [react()],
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
	},
});

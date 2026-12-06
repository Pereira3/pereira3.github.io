import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { GitCommitHorizontal } from "lucide-react";
import type { CommitList } from "@/data/commits";
import page from "@/styles/Page.module.css";
import styles from "@/components/CommitHistory/CommitHistory.module.css";

type CommitHistoryProps = {
	repoUrl: string; // e.g. "https://github.com/Pereira3/pereira3.github.io"
	history: CommitList; // from src/data/commits.ts
};

// e.g. "7 Oct 2026"
function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString("en-GB", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

// How many of the list's items fit without the page scrolling: the most that can stay
// when the ones after them are hidden, and never fewer than one.
function itemsThatFit(list: HTMLOListElement): number {
	const root = document.documentElement;
	const overflow = root.scrollHeight - root.clientHeight;
	const items = [...list.children];
	if (overflow <= 0) return items.length;
	const bottom = list.getBoundingClientRect().bottom;
	for (let kept = items.length - 1; kept >= 1; kept--) {
		// Hiding the items from `kept` on saves everything from its top to the list's end.
		if (bottom - items[kept].getBoundingClientRect().top >= overflow)
			return kept;
	}
	return 1;
}

// A project's latest changes, each linking to its commit on GitHub, then a link to the
// whole history when there's more to see. The list comes from the build (see
// src/data/commits.ts) and shows only as many as fit on screen, so the page doesn't scroll.
export function CommitHistory({ repoUrl, history }: CommitHistoryProps) {
	const { commits, wholeHistory } = history;
	const headingId = useId();
	const listRef = useRef<HTMLOListElement>(null);
	const [shown, setShown] = useState(commits.length);
	// Bumped when the space may have changed: all the commits are shown again and
	// measured anew.
	const [fit, setFit] = useState(0);

	// The link to the full history only shows when something is left out: older commits
	// the build didn't keep, or ones hidden here to fit the screen. Otherwise every change
	// is already on the page, and the link would promise more than there is.
	const everythingShown = wholeHistory && shown === commits.length;

	// Runs before the browser paints, so a list that's too long never shows: after every
	// refit, and again after each trim, because hiding commits brings back the link to the
	// full history, which takes room of its own. Each pass can only hide more, so it settles.
	useLayoutEffect(() => {
		if (listRef.current) setShown(itemsThatFit(listRef.current));
	}, [fit, shown]);

	// The space changes with the window's size, and lines wrap differently when the
	// page gets narrower or wider (the sidebar collapsing, for one) or the font loads.
	useEffect(() => {
		const total = commits.length;
		const list = listRef.current;
		if (!list) return;
		function refit() {
			setShown(total);
			setFit((count) => count + 1);
		}
		let width = list.offsetWidth;
		// Only a new width counts: the list's height changes with every refit, and
		// refitting on that would never end.
		const observer = new ResizeObserver(() => {
			if (list.offsetWidth === width) return;
			width = list.offsetWidth;
			refit();
		});
		observer.observe(list);
		window.addEventListener("resize", refit);
		document.fonts.ready.then(refit);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", refit);
		};
	}, [commits.length]);

	return (
		<section className={styles.history} aria-labelledby={headingId}>
			<h2 className={styles.heading} id={headingId}>
				Latest changes
			</h2>

			{commits.length > 0 && (
				<ol className={styles.list} ref={listRef}>
					{commits.slice(0, shown).map((commit) => (
						<li key={commit.hash} className={styles.commit}>
							<GitCommitHorizontal
								className={styles.icon}
								size={18}
								aria-hidden="true"
							/>
							<a
								className={styles.message}
								href={`${repoUrl}/commit/${commit.hash}`}
								target="_blank"
								rel="noreferrer"
							>
								{commit.message}
							</a>
							<time
								className={styles.date}
								dateTime={commit.date}
							>
								{formatDate(commit.date)}
							</time>
						</li>
					))}
				</ol>
			)}

			{!everythingShown && (
				<a
					className={styles.all}
					// No branch named: GitHub shows the repo's default branch.
					href={`${repoUrl}/commits`}
					target="_blank"
					rel="noreferrer"
				>
					<span className={page.textLink}>See the full history</span>
					<span className="visually-hidden">
						{" "}
						(opens in a new tab)
					</span>
				</a>
			)}
		</section>
	);
}

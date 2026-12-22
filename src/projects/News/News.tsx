import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { allFeeds, sections } from "@/projects/News/feeds";
import { readFeed } from "@/projects/News/readFeed";
import type { Headline } from "@/projects/News/readFeed";
import { TickGroup } from "@/components/TickGroup/TickGroup";
import styles from "@/projects/News/News.module.css";

// The feeds the visitor unticked are remembered in their own browser, like the theme.
// Saving the unticked ones, not the ticked, means a feed added later starts ticked.
const UNTICKED_KEY = "news-feeds-off";
// Before, the ticked feeds were saved here, from when News had these (still read once,
// so an earlier choice carries over).
const OLD_TICKED_KEY = "news-feeds";
const OLD_FEEDS = ["nyt-top", "nyt-world", "ign"];
// Headlines shown per source at first, and added by each "Show more".
const PAGE = 5;

function readList(key: string): string[] | null {
	const list: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
	return Array.isArray(list)
		? list.filter((id) => typeof id === "string")
		: null;
}

function savedChoice(): Set<string> {
	let unticked: string[] = [];
	try {
		const old = readList(OLD_TICKED_KEY);
		unticked =
			readList(UNTICKED_KEY) ??
			(old ? OLD_FEEDS.filter((id) => !old.includes(id)) : []);
	} catch {
		// Nothing saved, or storage unavailable: start with every feed ticked.
	}
	return new Set(
		allFeeds.map((feed) => feed.id).filter((id) => !unticked.includes(id)),
	);
}

function saveChoice(chosen: Set<string>) {
	try {
		const unticked = allFeeds
			.map((feed) => feed.id)
			.filter((id) => !chosen.has(id));
		localStorage.setItem(UNTICKED_KEY, JSON.stringify(unticked));
		localStorage.removeItem(OLD_TICKED_KEY);
	} catch {
		// Storage unavailable: the choice still applies, it just won't be remembered.
	}
}

// One feed's latest download: which round of loading it belongs to, and its result.
type Loaded = { round: number; headlines: Headline[] | null }; // null: it failed

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// "5 minutes ago", "3 hours ago", "yesterday"…
function ago(date: Date, now: number): string {
	const minutes = Math.round((date.getTime() - now) / 60_000);
	if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (Math.abs(hours) < 24) return relative.format(hours, "hour");
	return relative.format(Math.round(hours / 24), "day");
}

// Today's headlines from the ticked feeds, newest first, each opening its article on
// the outlet's site. Only headlines are shown, never the articles themselves.
export function News() {
	const [chosen, setChosen] = useState(savedChoice);
	const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
	const [round, setRound] = useState(0); // goes up with each Refresh
	const [now, setNow] = useState(() => Date.now()); // for "5 minutes ago"
	const requested = useRef(new Set<string>()); // feed and round, asked for once
	const [shown, setShown] = useState<Record<string, number>>({}); // per source

	// Downloads each ticked feed once per round. A feed ticked later loads then.
	useEffect(() => {
		for (const feed of allFeeds) {
			const key = `${feed.id}:${round}`;
			if (!chosen.has(feed.id) || requested.current.has(key)) continue;
			requested.current.add(key);
			const keep = (headlines: Headline[] | null) =>
				setLoaded((all) => ({
					...all,
					[feed.id]: { round, headlines },
				}));
			readFeed(feed).then(keep, () => keep(null));
		}
	}, [chosen, round]);

	// Keeps "5 minutes ago" true while the page stays open.
	useEffect(() => {
		const ticker = window.setInterval(() => setNow(Date.now()), 60_000);
		return () => window.clearInterval(ticker);
	}, []);

	function toggle(id: string) {
		const next = new Set(chosen);
		if (!next.delete(id)) next.add(id);
		setChosen(next);
		saveChoice(next);
	}

	function refresh() {
		setNow(Date.now());
		setRound((current) => current + 1);
	}

	const ticked = allFeeds.filter((feed) => chosen.has(feed.id));
	const loading = ticked.some((feed) => loaded[feed.id]?.round !== round);
	const failed = ticked.filter(
		(feed) => loaded[feed.id] && loaded[feed.id].headlines === null,
	);

	// Each ticked feed's headlines, newest first. A story in two feeds (top stories and
	// World, say) shows only under the first of them.
	const seen = new Set<string>();
	const blocks = ticked.map((feed) => ({
		feed,
		headlines: (loaded[feed.id]?.headlines ?? [])
			.filter(
				(headline) =>
					!seen.has(headline.link) && seen.add(headline.link),
			)
			.sort(
				(a, b) =>
					(b.published?.getTime() ?? 0) -
					(a.published?.getTime() ?? 0),
			),
	}));

	return (
		<div className={styles.news}>
			{/* The sections side by side, wrapping onto a new line when they don't fit. */}
			<div className={styles.filters}>
				{sections.map((section) => (
					<TickGroup
						key={section.id}
						title={section.title}
						options={section.feeds}
						isTicked={(id) => chosen.has(id)}
						onToggle={toggle}
					/>
				))}
			</div>

			<div className={styles.toolbar}>
				<p className={styles.status} role="status">
					{ticked.length === 0
						? "Tick a source to see its headlines."
						: loading
							? "Loading headlines…"
							: "Each source shows its newest headlines."}
				</p>
				<button
					type="button"
					className={styles.refresh}
					onClick={refresh}
					disabled={loading || ticked.length === 0}
				>
					<RefreshCw size={16} aria-hidden="true" />
					Refresh
				</button>
			</div>

			{failed.length > 0 && (
				<p className={styles.problem} role="alert">
					Couldn't load {failed.map((feed) => feed.label).join(", ")}{" "}
					right now. Try Refresh in a moment.
				</p>
			)}

			<div className={styles.blocks}>
				{blocks
					.filter((block) => block.headlines.length > 0)
					.map(({ feed, headlines }) => {
						const count = shown[feed.id] ?? PAGE;
						return (
							<section key={feed.id} className={styles.block}>
								<h2 className={styles.blockTitle}>
									{feed.label}
								</h2>
								<ol className={styles.list}>
									{headlines
										.slice(0, count)
										.map((headline) => (
											<li
												key={headline.link}
												className={styles.item}
											>
												<a
													className={styles.headline}
													href={headline.link}
													target="_blank"
													rel="noreferrer"
												>
													{headline.title}
												</a>
												{headline.published && (
													<time
														className={styles.meta}
														dateTime={headline.published.toISOString()}
													>
														{ago(
															headline.published,
															now,
														)}
													</time>
												)}
											</li>
										))}
								</ol>
								{headlines.length > count && (
									<button
										type="button"
										className={styles.more}
										onClick={() =>
											setShown((all) => ({
												...all,
												[feed.id]: count + PAGE,
											}))
										}
									>
										Show more
									</button>
								)}
							</section>
						);
					})}
			</div>

			<p className={styles.credit}>
				Headlines from The New York Times, The Next Web and IGN. Each
				one opens the full article on the outlet's site.
			</p>
		</div>
	);
}

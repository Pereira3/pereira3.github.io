import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import {
	canSave,
	currentPlayer,
	fetchBoards,
	fetchRanks,
	saveRun,
} from "@/projects/AreYouHuman/leaderboardApi";
import type { Boards, Ranks, Run } from "@/projects/AreYouHuman/leaderboardApi";
import { AccountForm } from "@/projects/AreYouHuman/AccountForm";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/Leaderboard.module.css";

// A run's time with tenths, so close runs can be told apart, e.g. "2m 07.3s".
function formatRunTime(ms: number): string {
	const tenths = Math.round(ms / 100);
	const minutes = Math.floor(tenths / 600);
	const seconds = ((tenths % 600) / 10).toFixed(1);
	return minutes ? `${minutes}m ${seconds.padStart(4, "0")}s` : `${seconds}s`;
}

const message = (error: unknown) =>
	error instanceof Error ? error.message : "Something went wrong. Try again.";

type SaveProps = {
	run: Partial<Run>;
	ticket?: Promise<string | null>; // the run's leaderboard ticket, once finished
};

// Where the "Save my score" flow is: not started, saving, asking to sign in (only
// when nobody is signed in on this browser), or done.
type Stage = "closed" | "saving" | "account" | "saved";

// "Save my score": nothing is sent unless the visitor asks. A visitor signed in on
// this browser saves straight away; anyone else signs in or creates an account first.
// Signing out and deleting the account live on the account page. Runs that can't join
// (over 20 minutes, say, after leaving the tab) get a short note instead.
export function SaveScore({ run, ticket }: SaveProps) {
	const [stage, setStage] = useState<Stage>("closed");
	const [player, setPlayer] = useState("");
	const [problem, setProblem] = useState<string | null>(null);

	if (!canSave(run))
		return (
			<p className={styles.note}>
				This run can't join the leaderboard: it's outside its time
				limits.
			</p>
		);
	const result = run;

	async function save(name: string) {
		await saveRun((await ticket) ?? null, result);
		setPlayer(name);
		setStage("saved");
	}

	async function open() {
		setStage("saving");
		setProblem(null);
		try {
			const name = await currentPlayer();
			if (!name) return setStage("account");
			await save(name);
		} catch (error) {
			setProblem(message(error));
			setStage("closed");
		}
	}

	if (stage === "saved")
		return (
			<p className={styles.done} role="status">
				Score saved as {player}! 🎉
			</p>
		);

	if (stage === "account")
		return <AccountForm andThen=" and save" onSignedIn={save} />;

	return (
		<div className={styles.panel}>
			<button
				type="button"
				className={shared.primary}
				disabled={stage === "saving"}
				onClick={() => void open()}
			>
				{stage === "saving" ? "Saving…" : "Save my score"}
			</button>
			{problem && (
				<p className={styles.problem} role="alert">
					{problem}
				</p>
			)}
		</div>
	);
}

type List = {
	id: keyof Boards;
	tab: string; // the short name on its tab
	title: string;
	value: (value: number) => string;
	runValue: (run: Run) => number; // this run's score for the list
};

const LISTS: List[] = [
	{
		id: "fastest",
		tab: "Fastest",
		title: "Fastest human",
		value: formatRunTime,
		runValue: (run) => run.totalMs,
	},
	{
		id: "typists",
		tab: "Typist",
		title: "Fastest typist",
		value: (wpm) => `${wpm} WPM`,
		runValue: (run) => Math.round(run.typingWpm),
	},
	{
		id: "holds",
		tab: "3 seconds",
		title: "Closest to 3 seconds",
		value: (ms) => `${(ms / 1000).toFixed(3)}s`,
		runValue: (run) => Math.round(run.holdMs),
	},
];

type ViewProps = {
	run: Partial<Run>; // this visit's run, to show where it places; empty before one
	onBack: () => void;
	backLabel?: string;
};

// The leaderboard side of the final screen: a tab per list, its top 10, and where
// this run places. Loaded from Supabase each time it's opened, so it's always fresh.
export function LeaderboardView({
	run,
	onBack,
	backLabel = "Back to your result",
}: ViewProps) {
	const [boards, setBoards] = useState<Boards | "loading" | "error">(
		"loading",
	);
	const [ranks, setRanks] = useState<Ranks | null>(null);
	const [selected, setSelected] = useState<List>(LISTS[0]);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const id = useId();
	// The run as it was when the view opened, so the effect below runs once per opening.
	const [opened] = useState(run);

	useEffect(() => {
		headingRef.current?.focus();
		let current = true; // ignores answers that arrive after the view is gone
		fetchBoards().then(
			(loaded) => current && setBoards(loaded),
			() => current && setBoards("error"),
		);
		if (canSave(opened))
			fetchRanks(opened).then(
				(loaded) => current && setRanks(loaded),
				() => {}, // without ranks, the "your run" line just isn't shown
			);
		return () => {
			current = false;
		};
	}, [opened]);

	const entries = typeof boards === "object" ? boards[selected.id] : [];
	const rank = ranks?.[selected.id];

	return (
		<>
			<Trophy className={shared.stepIcon} size={40} aria-hidden="true" />
			<h2 className={shared.heading} ref={headingRef} tabIndex={-1}>
				Leaderboard
			</h2>
			<div className={styles.tabBar} role="tablist" aria-label="Lists">
				{LISTS.map((list) => (
					<button
						key={list.id}
						type="button"
						role="tab"
						id={`${id}-${list.id}`}
						aria-selected={list === selected}
						aria-controls={`${id}-panel`}
						className={styles.listTab}
						onClick={() => setSelected(list)}
					>
						{list.tab}
					</button>
				))}
			</div>
			<section
				className={styles.board}
				role="tabpanel"
				id={`${id}-panel`}
				aria-labelledby={`${id}-${selected.id}`}
			>
				<h3 className={styles.title}>{selected.title}</h3>
				{boards === "loading" ? (
					<p className={styles.note} role="status">
						Loading the leaderboard…
					</p>
				) : boards === "error" ? (
					<p className={styles.note} role="status">
						Couldn't load the leaderboard right now. Try again
						later.
					</p>
				) : entries.length ? (
					<ol className={styles.list}>
						{entries.map((entry, place) => (
							<li key={place} className={styles.entry}>
								<span className={styles.rank}>{place + 1}</span>
								<span className={styles.name}>
									{entry.name}
								</span>
								<span className={styles.value}>
									{selected.value(entry.value)}
								</span>
							</li>
						))}
					</ol>
				) : (
					<p className={styles.empty}>No one yet. Be the first!</p>
				)}
				{canSave(run) && ranks && (
					<div className={styles.yours}>
						<p className={styles.entry}>
							<span className={styles.rank}>{rank}</span>
							<span className={styles.name}>Your run</span>
							<span className={styles.value}>
								{selected.value(selected.runValue(run))}
							</span>
						</p>
					</div>
				)}
			</section>
			<button type="button" className={shared.secondary} onClick={onBack}>
				<ArrowLeft size={18} aria-hidden="true" />
				{backLabel}
			</button>
		</>
	);
}

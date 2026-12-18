import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { SITE_URL } from "@/data/profile";
import { canSave, fetchRanks } from "@/projects/AreYouHuman/leaderboardApi";
import type { Ranks, Run } from "@/projects/AreYouHuman/leaderboardApi";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";

// How long the leaderboard gets to say where the run places before the result is copied
// without it.
const RANK_TIMEOUT_MS = 4000;

// "2m 07s"
function minutesAndSeconds(ms: number): string {
	const seconds = Math.round(ms / 1000);
	return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
}

// Where the run places in each of the leaderboard's lists, or null when the leaderboard
// can't say in time, or the run can't join it.
async function placements(run: Partial<Run>): Promise<Ranks | null> {
	if (!canSave(run)) return null;
	const timeout = new Promise<null>((done) =>
		setTimeout(() => done(null), RANK_TIMEOUT_MS),
	);
	try {
		return await Promise.race([fetchRanks(run), timeout]);
	} catch {
		return null;
	}
}

// The text that's copied, ready to paste in a chat. Each result says where it places,
// as "12#". The link at the end shows the game's preview card under it.
//   Verified in: 2m 07s · 12#
//   Typed: 82 WPM · 3#
//   3S Precision: 3.012s · 1#
//   https://pereira3.github.io/are-you-human
async function resultText(run: Partial<Run>): Promise<string> {
	const ranks = await placements(run);
	const line = (result: string, rank?: number) =>
		rank === undefined ? result : `${result} · ${rank}#`;
	return [
		line(
			`Verified in: ${minutesAndSeconds(run.totalMs ?? 0)}`,
			ranks?.fastest,
		),
		run.typingWpm !== undefined &&
			line(`Typed: ${Math.round(run.typingWpm)} WPM`, ranks?.typists),
		run.holdMs !== undefined &&
			line(
				`3S Precision: ${(run.holdMs / 1000).toFixed(3)}s`,
				ranks?.holds,
			),
		// Always the live site, even when copied from a local copy of it.
		`${SITE_URL}/are-you-human`,
	]
		.filter(Boolean)
		.join("\n");
}

// Copies the text. The text is handed over while it's still being made, so the browser
// still counts the copy as part of the click, even after asking the leaderboard.
async function copy(text: Promise<string>): Promise<void> {
	if (typeof ClipboardItem !== "undefined") {
		await navigator.clipboard.write([
			new ClipboardItem({
				"text/plain": text.then(
					(value) => new Blob([value], { type: "text/plain" }),
				),
			}),
		]);
	} else {
		await navigator.clipboard.writeText(await text);
	}
}

type State = "ready" | "copying" | "copied" | "failed";

const labels: Record<State, string> = {
	ready: "Copy result",
	copying: "Copying…",
	copied: "Copied",
	failed: "Couldn't copy",
};

// The result screen's "Copy result" button: the time, typing speed and 3-second hold,
// each with its place on the leaderboard, as text to share.
export function CopyResult({ run }: { run: Partial<Run> }) {
	const [state, setState] = useState<State>("ready");

	// "Copied" or "Couldn't copy" goes back to "Copy result" after a moment.
	useEffect(() => {
		if (state !== "copied" && state !== "failed") return;
		const timer = setTimeout(() => setState("ready"), 2000);
		return () => clearTimeout(timer);
	}, [state]);

	async function onClick() {
		setState("copying");
		try {
			await copy(resultText(run));
			setState("copied");
		} catch {
			setState("failed");
		}
	}

	return (
		<button
			type="button"
			className={shared.secondary}
			onClick={onClick}
			disabled={state === "copying"}
		>
			{state === "copied" ? (
				<Check size={18} aria-hidden="true" />
			) : (
				<Copy size={18} aria-hidden="true" />
			)}
			<span aria-live="polite">{labels[state]}</span>
		</button>
	);
}

import { useEffect, useRef, useState } from "react";
import { Dashboard } from "@/projects/SpotifyStats/Dashboard";
import {
	clearExport,
	ExportClosed,
	loadExport,
} from "@/projects/SpotifyStats/engine";
import { together } from "@/projects/SpotifyStats/pick";
import type { Picked } from "@/projects/SpotifyStats/pick";
import { StartScreen } from "@/projects/SpotifyStats/StartScreen";
import type { ExportSources, Summary } from "@/projects/SpotifyStats/types";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

// What the page is showing: the start screen (with why the last try failed, if it
// did), the wait while an export is read, or an open export (with why what the
// visitor tried to add to it wasn't, if so).
type Stage =
	| { kind: "start"; error?: string; justClosed?: boolean }
	// `adding`: to an export that was open, whose screen this wait replaced.
	| { kind: "loading"; adding: boolean }
	| { kind: "open"; summary: Summary; problem?: string };

function messageOf(error: unknown): string {
	// The engine's messages are written for the visitor (see engine.ts).
	return error instanceof Error && error.message
		? error.message
		: "This export couldn't be opened.";
}

// Spotify Stats: the visitor picks their Spotify data export, as the zips Spotify sent
// or as the folders they unpack to, and sees its statistics. Spotify sends the account
// data and the extended streaming history apart: both can be picked at once, or the
// second added to the first, and they are read as one export. Everything happens on their
// device: the export is read into this page's memory by the engine (a WebAssembly file
// of this site, running in a worker; see engine.ts), and what comes back lives only in
// this component's state. Nothing is
// uploaded, saved in the browser, or shared with the rest of the site, and closing the
// export, leaving the page or reloading it forgets it all.
export function SpotifyStats() {
	const [stage, setStage] = useState<Stage>({ kind: "start" });
	// Goes up with every export picked and every close, so one that finishes reading
	// after the visitor moved on is dropped instead of opening.
	const turn = useRef(0);
	// What the open export was read from, to read it again with more added: handles
	// to the visitor's files (never their contents), and how many picks they came in.
	// Kept in this page's memory only, and dropped when the export is closed.
	const opened = useRef<{ sources: ExportSources; picks: number } | null>(
		null,
	);

	// Leaving the page closes the export: the engine is stopped and its memory freed,
	// even in the middle of reading one.
	useEffect(() => {
		const turns = turn;
		return () => {
			turns.current++;
			clearExport();
		};
	}, []);

	// Opens what was picked. `before`: the export it is an addition to, which `source`
	// already includes, and which stays open as it was when the whole can't be read.
	async function open(
		source: Picked | Promise<Picked>,
		before: { sources: ExportSources; picks: number } | null = null,
	) {
		const summaryBefore = stage.kind === "open" ? stage.summary : null;
		// Known at once to be nothing that opens (not a zip, an empty folder): said
		// without the "Reading your export…" in between.
		if ("kind" in source && source.kind === "problem") {
			turn.current++;
			setStage(
				before && summaryBefore
					? {
							kind: "open",
							summary: summaryBefore,
							problem: source.message,
						}
					: { kind: "start", error: source.message },
			);
			return;
		}
		const mine = ++turn.current;
		setStage({ kind: "loading", adding: before !== null });
		try {
			const picked = await source;
			// The visitor left while a dropped folder was being listed: it isn't
			// given to the engine, which by now may be holding the next export.
			if (mine !== turn.current) return;
			if (picked.kind === "problem") throw new Error(picked.message);
			const picks = (before?.picks ?? 0) + 1;
			const sources = { zips: picked.zips, files: picked.files };
			const summary = await loadExport(sources);
			if (mine !== turn.current) return;
			opened.current = { sources, picks };
			setStage({ kind: "open", summary });
		} catch (error) {
			// The export was closed under this load, or the visitor moved on: nothing
			// to say.
			if (error instanceof ExportClosed || mine !== turn.current) return;
			// A failed load leaves nothing open: whatever the engine had is dropped.
			clearExport();
			if (before) {
				// What was open is read again, as it was, and the failure said there.
				try {
					const summary = await loadExport(before.sources);
					if (mine !== turn.current) return;
					setStage({
						kind: "open",
						summary,
						problem: messageOf(error),
					});
					return;
				} catch (again) {
					if (again instanceof ExportClosed || mine !== turn.current)
						return;
					clearExport();
				}
			}
			opened.current = null;
			setStage({ kind: "start", error: messageOf(error) });
		}
	}

	// Opens what was picked together with the export that is open.
	function add(picked: Picked) {
		const before = opened.current;
		if (!before) return open(picked);
		return open(
			picked.kind === "export"
				? together(before.sources, picked, before.picks + 1)
				: picked,
			before,
		);
	}

	function close() {
		turn.current++;
		opened.current = null;
		setStage({ kind: "start", justClosed: true });
		clearExport();
	}

	return (
		<div className={styles.stats}>
			{stage.kind === "open" ? (
				<Dashboard
					summary={stage.summary}
					problem={stage.problem}
					onAdd={(picked) => void add(picked)}
					onClose={close}
				/>
			) : (
				<StartScreen
					busy={stage.kind === "loading"}
					error={stage.kind === "start" ? stage.error : undefined}
					takeFocus={
						stage.kind === "start"
							? !!stage.justClosed
							: stage.kind === "loading" && stage.adding
					}
					onPick={(picked) => void open(picked)}
				/>
			)}
		</div>
	);
}

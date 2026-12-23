import { useEffect, useRef, useState } from "react";
import { Dashboard } from "@/projects/SpotifyStats/Dashboard";
import {
	clearExport,
	ExportClosed,
	loadExport,
	loadExportFolder,
} from "@/projects/SpotifyStats/engine";
import type { Picked } from "@/projects/SpotifyStats/pick";
import { StartScreen } from "@/projects/SpotifyStats/StartScreen";
import type { Summary } from "@/projects/SpotifyStats/types";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

// What the page is showing: the start screen (with why the last try failed, if it
// did), the wait while an export is read, or an open export.
type Stage =
	| { kind: "start"; error?: string; justClosed?: boolean }
	| { kind: "loading" }
	| { kind: "open"; summary: Summary };

// Spotify Stats: the visitor picks their Spotify data export, as the zip Spotify sent
// or as the folder it unpacks to, and sees its statistics. Everything happens on their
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

	// Leaving the page closes the export: the engine is stopped and its memory freed,
	// even in the middle of reading one.
	useEffect(() => {
		const turns = turn;
		return () => {
			turns.current++;
			clearExport();
		};
	}, []);

	// The zip's bytes, for the engine. A folder needs no such step: its files are read
	// by the worker, and only the ones the engine asks for.
	async function bytesOf(file: File): Promise<ArrayBuffer> {
		try {
			return await file.arrayBuffer();
		} catch {
			// The browser couldn't read it (moved, deleted, or too large for it).
			throw new Error(
				"Your browser couldn't read that file. Check that it's still there and try again.",
			);
		}
	}

	async function open(source: Picked | Promise<Picked>) {
		// Known at once to be nothing that opens (not a zip, an empty folder): said
		// without the "Reading your export…" in between.
		if ("kind" in source && source.kind === "problem") {
			turn.current++;
			setStage({ kind: "start", error: source.message });
			return;
		}
		const mine = ++turn.current;
		setStage({ kind: "loading" });
		try {
			const picked = await source;
			// The visitor left while a dropped folder was being listed or the zip was
			// being read: it isn't given to the engine, which by now may be holding
			// the next export.
			if (mine !== turn.current) return;
			if (picked.kind === "problem") throw new Error(picked.message);
			let summary: Summary;
			if (picked.kind === "zip") {
				const bytes = await bytesOf(picked.file);
				if (mine !== turn.current) return;
				summary = await loadExport(bytes);
			} else {
				summary = await loadExportFolder(picked.files);
			}
			if (mine === turn.current) setStage({ kind: "open", summary });
		} catch (error) {
			// The export was closed under this load, or the visitor moved on: nothing
			// to say.
			if (error instanceof ExportClosed || mine !== turn.current) return;
			// A failed load leaves nothing open: whatever the engine had is dropped.
			clearExport();
			setStage({
				kind: "start",
				// The engine's messages are written for the visitor (see engine.ts).
				error:
					error instanceof Error && error.message
						? error.message
						: "This export couldn't be opened.",
			});
		}
	}

	function close() {
		turn.current++;
		setStage({ kind: "start", justClosed: true });
		clearExport();
	}

	return (
		<div className={styles.stats}>
			{stage.kind === "open" ? (
				<Dashboard summary={stage.summary} onClose={close} />
			) : (
				<StartScreen
					busy={stage.kind === "loading"}
					error={stage.kind === "start" ? stage.error : undefined}
					takeFocus={stage.kind === "start" && !!stage.justClosed}
					onPick={(picked) => void open(picked)}
				/>
			)}
		</div>
	);
}

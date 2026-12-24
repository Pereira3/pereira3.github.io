import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { FileArchive } from "lucide-react";
import { canPickFolders, pickDropped } from "@/projects/SpotifyStats/pick";
import type { Picked } from "@/projects/SpotifyStats/pick";
import { FolderPicker, ZipPicker } from "@/projects/SpotifyStats/Pickers";
import page from "@/styles/Page.module.css";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

type StartScreenProps = {
	// True while an export is being read.
	busy: boolean;
	// Why the last one couldn't be opened, in words for the visitor.
	error?: string;
	// Puts the keyboard on the button, after an export was closed or while one is read
	// again with an addition: the button that was focused then ("Close export", "Add
	// a zip") is gone with the export's screen.
	takeFocus: boolean;
	// What the visitor picked. A drop takes a moment to list its folders, so it comes
	// as a promise, and the page shows it's busy meanwhile.
	onPick: (picked: Picked | Promise<Picked>) => void;
};

// Where the visitor gives their export, as the zips Spotify sent or as the folders
// they unpack to, one or several at once: dropped onto the box, or picked with one of
// the buttons.
// The page's title, description and privacy note are drawn above by ProjectPage.
export function StartScreen({
	busy,
	error,
	takeFocus,
	onPick,
}: StartScreenProps) {
	const input = useRef<HTMLInputElement>(null);
	const folderInput = useRef<HTMLInputElement>(null);
	// Decided once: it's about the device, which doesn't change under the page.
	const [folders] = useState(canPickFolders);
	const button = useRef<HTMLButtonElement>(null);
	// What the status line says, one step behind `busy`: a screen that starts out busy
	// (an addition to an open export) first shows the line empty and then fills it,
	// because screen readers announce a status that changes, not one that arrives full.
	const [reading, setReading] = useState(false);
	useEffect(() => {
		// On the next frame, once the empty line is on the page.
		const frame = requestAnimationFrame(() => setReading(busy));
		return () => cancelAnimationFrame(frame);
	}, [busy]);
	// True while a file is being dragged over the box.
	const [over, setOver] = useState(false);

	useEffect(() => {
		if (takeFocus) button.current?.focus();
	}, [takeFocus]);

	// An export that couldn't be opened: the next step is to pick another, so the keyboard
	// goes to the button, unless it's already somewhere of the visitor's choosing.
	useEffect(() => {
		const focused = document.activeElement;
		if (error && (!focused || focused === document.body))
			button.current?.focus();
	}, [error]);

	// Without this the browser refuses the drop, and opens the file as a page instead.
	function allowDrop(event: DragEvent) {
		event.preventDefault();
		if (!busy) setOver(true);
	}

	function drop(event: DragEvent) {
		event.preventDefault();
		setOver(false);
		if (!busy) onPick(pickDropped(event.dataTransfer));
	}

	return (
		<section className={styles.start} aria-label="Open your export">
			<div
				className={`${styles.drop} ${over ? styles.dropOver : ""}`}
				onDragEnter={allowDrop}
				onDragOver={allowDrop}
				onDragLeave={(event) => {
					// Moving over the button inside the box isn't leaving it.
					if (
						!event.currentTarget.contains(
							event.relatedTarget as Node,
						)
					)
						setOver(false);
				}}
				onDrop={drop}
			>
				<FileArchive
					className={styles.dropIcon}
					size={40}
					strokeWidth={1.5}
					aria-hidden="true"
				/>
				{/* Always on the page (and never display: none, which would take it out
				    of what screen readers follow), so they announce it when it fills in. */}
				<p className={styles.busy} role="status">
					{busy && reading && (
						<>
							<span
								className={styles.spinner}
								aria-hidden="true"
							/>
							Reading your export… A large one can take a moment.
						</>
					)}
				</p>
				{!busy && (
					<p className={styles.dropText}>
						{/* Without a folder button (phones, mostly) there's no folder
						    to drop either: only the zip is mentioned. */}
						{folders
							? "Drop your Spotify export here, as the zip or as the folder it unpacks to (both of them, if Spotify sent you two), or"
							: "Drop your Spotify zip here, or"}
					</p>
				)}
				{/* The buttons stay while an export is read, switched off: taking them
				    away would drop the keyboard's focus to the top of the page.
				    aria-disabled and not disabled, because a disabled button can't keep
				    focus either. */}
				<div className={styles.choices}>
					<button
						ref={button}
						type="button"
						className={styles.primary}
						aria-disabled={busy || undefined}
						onClick={() => {
							if (!busy) input.current?.click();
						}}
					>
						Choose your zip
					</button>
					{folders && (
						<button
							type="button"
							className={`${styles.secondary} ${styles.chooseFolder}`}
							aria-disabled={busy || undefined}
							onClick={() => {
								if (!busy) folderInput.current?.click();
							}}
						>
							Choose a folder
						</button>
					)}
				</div>
				{/* The real file pickers, opened by the buttons above. */}
				<ZipPicker ref={input} onPick={onPick} folders={folders} />
				{folders && <FolderPicker ref={folderInput} onPick={onPick} />}
			</div>

			{error && !busy && (
				<p className={styles.problem} role="alert">
					{/* The message may quote the export: it's shown as plain text. */}
					<strong>{error}</strong> Nothing was opened. You can try
					again with another {folders ? "zip or folder" : "zip"}.
				</p>
			)}

			<p className={styles.howTo}>
				How to get your export: in Spotify's{" "}
				<a
					className={page.textLink}
					href="https://www.spotify.com/account/privacy/"
					target="_blank"
					rel="noopener noreferrer"
				>
					Privacy settings
					<span className="visually-hidden">
						{" "}
						(opens in a new tab)
					</span>
				</a>
				, request your account data or extended streaming history.
				Spotify emails you a zip for each, usually within days.
				{folders
					? " Open them here as they are, or unzipped: both at once, or one now and the other added afterwards."
					: " Open them here as they are: both at once, or one now and the other added afterwards."}
			</p>
		</section>
	);
}

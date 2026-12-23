import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { FileArchive } from "lucide-react";
import {
	canPickFolders,
	pickDropped,
	pickFolder,
	pickZip,
} from "@/projects/SpotifyStats/pick";
import type { Picked } from "@/projects/SpotifyStats/pick";
import page from "@/styles/Page.module.css";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

type StartScreenProps = {
	// True while an export is being read.
	busy: boolean;
	// Why the last one couldn't be opened, in words for the visitor.
	error?: string;
	// Puts the keyboard on the button, after an export was closed: the button that was
	// focused then, "Close export", is gone.
	takeFocus: boolean;
	// What the visitor picked. A drop takes a moment to list its folders, so it comes
	// as a promise, and the page shows it's busy meanwhile.
	onPick: (picked: Picked | Promise<Picked>) => void;
};

// Where the visitor gives their export, as the zip Spotify sent or as the folder it
// unpacks to: dropped onto the box, or picked with one of the buttons.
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
					{busy && (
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
							? "Drop your Spotify export here, as the zip or as the folder it unpacks to, or"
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
				<input
					ref={input}
					type="file"
					accept=".zip,application/zip,application/x-zip-compressed"
					hidden
					tabIndex={-1}
					aria-label="Your Spotify export, a zip file"
					onChange={(event) => {
						const file = event.target.files?.[0];
						// Emptied, so picking the same file again counts as a new pick.
						event.target.value = "";
						if (file) onPick(pickZip(file, folders));
					}}
				/>
				{folders && (
					<input
						// The folder picker. React has no name for this switch, so it's
						// set on the element itself.
						ref={(element) => {
							folderInput.current = element;
							if (element) element.webkitdirectory = true;
						}}
						type="file"
						hidden
						tabIndex={-1}
						aria-label="Your Spotify export, as a folder"
						onChange={(event) => {
							// Handles to the files, not their contents: only the ones
							// the engine asks for are read (see engineWorker.ts).
							const picked = event.target.files
								? pickFolder(event.target.files)
								: null;
							event.target.value = "";
							if (picked) onPick(picked);
						}}
					/>
				)}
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
				Spotify emails you a zip, usually within days.
				{folders
					? " Open it here as it is, or unzipped."
					: " Open it here as it is."}
			</p>
		</section>
	);
}

import type { RefObject } from "react";
import { pickFolder, pickZips } from "@/projects/SpotifyStats/pick";
import type { Picked } from "@/projects/SpotifyStats/pick";

type PickerProps = {
	// Where the button that opens the picker finds it.
	ref: RefObject<HTMLInputElement | null>;
	onPick: (picked: Picked) => void;
};

// The real file picker behind a "choose your zip" button: hidden, and opened by the
// button's click. It takes one zip or several at once.
// `folders`: whether the page has a folder button to point to in its messages.
export function ZipPicker({
	ref,
	onPick,
	folders,
}: PickerProps & { folders: boolean }) {
	return (
		<input
			ref={ref}
			type="file"
			accept=".zip,application/zip,application/x-zip-compressed"
			multiple
			hidden
			tabIndex={-1}
			aria-label="Your Spotify export, as one zip file or several"
			onChange={(event) => {
				const zips = Array.from(event.target.files ?? []);
				// Emptied, so picking the same file again counts as a new pick.
				event.target.value = "";
				if (zips.length > 0) onPick(pickZips(zips, folders));
			}}
		/>
	);
}

// The same for a folder an export was unpacked to.
export function FolderPicker({ ref, onPick }: PickerProps) {
	return (
		<input
			// React has no name for the switch that makes this a folder picker, so
			// it's set on the element itself.
			ref={(element) => {
				ref.current = element;
				if (element) element.webkitdirectory = true;
			}}
			type="file"
			hidden
			tabIndex={-1}
			aria-label="Your Spotify export, as a folder"
			onChange={(event) => {
				// Handles to the files, not their contents: only the ones the engine
				// asks for are read (see engineWorker.ts).
				const picked = event.target.files
					? pickFolder(event.target.files)
					: null;
				event.target.value = "";
				if (picked) onPick(picked);
			}}
		/>
	);
}

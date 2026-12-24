import { useRef, useState } from "react";
import { FolderPlus, Plus } from "lucide-react";
import { canPickFolders } from "@/projects/SpotifyStats/pick";
import type { Picked } from "@/projects/SpotifyStats/pick";
import { FolderPicker, ZipPicker } from "@/projects/SpotifyStats/Pickers";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

type AddDataProps = {
	// What the visitor picked to open together with the export that is open.
	onAdd: (picked: Picked) => void;
};

// The buttons that add more of the visitor's data to the open export. Spotify sends
// the account data and the extended streaming history as separate zips, so the second
// one is added here and both are read again as one export.
export function AddData({ onAdd }: AddDataProps) {
	const zipInput = useRef<HTMLInputElement>(null);
	const folderInput = useRef<HTMLInputElement>(null);
	// Decided once: it's about the device, which doesn't change under the page.
	const [folders] = useState(canPickFolders);

	return (
		<>
			<button
				type="button"
				className={styles.secondary}
				onClick={() => zipInput.current?.click()}
			>
				<Plus size={16} aria-hidden="true" />
				Add a zip
			</button>
			{folders && (
				<button
					type="button"
					className={styles.secondary}
					onClick={() => folderInput.current?.click()}
				>
					<FolderPlus size={16} aria-hidden="true" />
					Add a folder
				</button>
			)}
			<ZipPicker ref={zipInput} onPick={onAdd} folders={folders} />
			{folders && <FolderPicker ref={folderInput} onPick={onAdd} />}
		</>
	);
}

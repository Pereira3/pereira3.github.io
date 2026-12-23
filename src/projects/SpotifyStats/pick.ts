// Turns what the visitor picked or dropped into something the engine can open: one
// zip, or the files of an unpacked export with their paths.
//
// Nothing here reads a file's contents. Folders are only listed, and each file comes
// out as a File, which is the browser's handle to it (its name and size).
import type { ExportFile } from "./types.ts";

export type Picked =
	| { kind: "zip"; file: File }
	| { kind: "folder"; files: ExportFile[] }
	// Nothing that can be opened, with why, in words for the visitor.
	| { kind: "problem"; message: string };

// The most files and folders looked at. An export has a few dozen; someone who drops
// their whole Documents folder gets an answer at once instead of a long wait. It is
// the engine's own limit (max_entries in spotify-stats/crates/core/src/archive.rs),
// which is the one that counts: this copy only spares the listing.
const MAX_ENTRIES = 5000;
// How many folders deep the listing goes. An export is two deep; this leaves room for
// one dropped inside a few folders, and ends a folder that loops back on itself.
const MAX_DEPTH = 8;

const TOO_MANY =
	"That folder holds too many files to be a Spotify export. Pick the folder your Spotify zip unpacked to.";

// Thrown while listing, caught in this file: its message is for the visitor.
class Problem extends Error {}

// Spotify sends a .zip. Browsers name its type in a few ways, or not at all, so the
// file's name counts too. Whether it really is a zip, and a Spotify one, is for the
// engine to say.
function looksLikeZip(file: { name: string; type?: string }): boolean {
	return (
		/\.zip$/i.test(file.name) ||
		file.type === "application/zip" ||
		file.type === "application/x-zip-compressed"
	);
}

// By path, so an export reads the same whatever order the browser listed it in.
function sorted(files: ExportFile[]): ExportFile[] {
	return files.sort((a, b) =>
		a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
	);
}

// What "Choose your zip" gave. `folders`: whether the page has a "Choose a folder"
// button to point to (see canPickFolders).
// The engine's own limit for a zip (see spotify-stats/crates/core/src/archive.rs),
// checked here first: the page would otherwise read the whole file into memory to
// find out.
const MAX_ZIP_BYTES = 2 * 1024 ** 3;

export function pickZip(file: File, folders: boolean): Picked {
	if (looksLikeZip(file) && file.size > MAX_ZIP_BYTES)
		return {
			kind: "problem",
			message:
				"That zip is too large to be a Spotify export. Pick the .zip Spotify emailed you.",
		};
	if (looksLikeZip(file)) return { kind: "zip", file };
	return {
		kind: "problem",
		message: folders
			? "That file isn't a zip. Pick the .zip Spotify emailed you, or use Choose a folder if you unpacked it."
			: "That file isn't a zip. Pick the .zip Spotify emailed you.",
	};
}

// What "Choose a folder" gave: every file under the folder, each with its path from
// the folder down.
export function pickFolder(list: FileList): Picked {
	if (list.length === 0)
		return { kind: "problem", message: "That folder has no files in it." };
	if (list.length > MAX_ENTRIES)
		return { kind: "problem", message: TOO_MANY };
	return {
		kind: "folder",
		files: sorted(
			Array.from(list, (file) => ({
				path: file.webkitRelativePath || file.name,
				file,
			})),
		),
	};
}

// A folder's entries. The browser hands them over in batches (of 100, in Chrome), so
// it is asked again until a batch comes back empty. `room` is how many more entries an
// export may still have: past it the listing stops with a Problem, before asking for
// the next batch, so a folder of 200,000 photos is turned down at once.
async function entriesOf(
	folder: FileSystemDirectoryEntry,
	room: number,
): Promise<FileSystemEntry[]> {
	const reader = folder.createReader();
	const all: FileSystemEntry[] = [];
	for (;;) {
		const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
			reader.readEntries(resolve, reject),
		);
		if (batch.length === 0) return all;
		all.push(...batch);
		if (all.length > room) throw new Problem(TOO_MANY);
	}
}

// Every file under the dropped entries, folders opened all the way down. It stops,
// with a Problem, as soon as there are more entries than an export can have.
async function filesUnder(
	dropped: FileSystemEntry[],
): Promise<FileSystemFileEntry[]> {
	const found: FileSystemFileEntry[] = [];
	let seen = 0;
	async function look(entries: FileSystemEntry[], depth: number) {
		for (const entry of entries) {
			if (++seen > MAX_ENTRIES) throw new Problem(TOO_MANY);
			if (entry.isFile) found.push(entry as FileSystemFileEntry);
			else if (entry.isDirectory && depth < MAX_DEPTH)
				await look(
					await entriesOf(
						entry as FileSystemDirectoryEntry,
						MAX_ENTRIES - seen,
					),
					depth + 1,
				);
		}
	}
	await look(dropped, 0);
	return found;
}

function fileOf(entry: FileSystemFileEntry): Promise<File> {
	return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function gather(
	entries: FileSystemEntry[],
	loose: File[],
): Promise<Picked> {
	if (entries.length + loose.length === 0)
		return {
			kind: "problem",
			message:
				"That wasn't a file or a folder. Drop the zip Spotify emailed you, or the folder it unpacks to.",
		};
	// Zips dropped on their own (a stray PDF beside them doesn't matter): one is
	// opened as a zip. Next to a folder or to history files, a zip is just one more
	// file of an unpacked export, and the engine leaves it unopened.
	const top = [...entries.filter((entry) => entry.isFile), ...loose];
	const zips = top.filter(looksLikeZip);
	const unpacked =
		entries.some((entry) => entry.isDirectory) ||
		top.some((item) => /\.json$/i.test(item.name));
	if (zips.length > 0 && !unpacked) {
		if (zips.length > 1)
			return {
				kind: "problem",
				message:
					"Those are several zips. Open them one at a time, or unpack them into one folder and open that.",
			};
		const zip = zips[0];
		// With the same size check as a zip picked with the button.
		return pickZip(
			zip instanceof File
				? zip
				: await fileOf(zip as FileSystemFileEntry),
			true,
		);
	}
	const files: ExportFile[] = loose.map((file) => ({
		path: file.name,
		file,
	}));
	for (const entry of await filesUnder(entries))
		files.push({
			// "/folder/file.json": without the first slash, it is a path inside what
			// was dropped, which is what the engine expects.
			path: entry.fullPath.replace(/^\/+/, ""),
			file: await fileOf(entry),
		});
	if (files.length === 0)
		return { kind: "problem", message: "That folder has no files in it." };
	return { kind: "folder", files: sorted(files) };
}

// What was dropped on the box: a zip, a folder, or several of either.
// The dropped items can only be asked what they are while the drop is happening, so
// that part runs before this function returns; listing the folders comes after.
export function pickDropped(data: DataTransfer): Promise<Picked> {
	const entries: FileSystemEntry[] = [];
	const loose: File[] = [];
	for (const item of Array.from(data.items)) {
		if (item.kind !== "file") continue;
		// Browsers without folder drops still give the file itself.
		const entry =
			typeof item.webkitGetAsEntry === "function"
				? item.webkitGetAsEntry()
				: null;
		if (entry) entries.push(entry);
		else {
			const file = item.getAsFile();
			if (file) loose.push(file);
		}
	}
	return gather(entries, loose).catch((error: unknown): Picked => ({
		kind: "problem",
		message:
			error instanceof Problem
				? error.message
				: // The browser refused to list a folder or hand over a file.
					"Your browser couldn't read what you dropped. Check that it's still there, or pick it with a button instead.",
	}));
}

// Whether "Choose a folder" would work. Phones and tablets know the folder option but
// most of them open a plain file picker for it, which can't pick a folder: there the
// button is left out, and the zip opens as it is.
export function canPickFolders(): boolean {
	return (
		"webkitdirectory" in HTMLInputElement.prototype &&
		!window.matchMedia("(pointer: coarse)").matches
	);
}

// The types of the engine's generated loader (engine/spotify_stats_wasm.js, written
// by `npm run build:engine`). Written by hand, so type-checking works before the engine
// is built. They mirror the functions in spotify-stats/crates/wasm/src/lib.rs.
declare module "*/engine/spotify_stats_wasm.js" {
	// Downloads and starts the WebAssembly file. Call once, before anything else.
	export default function init(options: {
		module_or_path: string | URL;
	}): Promise<unknown>;
	// Reads an export from the bytes of its zip; answers with a Summary as JSON.
	// Throws an Error whose message can be shown to the visitor.
	export function load(bytes: Uint8Array): string;
	// Takes a ReportFilter as JSON; answers with a Report as JSON. Throws like load.
	export function report(filter: string): string;
	// An export in pieces (zips, and the files of unpacked folders), read as one.
	// begin_files starts one (and forgets any export that was open).
	export function begin_files(): void;
	// Announces a file by its path and size, before any file is read. True means the
	// engine wants its contents; false means the file must not be read. Throws like
	// load (too many files, too much data), which ends the folder.
	export function list_file(path: string, size: number): boolean;
	// A whole zip, as one of the pieces. Throws like load, which ends the export.
	export function add_zip(bytes: Uint8Array): void;
	// The contents of a file list_file answered true for. Throws for any other file.
	export function add_file(path: string, bytes: Uint8Array): void;
	// Ends the folder; answers with a Summary as JSON. Throws like load.
	export function finish_files(): string;
	// Forgets the export, and a folder that was on its way in.
	export function clear(): void;
}

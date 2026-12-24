// The Spotify Stats engine, run off the page's main thread so reading a large export
// never freezes the page. This worker is the only place the export exists: the page
// hands it handles to the zips and to the files of unpacked folders, and gets back
// plain numbers and names (see types.ts).
//
// Nothing here talks to the network. The only download is the engine's own .wasm file,
// from this site, and that file can't reach the network at all: the only things it
// takes from the browser are a way to raise an error and a table for text.
import init, {
	add_file,
	add_zip,
	begin_files,
	clear,
	finish_files,
	list_file,
	load,
	report,
} from "./engine/spotify_stats_wasm.js";
import wasmUrl from "./engine/spotify_stats_wasm_bg.wasm?url";
import type { EngineReply, EngineRequest, ExportSources } from "./types.ts";

// Started on the first message and shared by the ones after it.
let ready: Promise<unknown> | null = null;

// A zip's bytes. The zip is the visitor's own pick, so one that can't be read is said,
// in words for them (a plain Error: see failure below).
async function bytesOf(zip: File): Promise<Uint8Array> {
	try {
		return new Uint8Array(await zip.arrayBuffer());
	} catch {
		// Moved, deleted, or too large for this browser.
		throw new Error(
			"Your browser couldn't read that zip. Check that it's still there and try again.",
		);
	}
}

// Reads an export: one zip, or several zips and unpacked folders as one export. The
// engine decides everything about the separate files from each one's path and size
// alone: which it wants, which are too large, when there are too many.
// This function reads the contents of the files it asked for and of no other, so
// search history, account details, payments and the rest are never opened: the engine
// only ever learns their names and sizes. Inside a zip the engine does the same.
async function loadExport({ zips, files }: ExportSources): Promise<unknown> {
	// The common case, and the engine's messages speak of "this zip".
	if (zips.length === 1 && files.length === 0)
		return JSON.parse(load(await bytesOf(zips[0])));
	begin_files();
	try {
		// Every file is announced before any is read, so a folder that is too large,
		// or isn't an export at all, is turned down without reading anything.
		const wanted = files.filter(({ path, file }) =>
			list_file(path, file.size),
		);
		// One at a time: only one zip's or file's contents are in memory beside the
		// engine's.
		for (const zip of zips) add_zip(await bytesOf(zip));
		for (const { path, file } of wanted) {
			let bytes: Uint8Array;
			try {
				bytes = new Uint8Array(await file.arrayBuffer());
			} catch {
				// Moved, locked or not downloaded yet (a cloud folder): the file is
				// left out, as a broken entry of a zip would be. The engine lists it
				// as "could not be read", and the rest of the export still opens.
				continue;
			}
			add_file(path, bytes);
		}
		// The engine's results are JSON text: export names arrive as plain strings.
		return JSON.parse(finish_files());
	} catch (error) {
		// A failed load leaves nothing in the engine, whoever failed.
		clear();
		throw error;
	}
}

function answer(request: EngineRequest): unknown {
	switch (request.type) {
		case "load":
			return loadExport(request);
		case "report":
			return JSON.parse(report(JSON.stringify(request.filter)));
	}
}

// The engine's own errors (a file that isn't a zip, a folder with no history, a filter
// it can't read) are plain Errors with a sentence for the visitor, and leave it usable.
// Anything else is a crash inside it (out of memory, most likely) and leaves it
// unusable: the page is told to throw this worker away. That error's own message is for
// developers, so it isn't passed on.
function failure(id: number, error: unknown): EngineReply {
	if (error instanceof Error && error.constructor === Error) {
		return { id, ok: false, fatal: false, error: error.message };
	}
	return {
		id,
		ok: false,
		fatal: true,
		error: "Something went wrong while reading this export. It may be too large for this browser's memory.",
	};
}

async function reply(request: EngineRequest): Promise<EngineReply> {
	ready ??= init({ module_or_path: wasmUrl });
	try {
		await ready;
	} catch {
		// The engine's file didn't download or didn't start. Fatal, so the page
		// starts a new worker, which tries again, on its next call.
		return {
			id: request.id,
			ok: false,
			fatal: true,
			error: "Spotify Stats couldn't start. Reload the page and try again.",
		};
	}
	try {
		return { id: request.id, ok: true, result: await answer(request) };
	} catch (error) {
		return failure(request.id, error);
	}
}

// Requests are answered one after the other, in the order they came. Reading a folder
// waits on the browser between files, and nothing else may reach the engine in those
// gaps.
let queue: Promise<void> = Promise.resolve();

self.addEventListener("message", (event: MessageEvent<EngineRequest>) => {
	const request = event.data;
	queue = queue.then(async () => self.postMessage(await reply(request)));
});

// Talks to the Spotify Stats engine, which runs in a worker (see engineWorker.ts).
// The export never leaves the visitor's device: the zip's bytes, or the handles to an
// unpacked export's files, go from the page to the worker, and only the numbers and
// names the screens show come back.
import type {
	EngineReply,
	EngineRequest,
	ExportFile,
	Report,
	ReportFilter,
	Summary,
} from "./types.ts";

// What each kind of request sends, besides its id.
type Call =
	| { type: "load"; bytes: ArrayBuffer }
	| { type: "loadFolder"; files: ExportFile[] }
	| { type: "report"; filter: ReportFilter };

type Waiting = {
	resolve: (result: unknown) => void;
	reject: (error: Error) => void;
};

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, Waiting>();

// What a call still waiting for its answer is rejected with when the export is closed
// under it (see clearExport). The visitor asked for that, or left the page, so it's
// nothing to show them: callers tell it apart from a real failure and stay silent.
// The engine crashed while answering (out of memory, usually). The export it held is
// gone with it, so asking again can't work: only opening the export again can.
export class EngineCrashed extends Error {
	constructor(message: string) {
		super(message);
		this.name = "EngineCrashed";
	}
}

export class ExportClosed extends Error {
	constructor() {
		super("The export was closed.");
		this.name = "ExportClosed";
	}
}

// Stops the worker, which frees the export and everything computed from it, and fails
// whatever was still waiting for an answer.
// What the engine said when it crashed, until another export is opened or this one
// is closed.
let crashed: string | null = null;

function stop(reason: Error) {
	worker?.terminate();
	worker = null;
	for (const { reject } of waiting.values()) reject(reason);
	waiting.clear();
}

function start(): Worker {
	const started = new Worker(new URL("./engineWorker.ts", import.meta.url), {
		type: "module",
	});
	started.addEventListener("message", (event: MessageEvent<EngineReply>) => {
		const reply = event.data;
		const request = waiting.get(reply.id);
		if (!request) return;
		waiting.delete(reply.id);
		if (reply.ok) {
			request.resolve(reply.result);
			return;
		}
		request.reject(
			reply.fatal
				? new EngineCrashed(reply.error)
				: new Error(reply.error),
		);
		// The engine can't be used after a crash, and the export went with it: until
		// another is opened, reports are answered with the crash (see getReport).
		if (reply.fatal) {
			crashed = reply.error;
			stop(new EngineCrashed(reply.error));
		}
	});
	// The worker itself failed to load or run (a missing file, a browser without
	// WebAssembly).
	started.addEventListener("error", () => {
		stop(new Error("Spotify Stats couldn't start in this browser."));
	});
	return started;
}

function call<Result>(request: Call, transfer: Transferable[] = []) {
	return new Promise<Result>((resolve, reject) => {
		worker ??= start();
		const id = nextId++;
		waiting.set(id, {
			resolve: (result) => resolve(result as Result),
			reject,
		});
		const message: EngineRequest = { id, ...request };
		try {
			worker.postMessage(message, transfer);
		} catch {
			// What was picked couldn't be handed over (a buffer that was already given
			// away).
			waiting.delete(id);
			reject(new Error("This couldn't be opened. Pick it again."));
		}
	});
}

// Reads an export from the bytes of the zip Spotify sent (for example
// `await file.arrayBuffer()`). The bytes are handed over, not copied: the buffer is
// empty afterwards. Opening another export replaces the first.
// Rejects with an Error whose message can be shown as it is.
export function loadExport(bytes: ArrayBuffer): Promise<Summary> {
	crashed = null;
	return call<Summary>({ type: "load", bytes }, [bytes]);
}

// Reads an export that was unpacked: every file of the folder the visitor picked, with
// its path inside it. Only handles are handed over. The worker shows the engine every
// path and size, and reads the contents of the files the engine asks for (the
// streaming history, playlists and library), one at a time. No other file is read.
// Opening another export replaces the first. Rejects like loadExport.
export function loadExportFolder(files: ExportFile[]): Promise<Summary> {
	crashed = null;
	return call<Summary>({ type: "loadFolder", files });
}

// Every stat for a filter. Needs an export loaded first. Asking again with the same
// period, content and time zone (a search, a click on an artist) is quick: the engine
// keeps the last filter's numbers.
export function getReport(filter: ReportFilter): Promise<Report> {
	if (crashed !== null) return Promise.reject(new EngineCrashed(crashed));
	return call<Report>({ type: "report", filter });
}

// Closes the export, at once: the worker is stopped, which ends whatever it was doing
// (a zip or a folder half read included) and gives the export's memory back to the browser.
// Nothing of the export remains afterwards. The worker isn't asked first: its answer
// would wait behind the work in progress, and an export picked in the meantime would
// be stopped along with it. The next call starts a new worker.
// Calls still waiting are rejected with ExportClosed.
export function clearExport(): void {
	crashed = null;
	stop(new ExportClosed());
}

// The visitor's time zone, as the name the engine expects ("Europe/Lisbon").
export function localTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

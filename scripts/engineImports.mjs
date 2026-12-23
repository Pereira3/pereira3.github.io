// The check that the built Spotify Stats engine cannot reach the network, run by
// buildEngine.mjs on every build (so on every deploy).
//
// A WebAssembly module can do nothing outside itself except through what it imports
// from the page: no import for fetch or a socket means no way to send anything. So the
// engine's imports are held to a fixed list, and a change in the Rust or its
// dependencies that asks the browser for anything more fails the build here.

// Where wasm-bindgen's loader puts everything it hands to the module.
const GLUE_MODULE = "./spotify_stats_wasm_bg.js";

// Everything the engine may take from the browser: a way to make an Error (to report a
// bad file), and the setup of the table wasm-bindgen keeps JavaScript values in.
// wasm-bindgen ends the first name with a hash that changes with its version.
const ALLOWED = [
	/^__wbg_Error_[0-9a-f]+$/,
	/^__wbindgen_init_externref_table$/,
];

// Browser features that send or store data. The loader has no business naming any of
// them, whatever the imports look like.
const FORBIDDEN =
	/\b(WebSocket|XMLHttpRequest|EventSource|sendBeacon|WebTransport|RTCPeerConnection|importScripts|indexedDB|localStorage|sessionStorage|BroadcastChannel|caches|cookie)\b/g;

// The loader's one download: the engine's own .wasm file, from this site.
const OWN_FETCH = "module_or_path = fetch(module_or_path);";

const allowed = (name) => ALLOWED.some((pattern) => pattern.test(name));

// What is wrong with a built engine, as sentences; none when it is as expected.
// `wasm` is the bytes of the .wasm file and `glue` the text of the loader next to it.
export function engineImportProblems(wasm, glue) {
	const problems = [];

	// What the module itself asks for: the ground truth.
	const wanted = WebAssembly.Module.imports(new WebAssembly.Module(wasm));
	for (const { module, name, kind } of wanted) {
		if (module !== GLUE_MODULE || kind !== "function" || !allowed(name)) {
			problems.push(
				`the .wasm file imports ${kind} "${name}" from "${module}"`,
			);
		}
	}

	// What the loader hands over: the same names and nothing more.
	const start = glue.indexOf("function __wbg_get_imports()");
	const end = glue.indexOf("\n}\n", start);
	if (start < 0 || end < 0) {
		problems.push(
			"the loader's list of imports (__wbg_get_imports) wasn't found",
		);
	} else {
		const body = glue.slice(start, end);
		const given = [
			...body.matchAll(
				/^\s*["']?([\w$]+)["']?\s*:\s*(?:async\s+)?function\b/gm,
			),
		].map((match) => match[1]);
		for (const name of given) {
			if (!allowed(name))
				problems.push(`the loader gives the engine "${name}"`);
		}
		const modules = [...body.matchAll(/^\s*"([^"]+)":\s*\w+,?$/gm)].map(
			(match) => match[1],
		);
		if (modules.length !== 1 || modules[0] !== GLUE_MODULE) {
			problems.push(
				`the loader gives the engine modules other than "${GLUE_MODULE}": ${modules.join(", ") || "none found"}`,
			);
		}
		if (
			given.length !== wanted.length ||
			wanted.some(({ name }) => !given.includes(name))
		) {
			problems.push(
				"the loader's imports and the .wasm file's imports don't match",
			);
		}
	}

	for (const name of new Set(glue.match(FORBIDDEN) ?? [])) {
		problems.push(`the loader mentions ${name}`);
	}
	const fetches = glue.match(/\bfetch\s*\(/g)?.length ?? 0;
	if (fetches !== 1 || !glue.includes(OWN_FETCH)) {
		problems.push(
			`the loader calls fetch ${fetches} time(s); only the one that loads the engine's own file is expected`,
		);
	}

	return problems;
}

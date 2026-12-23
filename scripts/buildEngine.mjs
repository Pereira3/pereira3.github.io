// Builds the Spotify Stats engine: the Rust in spotify-stats/ compiled to WebAssembly,
// plus the small JavaScript file that loads it, into src/projects/SpotifyStats/engine.
// That folder is generated (it's in .gitignore): run `npm run build:engine` after
// changing the Rust, and before `npm run build` on a fresh copy of the repo.
//
// Needs Rust with the wasm32-unknown-unknown target, and wasm-bindgen-cli in exactly
// the version of the wasm-bindgen crate in spotify-stats/Cargo.lock (the two refuse to
// work together otherwise):
//   rustup target add wasm32-unknown-unknown
//   cargo install wasm-bindgen-cli --version <that version> --locked
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { engineImportProblems } from "./engineImports.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const rust = join(root, "spotify-stats");
const out = join(root, "src", "projects", "SpotifyStats", "engine");
const built = join(
	rust,
	"target",
	"wasm32-unknown-unknown",
	"release",
	"spotify_stats_wasm.wasm",
);

function run(command, args) {
	try {
		execFileSync(command, args, { cwd: rust, stdio: "inherit" });
	} catch (error) {
		// A missing program is the likely first-time problem, so say how to get it.
		if (error.code === "ENOENT") {
			console.error(
				`\nCouldn't find "${command}". See the top of scripts/buildEngine.mjs for what to install.`,
			);
		}
		process.exit(1);
	}
}

// The version of the wasm-bindgen crate the engine was built with.
function lockedVersion() {
	const lock = readFileSync(join(rust, "Cargo.lock"), "utf8");
	return /name = "wasm-bindgen"\r?\nversion = "([^"]+)"/.exec(lock)?.[1];
}

// --locked: build with exactly the crates in Cargo.lock, never newer ones.
run("cargo", [
	"build",
	"--locked",
	"-p",
	"spotify-stats-wasm",
	"--release",
	"--target",
	"wasm32-unknown-unknown",
]);

// Start clean, so a file from an older build can't linger and be published.
rmSync(out, { recursive: true, force: true });

// --target web: a plain ES module that loads the .wasm file itself, with no bundler
// plugin. --no-typescript: the types are written by hand in engineGlue.d.ts, so
// type-checking doesn't depend on generated files.
console.log(`wasm-bindgen (Cargo.lock has ${lockedVersion() ?? "no version"})`);
run("wasm-bindgen", [
	"--target",
	"web",
	"--no-typescript",
	"--out-dir",
	out,
	built,
]);

const wasm = join(out, "spotify_stats_wasm_bg.wasm");

// The engine must not be able to reach the network. This is the check that enforces
// it: the build stops if the engine asks the browser for anything beyond the short
// list in engineImports.mjs. The files are removed, so a failed build can't be published.
const problems = engineImportProblems(
	readFileSync(wasm),
	readFileSync(join(out, "spotify_stats_wasm.js"), "utf8"),
);
if (problems.length > 0) {
	rmSync(out, { recursive: true, force: true });
	console.error(
		`\nThe engine was NOT built: it takes more from the browser than it is allowed to.\n${problems
			.map((problem) => `  - ${problem}`)
			.join(
				"\n",
			)}\nIt may only import a way to raise an error and wasm-bindgen's table setup (see\nscripts/engineImports.mjs). A dependency or feature added in spotify-stats/ (js-sys,\nweb-sys, getrandom's "wasm_js"...) is the likely cause: take it out.`,
	);
	process.exit(1);
}
console.log(
	"Imports checked: the engine takes nothing from the browser but its two helpers.",
);

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
console.log(
	`Engine built: ${kb(statSync(wasm).size)} (${kb(gzipSync(readFileSync(wasm)).length)} gzipped)`,
);

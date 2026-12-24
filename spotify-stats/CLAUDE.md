# spotify-stats

The Rust engine of the website's Spotify Stats page (`/spotify-stats`): people open their Spotify data export (the .zip, or the folder it unpacks to) and see every stat it allows, computed entirely on their own device. It lives in the `spotify-stats/` folder of the website repository, which is public. The page itself (React, in the site's design) is in `src/projects/SpotifyStats`.

## Stack

- Rust compiled to WebAssembly, run by the page in a background worker. The page's screens and charts are the site's own React and CSS, not Rust.
- The engine makes **no network connections** and must never send any part of an export anywhere. Do not add dependencies (or dependency features) that open sockets or make requests. The page may only load the site's own static files, and must keep an export's data in memory: never in storage, and never passed to the site's account or leaderboard code.
- Input: the visitor picks their zip, or the folder it unpacks to, or drops either on the page; several at once, or one added to an open export, are read together as one export (the page keeps the handles of the picked files in memory to read them again, never their contents). It is read in the browser's memory. For a folder, the page gives the engine every file's path and size, and reads only the files the engine asks for (`list_file` answers `true`): the contents of every other file must never be read.
- Nothing is written anywhere, except the files a visitor asks the page to download: a list of tracks (CSV) and the summary card (PNG), built in memory from the statistics. The page never connects to Spotify.

## Rules

### 1. The owner's personal export stays outside this repository

- The owner has their own Spotify export as a sample to learn the format and test with. It contains personal data and is kept in a folder outside this repository. Ask the owner for its path when a real-data check is needed.
- It must never be copied into this repository, committed, pushed, uploaded, put into the app or into test fixtures, or sent anywhere.
- `spotify-stats/.gitignore` and the repository's root `.gitignore` block the usual export names (the root one in every folder, along with any `.zip`) as a safeguard; both must stay.
- For tests, generate small fake samples with the same structure (`crates/fixtures`). Never derive fixtures from real records.
- When showing records from it (chat, docs, issues, commit messages), mask IPs, names, locations and search queries. Prefer aggregates.

### 2. Every export (zip or folder) and its contents are untrusted input

This applies to the owner's export and to users' exports alike.

- Limit sizes (per entry and total uncompressed) and entry counts.
- Reject paths that escape the folder (absolute paths, `..`, drive letters, symlinks).
- Never execute anything from a zip.
- Show text from them only as plain text (no markup interpretation, no links opened). Text from an export must never reach the page as HTML.

### 3. Git identity

- Use a repo-local git identity only, never `--global`:
  `Pereira3 <95077144+Pereira3@users.noreply.github.com>`
- Never commit or push unless the owner asks.

## Layout and commands

Run cargo from inside `spotify-stats/`.

- `crates/core`: archive reading (limits live in `archive.rs`), parsing, model, stats.
- `crates/wasm`: the engine the website runs (`src/projects/SpotifyStats` in the site): reads a zip, or an unpacked export file by file, from memory and answers with JSON for the site's own screens. Built by `npm run build:engine` from the repository root. It has no `js-sys` or `web-sys`, so it cannot reach the network; keep it that way. This is enforced on every build: `scripts/buildEngine.mjs` fails if the built engine imports anything from the browser beyond an Error constructor and wasm-bindgen's table setup (the list is in `scripts/engineImports.mjs`). `report.rs` and the site's `types.ts` describe the same data and change together.
- `crates/fixtures`: fake-export generator, the only source of test data.
- Do not run `cargo fmt`: the Rust is formatted by hand with long lines, and rustfmt would rewrite every file.
- `cargo test --workspace`; `cargo clippy --workspace --all-targets -- -D warnings`.
- Fake export for manual trials: `cargo run -p spotify-stats-fixtures -- <out.zip>` (write it outside the repo).
- Aggregates-only check of an export (prints no names): `cargo run --release -p spotify-stats-core --example summary -- <zip or folder>`.
- `deny.toml` lists network-capable crates (and `js-sys`, `web-sys`) the engine must not depend on. It is an extra check that nothing runs automatically: run `cargo deny check bans` by hand after changing dependencies (needs cargo-deny installed).

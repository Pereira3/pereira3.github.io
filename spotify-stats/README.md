# Spotify Stats engine

The Rust behind the website's [Spotify Stats](../src/projects/SpotifyStats) page: it reads a Spotify data export (the `.zip`, or the folder it unpacks to) and computes every stat the page shows. It is compiled to WebAssembly and runs in the visitor's browser, in a background worker, so an export never leaves their device.

- **No network.** The engine cannot connect anywhere: it has no networking code, and every build checks that the compiled engine asks the browser for nothing it could send data with (`scripts/buildEngine.mjs` stops otherwise).
- **Nothing written.** The export is read into memory and forgotten when the page closes.

## What it reads and what it ignores

|                                         |                                                                                                                                                                                                                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Read**                                | When you played something and for how long; track, artist, album, podcast and audiobook names; country code; device type; how a play started and ended; shuffle, skip, offline and private-session flags; playlists and saved library. A track's Spotify id is kept too, for the links of "Make a playlist". |
| **Skipped while reading, never stored** | IP addresses, user name, user agent, the Spotify addresses of episodes, audiobooks and playlists, offline timestamps.                                                                                                                                                                                        |
| **Never opened**                        | Search queries, account details, payments, inferences, follows, and every other file in the export (the page lists their names, never their contents).                                                                                                                                                       |

Every export is treated as untrusted, zip or folder alike: sizes, entry counts and compression ratios are limited, paths that leave the folder are rejected, nothing is extracted to disk or executed, and all text is handed to the page as plain text. For a folder, the page tells the engine every file's path and size, and reads only the files the engine asks for.

## How things are counted

- **Time** adds up every millisecond played.
- A **play** is a stream of 30 seconds or more.
- Days and hours follow the visitor's time zone.
- A **track** is identified by artist and title.
- A **session** is a run of streams with no gap longer than 30 minutes.

## Building and testing

From the repository root, `npm run build:engine` compiles the engine into `src/projects/SpotifyStats/engine` (see `scripts/buildEngine.mjs` for what it needs). From this folder:

```
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
```

`deny.toml` lists network-capable crates the engine must not depend on. It is an extra check run by hand with [cargo-deny](https://github.com/EmbarkStudios/cargo-deny) (`cargo deny check bans`); the build and the deploy do not run it.

Tests only ever use fake exports. To make one for trying the page (write it outside the repository):

```
cargo run -p spotify-stats-fixtures -- ../../fake-export.zip
```

Layout:

- `crates/core`: safe reading of a zip or of separate files, parsing, the data model and all stats.
- `crates/wasm`: what the page calls (`load` for a zip; `begin_files`, `list_file`, `add_file`, `finish_files` for a folder; `report`, `clear`) and the shape of what it gets back, mirrored in `src/projects/SpotifyStats/types.ts`.
- `crates/fixtures`: generator of fake exports for tests and trials.

Not affiliated with Spotify.

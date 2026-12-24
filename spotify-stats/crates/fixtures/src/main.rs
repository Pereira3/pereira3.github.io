//! `cargo run -p spotify-stats-fixtures -- out.zip [records-per-file]`
//! writes a fake export (extended history and account data) for manual trials.
//! With `--extended` or `--account` it writes only that half, as the separate
//! zips Spotify sends.
//!
//! `cargo run --release -p spotify-stats-fixtures -- out.zip 300000 --large`
//! writes a fake extended history of about that many streams over 13 years,
//! to try the size of a long-time listener's export.

use std::path::PathBuf;

fn main() -> std::io::Result<()> {
    let (flags, rest): (Vec<String>, Vec<String>) = std::env::args().skip(1).partition(|a| a.starts_with("--"));
    let has = |flag: &str| flags.iter().any(|f| f == flag);
    let large = has("--large");
    // Both halves unless one is asked for.
    let (extended, account) = (has("--extended") || !has("--account"), has("--account") || !has("--extended"));
    let mut args = rest.into_iter();
    let Some(out) = args.next().map(PathBuf::from) else {
        eprintln!("usage: spotify-stats-fixtures <out.zip> [records-per-file] [--large | --extended | --account]");
        std::process::exit(2);
    };
    let n = args.next().and_then(|s| s.parse().ok()).unwrap_or(5000);
    let files = if large { spotify_stats_fixtures::large_extended_files(n) } else { spotify_stats_fixtures::export_files(extended, account, n) };
    spotify_stats_fixtures::write_zip(&out, &files)?;
    println!("wrote {}", out.display());
    Ok(())
}

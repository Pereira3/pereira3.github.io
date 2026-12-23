//! `cargo run -p spotify-stats-fixtures -- out.zip [records-per-file]`
//! writes a fake export (extended history and account data) for manual trials.
//!
//! `cargo run --release -p spotify-stats-fixtures -- out.zip 300000 --large`
//! writes a fake extended history of about that many streams over 13 years,
//! to try the size of a long-time listener's export.

use std::path::PathBuf;

fn main() -> std::io::Result<()> {
    let (flags, rest): (Vec<String>, Vec<String>) = std::env::args().skip(1).partition(|a| a.starts_with("--"));
    let large = flags.iter().any(|f| f == "--large");
    let mut args = rest.into_iter();
    let Some(out) = args.next().map(PathBuf::from) else {
        eprintln!("usage: spotify-stats-fixtures <out.zip> [records-per-file] [--large]");
        std::process::exit(2);
    };
    let n = args.next().and_then(|s| s.parse().ok()).unwrap_or(5000);
    let files = if large { spotify_stats_fixtures::large_extended_files(n) } else { spotify_stats_fixtures::export_files(true, true, n) };
    spotify_stats_fixtures::write_zip(&out, &files)?;
    println!("wrote {}", out.display());
    Ok(())
}

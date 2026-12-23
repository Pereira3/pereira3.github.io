//! `cargo run --release -p spotify-stats-core --example summary -- <zip or folder>`
//! prints aggregate numbers only (no names, no records): a quick check that an
//! export loads.

use std::time::Instant;

use spotify_stats_core::stats::{self, Content, Filter};

fn main() {
    let Some(path) = std::env::args().nth(1) else {
        eprintln!("usage: summary <zip or folder>");
        std::process::exit(2);
    };
    let t = Instant::now();
    let ds = match spotify_stats_core::load_path(path.as_ref(), &mut |_| {}) {
        Ok(ds) => ds,
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(1);
        }
    };
    let load = t.elapsed();
    let tz = stats::Tz::UTC;
    let (a, b) = stats::day_range(&ds, tz.clone());
    let t = Instant::now();
    let s = stats::compute(&ds, &Filter { tz, from_day: a, to_day: b, content: Content::All, include_private: true });
    let r = &ds.report;
    println!("load {load:?}, stats {:?}", t.elapsed());
    println!("files {} (read {})", r.files.len(), r.files.iter().filter(|f| f.records > 0).count());
    println!("records {} extended {} account {} duplicates {} bad {} zero-ms {} no-content {}", ds.plays.len(), r.extended_records, r.account_records, r.duplicates_removed, r.bad_records, r.zero_ms, r.no_content);
    println!("ms {} hours {:.1} plays>=30s {} under30s {}", s.total.ms, s.total.hours(), s.total.plays, s.under_30s);
    println!("tracks {} artists {} albums {} shows {}", s.distinct_items, s.distinct_artists, s.distinct_albums, s.distinct_shows);
    println!("skips {} shuffle {} offline {} private {} video {}", s.total.skips, s.total.shuffle, s.offline.records, s.private.records, s.video.records);
    println!("platforms {} countries {} sessions {} active days {} years {}", ds.platforms.len(), ds.countries.len(), s.sessions.count, s.streaks.active_days, s.years.len());
    println!("families {:?}", stats::active_families(&s).iter().map(|f| (f.name(), s.families[f.index()].records)).collect::<Vec<_>>());
}

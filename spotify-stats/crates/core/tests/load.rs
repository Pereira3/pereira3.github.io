//! End-to-end loading of generated fake exports. No real data is used here.

use std::path::PathBuf;

use spotify_stats_core::archive::{self, ArchiveError, Limits};
use spotify_stats_core::load::{load_bytes_with_limits, load_with_limits, LoadError};
use spotify_stats_core::stats::{self, Content, Filter};
use spotify_stats_core::{flag, load_path, FileStatus, MonthChanges};
use spotify_stats_fixtures as fx;

fn tmp(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("spotify-stats-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    dir.join(name)
}

fn load(files: &[(String, Vec<u8>)], name: &str) -> Result<spotify_stats_core::Dataset, LoadError> {
    let p = tmp(name);
    fx::write_zip(&p, files).unwrap();
    let r = load_path(&p, &mut |_| {});
    let _ = std::fs::remove_file(&p);
    r
}

fn whole(ds: &spotify_stats_core::Dataset) -> Filter {
    let tz = stats::Tz::UTC;
    let (a, b) = stats::day_range(ds, tz.clone());
    Filter { tz, from_day: a, to_day: b, content: Content::All, include_private: true }
}

#[test]
fn extended_export() {
    let ds = load(&fx::export_files(true, false, 800), "ext.zip").unwrap();
    assert!(ds.has_extended && !ds.has_account);
    assert_eq!(ds.plays.len(), 1605);
    assert!(ds.plays.windows(2).all(|w| w[0].ts <= w[1].ts));
    assert!(ds.report.files.iter().any(|f| f.name.ends_with(".pdf") && matches!(f.status, FileStatus::Ignored(_))));

    let s = stats::compute(&ds, &whole(&ds));
    assert_eq!(s.total.records, 1605);
    assert_eq!(s.total.ms, ds.plays.iter().map(|p| p.ms as u64).sum::<u64>());
    assert_eq!(s.daily_ms.iter().sum::<u64>(), s.total.ms);
    assert_eq!(s.hour_weekday.iter().flatten().sum::<u64>(), s.total.ms);
    assert_eq!(s.years.iter().map(|y| y.all.ms).sum::<u64>(), s.total.ms);
    assert_eq!(s.months.iter().map(|m| m.all.records).sum::<u32>(), 1605);
    assert_eq!(s.families.iter().map(|f| f.records).sum::<u32>(), 1605);
    assert_eq!(s.video.records, 5);
    assert!(s.total.skips > 0 && s.total.skips < s.total.records);
    assert!(s.sessions.count > 1);
    assert!(s.distinct_artists > 10 && s.distinct_shows > 0);
    assert_eq!(s.countries.len(), 2);

    // Filters narrow the result.
    let mut f = whole(&ds);
    f.content = Content::Podcasts;
    let pod = stats::compute(&ds, &f);
    assert_eq!(pod.total.records, s.podcasts.records);
    f.content = Content::All;
    f.include_private = false;
    let np = stats::compute(&ds, &f);
    assert_eq!(np.total.records, s.total.records - s.private.records);
    f.to_day = f.from_day - 1;
    assert!(stats::compute(&ds, &f).empty);
}

#[test]
fn account_export_with_library() {
    let ds = load(&fx::export_files(false, true, 300), "acc.zip").unwrap();
    assert!(!ds.has_extended && ds.has_account);
    assert_eq!(ds.plays.len(), 300);
    assert!(ds.plays.iter().all(|p| !p.has(flag::EXTENDED)));
    assert_eq!(ds.playlists.len(), 1);
    assert_eq!(ds.playlists[0].tracks.len(), 6);
    assert_eq!(ds.library.tracks.len(), 2);
    // Personal files are listed as ignored and were never parsed.
    for name in ["SearchQueries.json", "Userdata.json"] {
        assert!(ds.report.files.iter().any(|f| f.name.ends_with(name) && matches!(f.status, FileStatus::Ignored(_))));
    }
    let lib = stats::library_stats(&ds);
    assert_eq!(lib.saved_tracks, 2);
    assert_eq!(lib.saved_never_played.len() as u32 + lib.saved_played, 2);
    assert!(lib.saved_never_played.contains(&1));
    let s = stats::compute(&ds, &whole(&ds));
    assert_eq!(s.extended_records, 0);
    assert_eq!(s.total.records, 300);
}

#[test]
fn both_exports_merge_without_double_counting() {
    // Account history that overlaps the extended period is dropped; the part after it is kept.
    let mut files = fx::export_files(true, false, 500);
    let overlap = fx::account_json(9, 50, fx::T2020 + 86_400);
    let after = fx::account_json(10, 70, fx::T2022 + 400 * 86_400);
    files.push(("MyData/StreamingHistory_music_0.json".into(), overlap.into_bytes()));
    files.push(("MyData/StreamingHistory_music_1.json".into(), after.into_bytes()));
    let ds = load(&files, "both.zip").unwrap();
    assert_eq!(ds.report.account_overlap_dropped, 50);
    assert_eq!(ds.plays.iter().filter(|p| !p.has(flag::EXTENDED)).count(), 70);
}

#[test]
fn duplicates_are_removed() {
    let one = fx::extended_json(1, 100, fx::T2020).into_bytes();
    let files = vec![("a/Streaming_History_Audio_2020.json".to_string(), one.clone()), ("a/Streaming_History_Audio_2020_1.json".to_string(), one)];
    let ds = load(&files, "dup.zip").unwrap();
    assert_eq!(ds.plays.len(), 100);
    assert_eq!(ds.report.duplicates_removed, 100);
}

#[test]
fn hostile_zips_are_contained() {
    let good = fx::extended_json(1, 20, fx::T2020).into_bytes();
    let files = vec![
        ("../Streaming_History_Audio_1.json".to_string(), good.clone()),
        ("/abs/Streaming_History_Audio_2.json".to_string(), good.clone()),
        ("C:\\x\\Streaming_History_Audio_3.json".to_string(), good.clone()),
        ("ok/Streaming_History_Audio_4.json".to_string(), good.clone()),
        ("ok/Streaming_History_Audio_5.json".to_string(), b"[{\"ts\": not json".to_vec()),
        ("ok/Streaming_History_Audio_6.json".to_string(), vec![b' '; 3_000_000]),
        ("ok/run_me.exe".to_string(), b"MZ".to_vec()),
    ];
    let ds = load(&files, "hostile.zip").unwrap();
    assert_eq!(ds.plays.len(), 20, "only the one safe, valid file is used");
    let rejected = ds.report.files.iter().filter(|f| matches!(f.status, FileStatus::Rejected(_))).count();
    assert_eq!(rejected, 5);

    // Limits.
    let p = tmp("limits.zip");
    fx::write_zip(&p, &files).unwrap();
    let few = Limits { max_entries: 3, ..Limits::default() };
    assert!(matches!(load_with_limits(&p, &few, &mut |_| {}), Err(LoadError::Archive(_))));
    let small = Limits { max_entry_bytes: 100, ..Limits::default() };
    assert!(matches!(load_with_limits(&p, &small, &mut |_| {}), Err(LoadError::NoHistory(_))));
    let total = Limits { max_total_bytes: 1000, ..Limits::default() };
    assert!(matches!(load_with_limits(&p, &total, &mut |_| {}), Err(LoadError::Archive(_))));
    let _ = std::fs::remove_file(&p);

    // Not a zip at all.
    let p = tmp("not.zip");
    std::fs::write(&p, b"hello").unwrap();
    assert!(matches!(load_path(&p, &mut |_| {}), Err(LoadError::Archive(_))));
    let _ = std::fs::remove_file(&p);

    // The same zip read from memory is held to the same checks and limits.
    let bytes = fx::zip_bytes(&files).unwrap();
    let ds = spotify_stats_core::load_bytes(&bytes, &mut |_| {}).unwrap();
    assert_eq!(ds.plays.len(), 20);
    assert_eq!(ds.report.files.iter().filter(|f| matches!(f.status, FileStatus::Rejected(_))).count(), 5);
    assert!(matches!(load_bytes_with_limits(&bytes, &few, &mut |_| {}), Err(LoadError::Archive(_))));
    assert!(matches!(load_bytes_with_limits(&bytes, &small, &mut |_| {}), Err(LoadError::NoHistory(_))));
    assert!(matches!(load_bytes_with_limits(&bytes, &total, &mut |_| {}), Err(LoadError::Archive(_))));
    let tiny = Limits { max_archive_bytes: 100, ..Limits::default() };
    assert!(matches!(load_bytes_with_limits(&bytes, &tiny, &mut |_| {}), Err(LoadError::Archive(_))));
    assert!(matches!(spotify_stats_core::load_bytes(b"hello", &mut |_| {}), Err(LoadError::Archive(_))));
}

#[test]
fn memory_and_file_give_the_same_export() {
    let files = fx::export_files(true, true, 300);
    let from_file = load(&files, "same.zip").unwrap();
    let from_memory = spotify_stats_core::load_bytes(&fx::zip_bytes(&files).unwrap(), &mut |_| {}).unwrap();
    assert_eq!(from_file.plays.len(), from_memory.plays.len());
    assert_eq!(from_file.report.files.len(), from_memory.report.files.len());
    assert_eq!(from_file.playlists.len(), from_memory.playlists.len());
    let ms = |ds: &spotify_stats_core::Dataset| ds.plays.iter().map(|p| p.ms as u64).sum::<u64>();
    assert_eq!(ms(&from_file), ms(&from_memory));
}

#[test]
fn folder_source() {
    let dir = tmp("folder");
    let sub = dir.join("Spotify Extended Streaming History");
    std::fs::create_dir_all(&sub).unwrap();
    std::fs::write(sub.join("Streaming_History_Audio_2020.json"), fx::extended_json(1, 50, fx::T2020)).unwrap();
    std::fs::write(sub.join("notes.txt"), "x").unwrap();
    let ds = load_path(&dir, &mut |_| {}).unwrap();
    assert_eq!(ds.plays.len(), 50);
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn empty_export_is_an_error() {
    let files = vec![("MyData/Userdata.json".to_string(), b"{}".to_vec())];
    assert!(matches!(load(&files, "empty.zip"), Err(LoadError::NoHistory(_))));
}

#[test]
fn a_rejected_history_file_adds_nothing() {
    // Two valid records, then the file breaks: once cut short, once with text after the end.
    let whole_file = fx::extended_json(3, 2, fx::T2020);
    let cut_short = format!("{}, oops", whole_file.trim_end_matches(']'));
    let trailing = format!("{whole_file} oops");
    for (i, bad) in [cut_short, trailing].into_iter().enumerate() {
        // On its own, a broken file is no history at all.
        let only = vec![("x/Streaming_History_Audio_bad.json".to_string(), bad.into_bytes())];
        assert!(matches!(spotify_stats_core::load_bytes(&fx::zip_bytes(&only).unwrap(), &mut |_| {}), Err(LoadError::NoHistory(_))), "case {i}");

        // Next to a good account file, the export is that file and nothing else.
        let files = vec![only[0].clone(), ("MyData/StreamingHistory_music_0.json".to_string(), fx::account_json(4, 30, fx::T2022).into_bytes())];
        let ds = spotify_stats_core::load_bytes(&fx::zip_bytes(&files).unwrap(), &mut |_| {}).unwrap();
        assert_eq!(ds.plays.len(), 30, "case {i}");
        assert!(ds.plays.iter().all(|p| !p.has(flag::EXTENDED)), "case {i}");
        assert!(!ds.has_extended && ds.has_account, "case {i}");
        assert_eq!((ds.report.extended_records, ds.report.account_records), (0, 30), "case {i}");
        let rejected: Vec<_> = ds.report.files.iter().filter(|f| matches!(f.status, FileStatus::Rejected(_))).collect();
        assert_eq!(rejected.len(), 1, "case {i}");
        assert_eq!(rejected[0].records, 0, "case {i}");
        // What the files table adds up to is what the stats count.
        assert_eq!(ds.report.files.iter().map(|f| f.records).sum::<u32>(), 30, "case {i}");
    }
}

#[test]
fn day_range_covers_every_start() {
    // Plays are ordered by when they ended. Here the earliest and the latest
    // start both belong to a long play that ended just after a short one.
    let rec = |ts: &str, ms: u32, name: &str| format!(r#"{{"ts":"{ts}","ms_played":{ms},"master_metadata_track_name":"{name}","master_metadata_album_artist_name":"Fake Artist"}}"#);
    let recs = [
        rec("2021-03-01T00:00:10Z", 5_000, "Fake A"),   // starts 03-01 and ends first
        rec("2021-03-01T00:00:20Z", 60_000, "Fake B"),  // starts 02-28
        rec("2021-03-05T12:00:00Z", 60_000, "Fake C"),
        rec("2021-03-10T00:00:30Z", 5_000, "Fake D"),   // starts 03-10
        rec("2021-03-10T00:00:31Z", 240_000, "Fake E"), // starts 03-09 and ends last
    ];
    let files = vec![("Streaming_History_Audio_0.json".to_string(), format!("[{}]", recs.join(",")).into_bytes())];
    let ds = spotify_stats_core::load_bytes(&fx::zip_bytes(&files).unwrap(), &mut |_| {}).unwrap();
    assert_eq!(ds.plays.len(), 5);
    assert_eq!(stats::day_range(&ds, stats::Tz::UTC), (stats::days_from_civil(2021, 2, 28), stats::days_from_civil(2021, 3, 10)));
    // So the whole period really holds every stream.
    assert_eq!(stats::compute(&ds, &whole(&ds)).total.records, 5);
}

/// Loads separate files the way a browser hands over a folder: every file is
/// listed by path and size, and only the ones asked for have their contents
/// given. Also answers with the paths whose contents were asked for.
fn load_files(files: &[(String, Vec<u8>)], limits: Limits) -> (Result<spotify_stats_core::Dataset, LoadError>, Vec<String>) {
    let mut set = spotify_stats_core::Files::with_limits(limits);
    let mut wanted = Vec::new();
    for (path, bytes) in files {
        match set.list(path, bytes.len() as u64) {
            Ok(true) => wanted.push((path, bytes)),
            Ok(false) => {}
            Err(e) => return (Err(e), Vec::new()),
        }
    }
    let asked = wanted.iter().map(|(p, _)| p.to_string()).collect();
    for (path, bytes) in wanted {
        if let Err(e) = set.add(path, bytes.clone()) {
            return (Err(e), asked);
        }
    }
    (set.finish(), asked)
}

#[test]
fn separate_files_give_what_their_zip_gives() {
    for (extended, account) in [(true, false), (false, true), (true, true)] {
        let files = fx::export_files(extended, account, 300);
        let zip = spotify_stats_core::load_bytes(&fx::zip_bytes(&files).unwrap(), &mut |_| {}).unwrap();
        let (set, _) = load_files(&files, Limits::default());
        let set = set.unwrap();
        assert_eq!((zip.has_extended, zip.has_account), (set.has_extended, set.has_account));
        let key = |ds: &spotify_stats_core::Dataset| ds.plays.iter().map(|p| (p.ts, p.item, p.ms, p.flags)).collect::<Vec<_>>();
        assert_eq!(key(&zip), key(&set));
        assert_eq!(format!("{:?}", zip.report), format!("{:?}", set.report));
        assert_eq!((zip.items.len(), zip.groups.len(), zip.albums.len(), zip.playlists.len(), zip.library.tracks.len()), (set.items.len(), set.groups.len(), set.albums.len(), set.playlists.len(), set.library.tracks.len()));
    }
}

#[test]
fn separate_files_of_both_kinds_merge_like_a_zip() {
    let mut files = fx::export_files(true, false, 500);
    files.push(("MyData/StreamingHistory_music_0.json".into(), fx::account_json(9, 50, fx::T2020 + 86_400).into_bytes()));
    files.push(("MyData/StreamingHistory_music_1.json".into(), fx::account_json(10, 70, fx::T2022 + 400 * 86_400).into_bytes()));
    let ds = load_files(&files, Limits::default()).0.unwrap();
    assert!(ds.has_extended && ds.has_account);
    assert_eq!(ds.report.account_overlap_dropped, 50);
    assert_eq!(ds.plays.iter().filter(|p| !p.has(flag::EXTENDED)).count(), 70);
}

#[test]
fn contents_are_asked_for_only_where_they_are_used() {
    let good = fx::extended_json(1, 20, fx::T2020).into_bytes();
    let mut files = fx::export_files(false, true, 30);
    files.extend([
        ("../Streaming_History_Audio_1.json".to_string(), good.clone()),
        ("/abs/Streaming_History_Audio_2.json".to_string(), good.clone()),
        ("C:\\x\\Streaming_History_Audio_3.json".to_string(), good.clone()),
        ("ok/Streaming_History_Audio_4.json".to_string(), good.clone()),
        ("ok/Inferences.json".to_string(), b"{}".to_vec()),
        ("ok/Payments.json".to_string(), b"{}".to_vec()),
        ("ok/run_me.exe".to_string(), b"MZ".to_vec()),
    ]);
    let (ds, asked) = load_files(&files, Limits::default());
    let ds = ds.unwrap();
    // Search queries, account details, payments, inferences, and every unsafe path: never asked for.
    assert_eq!(
        asked,
        ["Spotify Account Data/StreamingHistory_music_0.json", "Spotify Account Data/Playlist1.json", "Spotify Account Data/YourLibrary.json", "Spotify Account Data/Marquee.json", "ok/Streaming_History_Audio_4.json"]
    );
    assert_eq!(ds.plays.len(), 50);
    assert_eq!(ds.report.files.iter().filter(|f| matches!(f.status, FileStatus::Rejected(_))).count(), 3);
    assert_eq!(ds.report.files.iter().filter(|f| matches!(f.status, FileStatus::Ignored(_))).count(), 5);
    assert_eq!(ds.report.entries_total, files.len() as u32);

    // And contents that were not asked for are refused, listed or not.
    let mut set = spotify_stats_core::Files::default();
    assert!(!set.list("MyData/SearchQueries.json", 2).unwrap());
    assert!(!set.list("../Streaming_History_Audio_1.json", good.len() as u64).unwrap());
    assert!(set.list("MyData/Streaming_History_Audio_1.json", good.len() as u64).unwrap());
    for path in ["MyData/SearchQueries.json", "../Streaming_History_Audio_1.json", "MyData/never_listed.json"] {
        assert!(matches!(set.add(path, good.clone()), Err(LoadError::Archive(_))), "{path}");
    }
    // The same path twice is read once.
    assert!(!set.list("MyData/Streaming_History_Audio_1.json", good.len() as u64).unwrap());
    set.add("MyData/Streaming_History_Audio_1.json", good.clone()).unwrap();
    assert!(set.add("MyData/Streaming_History_Audio_1.json", good.clone()).is_err());
    assert_eq!(set.finish().unwrap().plays.len(), 20);
}

#[test]
fn separate_files_are_held_to_the_limits() {
    let good = fx::extended_json(1, 20, fx::T2020).into_bytes();
    let files = vec![
        ("ok/Streaming_History_Audio_4.json".to_string(), good.clone()),
        ("ok/Streaming_History_Audio_5.json".to_string(), b"[{\"ts\": not json".to_vec()),
        ("ok/Streaming_History_Audio_6.json".to_string(), vec![b' '; 3_000_000]),
        ("ok/run_me.exe".to_string(), b"MZ".to_vec()),
    ];
    let ds = load_files(&files, Limits::default()).0.unwrap();
    assert_eq!(ds.plays.len(), 20);

    // Too many files: an error at the listing, before any contents were asked for.
    let few = Limits { max_entries: 3, ..Limits::default() };
    let (r, asked) = load_files(&files, few);
    assert!(matches!(r, Err(LoadError::Archive(spotify_stats_core::archive::ArchiveError::TooManyEntries(_)))));
    assert!(asked.is_empty());
    // A file over the per-file limit is left out, by its announced size: here, every one.
    let small = Limits { max_entry_bytes: 100, ..Limits::default() };
    let (r, asked) = load_files(&files, small);
    assert!(matches!(r, Err(LoadError::NoHistory(_))));
    assert_eq!(asked, ["ok/Streaming_History_Audio_5.json"]);
    // The files add up to too much: an error at the listing too.
    let total = Limits { max_total_bytes: 1000, ..Limits::default() };
    let (r, asked) = load_files(&files, total);
    assert!(matches!(r, Err(LoadError::Archive(spotify_stats_core::archive::ArchiveError::TooLarge(_)))));
    assert!(asked.is_empty());

    // A library file of nothing but empty entries is read without keeping them
    // all: the lists stop growing at the parser's cap, and the file still counts.
    let mut hollow = String::from("{\"tracks\":[");
    hollow.push_str(&"{},".repeat(600_000));
    hollow.push_str("{}],\"albums\":[{},{}]}");
    let files = vec![("ok/Streaming_History_Audio_4.json".to_string(), good.clone()), ("ok/YourLibrary.json".to_string(), hollow.into_bytes())];
    let ds = load_files(&files, Limits::default()).0.unwrap();
    assert_eq!(ds.library.tracks.len(), 500_000);
    assert!(ds.library.albums.is_empty());
    // ...and the file's line in the report says it was read in part; the other's doesn't.
    let said = |name: &str| ds.report.files.iter().find(|f| f.name.ends_with(name)).map(|f| format!("{:?}", f.status)).unwrap();
    assert!(said("YourLibrary.json").contains("read in part"));
    assert!(!said("Streaming_History_Audio_4.json").contains("read in part"));

    // A file announced as smaller than it is doesn't get past the limits that way:
    // its contents are refused.
    let mut set = spotify_stats_core::Files::with_limits(Limits::default());
    assert!(set.list("ok/Streaming_History_Audio_4.json", 10).unwrap());
    set.add("ok/Streaming_History_Audio_4.json", good.clone()).unwrap();
    assert!(matches!(set.finish(), Err(LoadError::NoHistory(_))));

    // A size announced smaller than what arrives does not get past the limit.
    let mut set = spotify_stats_core::Files::with_limits(small);
    assert!(set.list("ok/Streaming_History_Audio_4.json", 10).unwrap());
    set.add("ok/Streaming_History_Audio_4.json", good).unwrap();
    assert!(matches!(set.finish(), Err(LoadError::NoHistory(_))));
}

#[test]
fn streams_that_overlap_at_midnight_keep_their_day() {
    // Plays are kept in the order they ended, and a day is the one a stream
    // began on: a long stream begun before midnight can come after a short
    // one begun after it. Fake records.
    let rec = |ts: &str, ms: u32, artist: &str, track: &str| format!(r#"{{"ts":"{ts}","ms_played":{ms},"master_metadata_track_name":"{track}","master_metadata_album_artist_name":"{artist}","master_metadata_album_album_name":"Album","spotify_track_uri":"spotify:track:{track}","reason_start":"trackdone","reason_end":"trackdone","shuffle":false,"skipped":false,"offline":false,"incognito_mode":false}}"#);
    let json = format!(
        "[{}]",
        [
            rec("2021-03-01T12:00:00Z", 60_000, "Other", "B"),
            rec("2021-03-01T13:00:00Z", 60_000, "Artist", "A"),
            // Began on the 2nd at 23:58:30, ended on the 3rd at 00:02:00...
            rec("2021-03-03T00:02:00Z", 210_000, "Artist", "A"),
            // ...like this one, which began on the 3rd at 00:01:15.
            rec("2021-03-03T00:02:00Z", 45_000, "Other", "B"),
            rec("2021-03-04T13:00:00Z", 60_000, "Artist", "A"),
        ]
        .join(",")
    );
    let ds = load(&[("x/Streaming_History_Audio_2021.json".to_string(), json.into_bytes())], "midnight.zip").unwrap();
    assert_eq!(ds.plays.len(), 5);
    let f = whole(&ds);
    let s = stats::compute(&ds, &f);
    let x = spotify_stats_core::extras::compute(&ds, &f, &s);
    let day = |d: u32| stats::days_from_civil(2021, 3, d);
    let artist = ds.groups.iter().position(|g| g.name == "Artist").unwrap();
    assert_eq!(x.group_days[artist], 3);
    assert_eq!((x.group_run[artist].days, x.group_run[artist].from), (2, day(1)));
    assert_eq!((x.group_gap[artist].days, x.group_gap[artist].from, x.group_gap[artist].to), (1, day(2), day(4)));
    let other = ds.groups.iter().position(|g| g.name == "Other").unwrap();
    assert_eq!(x.group_days[other], 2);
}

#[test]
fn a_zip_announcing_too_many_entries_is_refused_before_its_directory_is_read() {
    // Only the record at a zip's end, saying it holds 60,000 entries: with no
    // directory to read, it can only be the announced count that refuses it.
    let mut end = b"PK\x05\x06".to_vec();
    end.extend_from_slice(&[0, 0, 0, 0]);
    end.extend_from_slice(&60_000u16.to_le_bytes());
    end.extend_from_slice(&60_000u16.to_le_bytes());
    end.extend_from_slice(&[0; 10]);
    let said = match spotify_stats_core::load_bytes(&end, &mut |_| {}) {
        Err(LoadError::Archive(e)) => e.to_string(),
        _ => String::new(),
    };
    assert!(said.contains("too many files inside (60000)"), "{said}");
    // A second record after it, saying 1 entry on another disk, changes nothing.
    let mut two = end.clone();
    two.extend_from_slice(b"PK\x05\x06\x01\x00\x01\x00\x01\x00\x01\x00");
    two.extend_from_slice(&[0; 10]);
    assert!(matches!(spotify_stats_core::load_bytes(&two, &mut |_| {}), Err(LoadError::Archive(e)) if e.to_string().contains("too many files inside (60000)")));
    // Neither does any tail of bytes too short to hold a record.
    for n in 0..30 {
        assert!(spotify_stats_core::load_bytes(&b"PK\x05\x06PK\x06\x06PK\x06\x07PK\x05\x06\x00\x00\x00\x00\x00\x00"[..n.min(22)], &mut |_| {}).is_err());
    }
    // A real zip still opens.
    assert!(spotify_stats_core::load_bytes(&fx::zip_bytes(&fx::export_files(true, false, 50)).unwrap(), &mut |_| {}).is_ok());
}

#[test]
fn one_files_cut_is_not_the_next_files() {
    // A playlist file longer than what is kept, and then broken: it is
    // rejected, and the history file read after it is not said to be cut.
    let good = fx::export_files(true, false, 50).into_iter().find(|(n, _)| n.contains("Streaming_History_Audio")).unwrap().1;
    let mut broken = String::from("{\"playlists\":[");
    broken.push_str(&"{},".repeat(600_000));
    broken.push_str("{}], oops");
    let files = vec![("x/Playlist1.json".to_string(), broken.into_bytes()), ("x/Streaming_History_Audio_2021.json".to_string(), good.clone())];
    let ds = load_files(&files, Limits::default()).0.unwrap();
    let said = |name: &str| ds.report.files.iter().find(|f| f.name.ends_with(name)).map(|f| format!("{:?}", f.status)).unwrap();
    assert!(said("Playlist1.json").contains("Rejected"));
    assert!(!said("Streaming_History_Audio_2021.json").contains("read in part"));

    // More playlists than are kept: the file says it was read in part, as playlists.
    let mut many = String::from("{\"playlists\":[");
    many.push_str(&"{\"name\":\"p\"},".repeat(20_000));
    many.push_str("{\"name\":\"p\"}]}");
    let files = vec![("x/Playlist1.json".to_string(), many.into_bytes()), ("x/Streaming_History_Audio_2021.json".to_string(), good)];
    let ds = load_files(&files, Limits::default()).0.unwrap();
    assert_eq!(ds.playlists.len(), 20_000);
    let said = ds.report.files.iter().find(|f| f.name.ends_with("Playlist1.json")).map(|f| format!("{:?}", f.status)).unwrap();
    assert!(said.contains("playlists, read in part"), "{said}");
}

#[test]
fn copies_that_differ_only_in_a_flag_are_still_found() {
    let rec = |shuffle: bool| format!(r#"{{"ts":"2021-03-01T12:00:00Z","ms_played":60000,"master_metadata_track_name":"T","master_metadata_album_artist_name":"A","reason_start":"trackdone","reason_end":"trackdone","shuffle":{shuffle},"skipped":false,"offline":false,"incognito_mode":false}}"#);
    let json = format!("[{},{}]", rec(true), rec(false)).into_bytes();
    // The same file twice, as when an export is downloaded again into one folder.
    let files = vec![("x/Streaming_History_Audio_2021.json".to_string(), json.clone()), ("x/Streaming_History_Audio_2021 (1).json".to_string(), json)];
    let ds = load(&files, "copies.zip").unwrap();
    assert_eq!(ds.plays.len(), 2);
    assert_eq!(ds.report.duplicates_removed, 2);
}

/// A set with these zips read into it, and then these separate files.
fn load_together(zips: &[&[(String, Vec<u8>)]], files: &[(String, Vec<u8>)], limits: Limits) -> Result<spotify_stats_core::Dataset, LoadError> {
    let mut set = spotify_stats_core::Files::with_limits(limits);
    let mut wanted = Vec::new();
    for (path, bytes) in files {
        if set.list(path, bytes.len() as u64)? {
            wanted.push((path, bytes));
        }
    }
    for zip in zips {
        set.add_zip(&fx::zip_bytes(zip).unwrap())?;
    }
    for (path, bytes) in wanted {
        set.add(path, bytes.clone())?;
    }
    set.finish()
}

/// Spotify sends the account data and the extended history apart. Opened
/// together, as two zips or as a zip and a folder, they are the one export a
/// zip holding both would be.
#[test]
fn zips_and_files_read_together_are_one_export() {
    let (extended, account) = (fx::export_files(true, false, 300), fx::export_files(false, true, 300));
    let whole = spotify_stats_core::load_bytes(&fx::zip_bytes(&fx::export_files(true, true, 300)).unwrap(), &mut |_| {}).unwrap();
    let two_zips = load_together(&[&extended, &account], &[], Limits::default()).unwrap();
    let zip_and_folder = load_together(&[&extended], &account, Limits::default()).unwrap();
    let folder_and_zip = load_together(&[&account], &extended, Limits::default()).unwrap();
    for ds in [&two_zips, &zip_and_folder, &folder_and_zip] {
        assert!(ds.has_extended && ds.has_account);
        assert_eq!(ds.plays.len(), whole.plays.len());
        assert_eq!(ds.plays.iter().map(|p| p.ms as u64).sum::<u64>(), whole.plays.iter().map(|p| p.ms as u64).sum::<u64>());
        assert_eq!((ds.items.len(), ds.groups.len(), ds.albums.len()), (whole.items.len(), whole.groups.len(), whole.albums.len()));
        assert_eq!((ds.playlists.len(), ds.library.tracks.len(), ds.segments.len()), (1, 2, 4));
        assert_eq!(ds.report.entries_total, whole.report.entries_total);
        assert_eq!(ds.report.files.len(), whole.report.files.len());
        assert_eq!((ds.report.account_overlap_dropped, ds.report.playlists_merged), (whole.report.account_overlap_dropped, 0));
    }
}

#[test]
fn the_same_playlist_from_two_exports_is_kept_once() {
    let account = fx::export_files(false, true, 100);
    let once = load_together(&[&account], &[], Limits::default()).unwrap();

    // The same export twice: every stream is a duplicate, and the playlist is one.
    let twice = load_together(&[&account, &account], &[], Limits::default()).unwrap();
    assert_eq!(twice.plays.len(), once.plays.len());
    assert_eq!((twice.playlists.len(), twice.report.playlists_merged), (1, 1));

    // An older export, where the playlist was shorter: the newer one is kept,
    // whichever is read first.
    let older_playlist = r#"{"playlists":[{"name":"Fake playlist","lastModifiedDate":"2020-12-01","items":[{"track":{"trackName":"Song 3-0","artistName":"Artist 03","albumName":"Album 3-0"},"addedDate":"2020-11-01"}]}]}"#;
    let older: Vec<(String, Vec<u8>)> = account.iter().map(|(path, bytes)| (path.clone(), if path.ends_with("Playlist1.json") { older_playlist.as_bytes().to_vec() } else { bytes.clone() })).collect();
    for zips in [[&older, &account], [&account, &older]] {
        let ds = load_together(&[zips[0], zips[1]], &[], Limits::default()).unwrap();
        assert_eq!((ds.playlists.len(), ds.playlists[0].tracks.len(), ds.playlists[0].last_modified.as_str()), (1, 6, "2021-02-01"));
        assert_eq!(ds.report.playlists_merged, 1);
    }
    // The same two as a folder each: the folders tell them apart.
    let in_folder = |name: &str, files: &[(String, Vec<u8>)]| files.iter().map(|(path, bytes)| (format!("{name}/{path}"), bytes.clone())).collect::<Vec<_>>();
    let ds = load_together(&[], &[in_folder("a", &older), in_folder("b", &account)].concat(), Limits::default()).unwrap();
    assert_eq!((ds.playlists.len(), ds.playlists[0].tracks.len(), ds.report.playlists_merged), (1, 6, 1));

    // Two playlists of one export can share a name, in one file or in two: both stay.
    let twin = r#"{"playlists":[{"name":"Twin","lastModifiedDate":"2021-01-01","items":[]},{"name":"Twin","lastModifiedDate":"2021-03-01","items":[]}]}"#.as_bytes().to_vec();
    let mut twins = account.clone();
    twins.push(("Spotify Account Data/Playlist2.json".to_string(), twin.clone()));
    twins.push(("Spotify Account Data/Playlist3.json".to_string(), twin));
    let ds = load_together(&[&twins], &[], Limits::default()).unwrap();
    assert_eq!((ds.playlists.len(), ds.report.playlists_merged), (5, 0));
}

#[test]
fn zips_read_together_share_the_limits() {
    let (extended, account) = (fx::export_files(true, false, 50), fx::export_files(false, true, 50));
    // The files are counted across the zips.
    let limits = Limits { max_entries: extended.len() + account.len() - 1, ..Limits::default() };
    assert!(matches!(load_together(&[&extended, &account], &[], limits), Err(LoadError::Archive(ArchiveError::TooManyEntries(_)))));
    assert!(matches!(load_together(&[&extended], &account, limits), Err(LoadError::Archive(ArchiveError::TooManyEntries(_)))));
    // And their sizes are added up across them.
    let size = |files: &[(String, Vec<u8>)]| files.iter().filter(|(path, _)| archive::role_of(path) != archive::Role::Ignored).map(|(_, bytes)| bytes.len() as u64).sum::<u64>();
    let limits = Limits { max_total_bytes: size(&extended) + size(&account) - 1, ..Limits::default() };
    assert!(matches!(load_together(&[&extended, &account], &[], limits), Err(LoadError::Archive(ArchiveError::TooLarge(_)))));
    assert!(load_together(&[&extended, &account], &[], Limits { max_total_bytes: size(&extended) + size(&account), ..Limits::default() }).is_ok());
    // Something that isn't a zip ends the load.
    let mut set = spotify_stats_core::Files::default();
    assert!(matches!(set.add_zip(b"SECRET, and not a zip"), Err(LoadError::Archive(ArchiveError::NotAZip(_)))));
}

#[test]
fn playlist_history_and_listener_segments_are_read() {
    let ds = load_together(&[&fx::export_files(false, true, 50)], &[], Limits::default()).unwrap();
    let p = &ds.playlists[0];
    assert_eq!((p.description.as_str(), p.followers), ("A fake description", 2));
    assert_eq!(p.changes, [MonthChanges { month: 2021 * 12, added: 4, removed: 0 }, MonthChanges { month: 2021 * 12 + 1, added: 3, removed: 1 }]);
    assert_eq!(ds.segment_names, ["Super Listeners", "Light listeners", "Previously Active Listeners"]);
    assert_eq!(ds.segments.iter().map(|(artist, segment)| (artist.as_str(), *segment)).collect::<Vec<_>>(), [("Artist 01", 0), ("Artist 02", 1), ("Artist 03", 1), ("Nobody", 2)]);

    // Whatever sits where a history or a segment should be, the file still reads.
    let odd = vec![
        ("Streaming_History_Audio_0.json".to_string(), fx::extended_json(1, 20, fx::T2020).into_bytes()),
        ("Playlist1.json".to_string(), br#"{"playlists":[{"name":"A","history":null},{"name":"A2","history":"x"},{"name":"A3","history":{"a":[1]}},{"name":"B","history":[{},3,"x",[1],{"timestamp":7,"operations":null},{"timestamp":"2021-05-01T00:00Z","operations":[{"kind":"add","items":null},{"kind":"add"},{"kind":"remove","items":[1,"x",{},{"track":{}},{"track":null},{"episode":{"episodeName":"e"}},{"localTrack":{}}]},{"kind":"add","items":[[],[],{"track":{"trackName":"t"}},{"track":{}}]},7]},{"timestamp":"never","operations":[{"kind":"add","items":[1]}]}]},{"name":"C","numberOfFollowers":-4,"description":{"x":1}}]}"#.to_vec()),
        ("Marquee.json".to_string(), br#"[{"artistName":"A"},{"segment":"S"},{"artistName":7,"segment":"S"},{"artistName":"B","segment":"S"},{"artistName":"b","segment":"T"},{"artistName":"B","segment":"S"},7,null,{}]"#.to_vec()),
    ];
    let ds = load_together(&[&odd], &[], Limits::default()).unwrap();
    assert_eq!(ds.playlists.iter().map(|p| p.changes.clone()).collect::<Vec<_>>(), [vec![], vec![], vec![], vec![MonthChanges { month: 2021 * 12 + 4, added: 2, removed: 1 }], vec![]]);
    assert_eq!((ds.playlists[4].followers, ds.playlists[4].description.as_str()), (0, ""));
    // An artist listed again, in whatever capitals, is in the list once.
    assert_eq!((ds.segments.clone(), ds.segment_names.len()), (vec![("B".to_string(), 0)], 1));
    // More segment names than Spotify has: the file is read in part, and says so.
    let many: Vec<String> = (0..40).map(|n| format!(r#"{{"artistName":"A{n}","segment":"S{n}"}}"#)).collect();
    let many = vec![odd[0].clone(), ("Marquee.json".to_string(), format!("[{}]", many.join(",")).into_bytes())];
    let ds = load_together(&[&many], &[], Limits::default()).unwrap();
    assert_eq!((ds.segment_names.len(), ds.segments.len()), (32, 32));
    assert!(ds.report.files.iter().any(|f| matches!(f.status, FileStatus::Read(label) if label.contains("read in part"))));
}

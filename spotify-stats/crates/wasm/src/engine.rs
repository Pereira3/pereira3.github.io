//! The engine behind the calls the page makes: load (a zip), the folder calls
//! (an unpacked export, file by file), report, clear.
//!
//! Plain Rust with no browser types, so the tests run natively on fake
//! exports. Errors are sentences for the visitor and never quote a file.

use serde::{Deserialize, Serialize};
use spotify_stats_core::archive::ArchiveError;
use spotify_stats_core::extras::{self, Extras};
use spotify_stats_core::stats::{self, civil_from_days, days_from_civil, Content, Filter, LibraryStats, Stats, Tz};
use spotify_stats_core::{Dataset, Kind, LoadError};

use crate::report::{self, FilterUsed, Options, Range, Report, ViewId, DEFAULT_LIMIT, MAX_LIMIT};

/// The filter as the page sends it. Every field is optional.
#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct FilterInput {
    time_zone: Option<String>,
    period: Option<Period>,
    year: Option<i32>,
    from: Option<String>,
    to: Option<String>,
    content: Option<ContentInput>,
    include_private: Option<bool>,
    limit: Option<usize>,
    artist_search: Option<String>,
    track_search: Option<String>,
    artist: Option<u32>,
    playlist: Option<usize>,
    views: Option<Vec<ViewId>>,
}

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Period {
    All,
    Last30,
    Last365,
    Year,
    Custom,
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
enum ContentInput {
    All,
    Music,
    Podcasts,
    Audiobooks,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ViewInfo {
    pub id: ViewId,
    pub name: &'static str,
    pub needs_extended: bool,
    pub available: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
    pub streams: usize,
    pub extended_records: u32,
    pub account_records: u32,
    pub tracks: usize,
    pub artists: usize,
    pub albums: usize,
    pub shows: usize,
    pub audiobooks: usize,
    pub playlists: usize,
    pub saved_tracks: usize,
    pub files_read: usize,
    pub files_ignored: usize,
    pub files_rejected: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub kind: &'static str,
    pub has_extended: bool,
    pub has_account: bool,
    pub has_library: bool,
    pub first_day_utc: String,
    pub last_day_utc: String,
    pub counts: Counts,
    pub views: Vec<ViewInfo>,
}

pub struct Engine {
    ds: Dataset,
    lib: LibraryStats,
    /// The last filter's stats: a search or a click on an artist asks for a
    /// new report with the same filter, and must not pay for the pass again.
    cache: Option<(Filter, Stats, Extras)>,
}

/// How the export was given: the sentences name what the visitor picked.
#[derive(Clone, Copy)]
enum Source {
    /// One zip, on its own.
    Zip,
    /// Zips, folders or both, read as one export.
    Files,
    /// A zip that is one of the things read as one export.
    ZipAmong,
}

fn load_error(e: LoadError, source: Source) -> String {
    match (e, source) {
        (LoadError::Archive(ArchiveError::TooLarge(why)), Source::Zip) => format!("This file is too large to open here ({why})."),
        (LoadError::Archive(ArchiveError::TooLarge(why)), Source::Files | Source::ZipAmong) => format!("What you picked is too large to open here ({why})."),
        (LoadError::Archive(ArchiveError::TooManyEntries(n)), Source::Zip) => format!("This zip holds too many files ({n}) to be a Spotify export."),
        // No number here: the count stops at the limit, so it is not the folder's.
        (LoadError::Archive(ArchiveError::TooManyEntries(_)), Source::Files | Source::ZipAmong) => "What you picked holds too many files to be a Spotify export. Pick the zips Spotify sent you, or the folders they unpack to.".into(),
        // The reader's own wording is left out: it is written for developers.
        (LoadError::Archive(ArchiveError::NotAZip(_)) | LoadError::Archive(ArchiveError::Io(_)), Source::Zip) => "This file could not be read as a zip. Pick the .zip Spotify sent you, as it was downloaded, or the folder it unpacks to.".into(),
        (LoadError::Archive(ArchiveError::NotAZip(_) | ArchiveError::Io(_)), Source::ZipAmong) => "One of the zips could not be read as a zip. Pick the .zip files Spotify sent you, as they were downloaded, or the folders they unpack to.".into(),
        // The page gave contents the engine had not asked for. Nothing the visitor did.
        (LoadError::Archive(ArchiveError::NotAZip(_) | ArchiveError::Io(_)), Source::Files) | (LoadError::Archive(ArchiveError::NotAsked), _) => "This export could not be read. Reload the page and try again.".into(),
        (LoadError::NoHistory(r), Source::Zip) => format!("No Spotify streaming history was found in this zip ({} files looked at). Pick the .zip Spotify sent you, or the folder it unpacks to.", r.entries_total),
        (LoadError::NoHistory(r), Source::Files | Source::ZipAmong) => format!("No Spotify streaming history was found in what you picked ({} files looked at). Pick the zips Spotify sent you, or the folders they unpack to.", r.entries_total),
    }
}

/// An export on its way in piece by piece: zips, and the files of unpacked
/// folders, read together as one export. The page lists every separate file,
/// then hands over each zip and the contents of the files the engine asked
/// for. See `core::load::Files` for the rules, which are a single zip's.
#[derive(Default)]
pub struct Folder {
    files: spotify_stats_core::Files,
}

impl Folder {
    /// Announces a file by its path inside the folder and its size. `true`
    /// means the engine wants its contents; `false` means it must not be read.
    pub fn list(&mut self, path: &str, size: u64) -> Result<bool, String> {
        self.files.list(path, size).map_err(|e| load_error(e, Source::Files))
    }

    /// The contents of a file `list` answered `true` for.
    pub fn add(&mut self, path: &str, bytes: Vec<u8>) -> Result<(), String> {
        self.files.add(path, bytes).map_err(|e| load_error(e, Source::Files))
    }

    /// A whole zip, as one of the pieces.
    pub fn add_zip(&mut self, bytes: &[u8]) -> Result<(), String> {
        self.files.add_zip(bytes).map_err(|e| load_error(e, Source::ZipAmong))
    }

    pub fn finish(self) -> Result<Engine, String> {
        let ds = self.files.finish().map_err(|e| load_error(e, Source::Files))?;
        Ok(Engine::new(ds))
    }
}

/// The years accepted here (1990 to 2200) are the ones the page sends: see FIRST_YEAR
/// and LAST_YEAR in the site's `Dashboard.tsx`, and change them together.
fn parse_date(s: &str) -> Option<i32> {
    let mut it = s.trim().split('-');
    let (y, m, d) = (it.next()?.parse::<i32>().ok()?, it.next()?.parse::<u32>().ok()?, it.next()?.parse::<u32>().ok()?);
    if it.next().is_some() || !(1990..=2200).contains(&y) || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some(days_from_civil(y, m, d))
}

impl Engine {
    /// Reads the zip from memory under the limits of `core::archive`.
    pub fn load(bytes: &[u8]) -> Result<Engine, String> {
        let ds = spotify_stats_core::load_bytes(bytes, &mut |_| {}).map_err(|e| load_error(e, Source::Zip))?;
        Ok(Engine::new(ds))
    }

    fn new(ds: Dataset) -> Engine {
        let lib = stats::library_stats(&ds);
        Engine { ds, lib, cache: None }
    }

    pub fn summary(&self) -> Summary {
        let ds = &self.ds;
        // The earliest and the latest start. Streams are in the order they ended,
        // so those aren't always the first and the last.
        let first = ds.plays.iter().map(|p| p.start()).min().unwrap_or(0);
        let last = ds.plays.iter().map(|p| p.start()).max().unwrap_or(0);
        // Only what a kept stream refers to is counted: a file rejected part-way
        // has its streams taken back out, but its names stay in the tables.
        let mut item_used = vec![false; ds.items.len()];
        let mut album_used = vec![false; ds.albums.len()];
        for p in &ds.plays {
            if let Some(used) = item_used.get_mut(p.item as usize) {
                *used = true;
            }
            if let Some(used) = album_used.get_mut(p.album as usize) {
                *used = true;
            }
        }
        let mut group_used = vec![false; ds.groups.len()];
        for (item, _) in ds.items.iter().zip(&item_used).filter(|(_, used)| **used) {
            if let Some(used) = group_used.get_mut(item.group as usize) {
                *used = true;
            }
        }
        let groups = |k: Kind| ds.groups.iter().zip(&group_used).filter(|(g, used)| **used && g.kind == k).count();
        let (files_read, files_ignored, files_rejected) = report::file_counts(ds);
        Summary {
            kind: report::export_kind(ds),
            has_extended: ds.has_extended,
            has_account: ds.has_account,
            has_library: report::has_library(ds),
            first_day_utc: report::date(first.div_euclid(86_400) as i32).unwrap_or_default(),
            last_day_utc: report::date(last.div_euclid(86_400) as i32).unwrap_or_default(),
            counts: Counts {
                streams: ds.plays.len(),
                extended_records: ds.report.extended_records,
                account_records: ds.report.account_records,
                tracks: ds.items.iter().zip(&item_used).filter(|(i, used)| **used && i.kind == Kind::Track).count(),
                artists: groups(Kind::Track),
                albums: album_used.iter().filter(|used| **used).count(),
                shows: groups(Kind::Episode),
                audiobooks: groups(Kind::Audiobook),
                playlists: ds.playlists.len(),
                saved_tracks: ds.library.tracks.len(),
                files_read,
                files_ignored,
                files_rejected,
            },
            views: ViewId::ALL.iter().map(|v| ViewInfo { id: *v, name: v.name(), needs_extended: v.needs_extended(), available: v.available(ds) }).collect(),
        }
    }

    pub fn report(&mut self, filter_json: &str) -> Result<Report, String> {
        // The filter comes from the page, not from the export; still, its
        // text is not echoed back.
        let input: FilterInput = serde_json::from_str(filter_json).map_err(|_| "The filter could not be understood.".to_string())?;

        let asked = input.time_zone.as_deref().unwrap_or("UTC");
        // Only names from the time zone database: not "+02:00", nor the rules
        // some systems write in the TZ variable.
        let parsed = Tz::get(asked).ok().filter(|tz| tz.iana_name().is_some());
        let known = parsed.is_some();
        let tz = parsed.unwrap_or(Tz::UTC);
        let (lo, hi) = stats::day_range(&self.ds, tz.clone());

        let period = input.period.unwrap_or(Period::All);
        let bad_date = || "Dates must be written like 2024-01-31.".to_string();
        let (from_day, to_day) = match period {
            Period::All => (lo, hi),
            Period::Last30 => (hi - 29, hi),
            Period::Last365 => (hi - 364, hi),
            Period::Year => {
                let y = input.year.filter(|y| (1990..=2200).contains(y)).ok_or_else(|| "Choose a year for this period.".to_string())?;
                (days_from_civil(y, 1, 1), days_from_civil(y, 12, 31))
            }
            Period::Custom => {
                let from = input.from.as_deref().map(|s| parse_date(s).ok_or_else(bad_date)).transpose()?.unwrap_or(lo);
                let to = input.to.as_deref().map(|s| parse_date(s).ok_or_else(bad_date)).transpose()?.unwrap_or(hi);
                (from, to)
            }
        };
        let content = match input.content.unwrap_or(ContentInput::All) {
            ContentInput::All => Content::All,
            ContentInput::Music => Content::Music,
            ContentInput::Podcasts => Content::Podcasts,
            ContentInput::Audiobooks => Content::Audiobooks,
        };
        let filter = Filter { tz: tz.clone(), from_day, to_day, content, include_private: input.include_private.unwrap_or(true) };

        let options = Options {
            limit: input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT),
            artist_search: input.artist_search.unwrap_or_default().trim().to_lowercase(),
            track_search: input.track_search.unwrap_or_default().trim().to_lowercase(),
            artist: input.artist,
            playlist: input.playlist,
            views: input.views,
        };
        let used = FilterUsed {
            time_zone: tz.iana_name().unwrap_or("UTC").to_string(),
            time_zone_known: known,
            period: match period {
                Period::All => "all",
                Period::Last30 => "last30",
                Period::Last365 => "last365",
                Period::Year => "year",
                Period::Custom => "custom",
            },
            year: input.year.filter(|_| period == Period::Year),
            from: report::date(from_day).unwrap_or_default(),
            to: report::date(to_day).unwrap_or_default(),
            content: report::content_name(content),
            include_private: filter.include_private,
            limit: options.limit,
        };
        let range = Range {
            from: report::date(lo).unwrap_or_default(),
            to: report::date(hi).unwrap_or_default(),
            years: (civil_from_days(lo).0..=civil_from_days(hi).0).collect(),
        };

        if self.cache.as_ref().is_none_or(|(f, _, _)| *f != filter) {
            let stats = stats::compute(&self.ds, &filter);
            let more = extras::compute(&self.ds, &filter, &stats);
            self.cache = Some((filter, stats, more));
        }
        let (_, stats, more) = self.cache.as_ref().expect("the stats were just stored");
        Ok(report::build(&self.ds, &self.lib, stats, more, used, range, &options))
    }
}

fn json<T: Serialize>(value: &T) -> Result<String, String> {
    serde_json::to_string(value).map_err(|_| "The result could not be prepared.".to_string())
}

impl Engine {
    pub fn summary_json(&self) -> Result<String, String> {
        json(&self.summary())
    }
    pub fn report_json(&mut self, filter_json: &str) -> Result<String, String> {
        json(&self.report(filter_json)?)
    }
}

#[cfg(test)]
mod tests {
    //! Everything here runs on generated fake exports. No real data is used.

    use serde_json::Value;
    use spotify_stats_fixtures as fx;

    use super::*;

    fn engine(extended: bool, account: bool) -> Engine {
        Engine::load(&fx::zip_bytes(&fx::export_files(extended, account, 800)).unwrap()).unwrap()
    }

    fn report(e: &mut Engine, filter: &str) -> Value {
        serde_json::from_str(&e.report_json(filter).unwrap()).unwrap()
    }

    fn sum(v: &Value) -> u64 {
        v.as_array().unwrap().iter().map(|x| x.as_u64().unwrap()).sum()
    }

    #[test]
    fn summary_says_what_the_export_holds() {
        let e = engine(true, true);
        let s: Value = serde_json::from_str(&e.summary_json().unwrap()).unwrap();
        assert_eq!(s["kind"], "both");
        assert_eq!(s["hasLibrary"], true);
        assert_eq!(s["firstDayUtc"], "2020-01-01");
        assert!(s["counts"]["streams"].as_u64().unwrap() > 2000);
        assert_eq!(s["counts"]["playlists"], 1);
        let views = s["views"].as_array().unwrap();
        assert_eq!(views.len(), 18);
        assert!(views.iter().all(|v| v["available"] == true));
        assert_eq!(views[15]["id"], "offlinePrivate");
        assert_eq!(views[10]["name"], "Make a playlist");
        assert_eq!(views[7]["name"], "Month by month");
        assert_eq!(views[5]["name"], "Tracks & albums");

        let e = engine(false, true);
        let s: Value = serde_json::from_str(&e.summary_json().unwrap()).unwrap();
        assert_eq!(s["kind"], "account");
        let off: Vec<&str> = s["views"].as_array().unwrap().iter().filter(|v| v["available"] == false).map(|v| v["id"].as_str().unwrap()).collect();
        assert_eq!(off, ["skips", "shuffle", "devices", "countries", "offlinePrivate"]);
    }

    #[test]
    fn the_whole_report_adds_up() {
        let mut e = engine(true, true);
        let r = report(&mut e, r#"{"timeZone":"Europe/Lisbon"}"#);
        assert_eq!(r["filter"]["timeZone"], "Europe/Lisbon");
        assert_eq!(r["filter"]["timeZoneKnown"], true);
        assert_eq!(r["filter"]["period"], "all");
        assert_eq!(r["filter"]["from"], r["range"]["from"]);
        assert_eq!(r["empty"], false);
        for v in ViewId::ALL {
            let key = serde_json::to_value(v).unwrap();
            assert!(r[key.as_str().unwrap()].is_object(), "{key} is missing");
        }

        let total = r["overview"]["totalMs"].as_u64().unwrap();
        assert!(total > 0);
        assert_eq!(sum(&r["overview"]["monthlyMs"]), total);
        assert_eq!(r["overview"]["monthlyMs"].as_array().unwrap().len(), r["months"].as_array().unwrap().len());
        assert_eq!(r["overview"]["years"].as_array().unwrap().len(), r["years"].as_array().unwrap().len());
        assert!(r["overview"]["years"][0]["topTrack"]["artist"].as_str().unwrap().starts_with("Artist "));

        let t = &r["time"];
        assert_eq!(sum(&t["daily"]["ms"]), total);
        assert_eq!(sum(&t["weekly"]["ms"]), total);
        assert_eq!(sum(&t["yearlyMs"]), total);
        assert_eq!(t["daily"]["ms"].as_array().unwrap().len() as u64, r["overview"]["calendarDays"].as_u64().unwrap());
        assert_eq!(t["biggestDays"][0]["ms"], t["biggestDay"]["ms"]);
        assert!(t["biggestDays"].as_array().unwrap().len() <= 50);
        assert_eq!(sum(&t["sessions"]["histogram"]), t["sessions"]["count"].as_u64().unwrap());

        let h = &r["habits"];
        assert_eq!(h["totalMs"].as_u64().unwrap(), total);
        assert_eq!(sum(&h["byHour"]), total);
        assert_eq!(sum(&h["monthOfYear"]), total);
        assert_eq!(h["hourWeekday"].as_array().unwrap().len(), 7);
        assert_eq!(h["topArtistByHour"].as_array().unwrap().len(), 24);
        let parts = &h["parts"];
        assert_eq!(["night", "morning", "afternoon", "evening"].iter().map(|k| parts[*k].as_u64().unwrap()).sum::<u64>(), total);
        assert_eq!(h["weekdayDays"].as_u64().unwrap() + h["weekendDays"].as_u64().unwrap(), r["overview"]["calendarDays"].as_u64().unwrap());

        let a = &r["artists"];
        assert_eq!(a["count"], 40);
        assert_eq!(a["byTime"]["total"], 40);
        assert_eq!(a["byTime"]["rows"].as_array().unwrap().len(), 40);
        assert_eq!(a["byTime"]["rows"][0]["name"], a["topName"]);
        assert!(a["selected"].is_null());
        assert_eq!(a["acrossYears"].as_array().unwrap().len(), 8);
        let rows = a["byPlays"]["rows"].as_array().unwrap();
        assert!(rows.windows(2).all(|w| w[0]["plays"].as_u64() >= w[1]["plays"].as_u64()));

        let tr = &r["tracks"];
        assert_eq!(tr["byTime"]["rows"].as_array().unwrap().len(), 100);
        assert!(tr["byTime"]["total"].as_u64().unwrap() > 100);
        assert_eq!(tr["hasAlbums"], true);
        assert_eq!(tr["byPlays"]["rows"][0]["name"], tr["mostPlayed"]["name"]);

        let p = &r["podcasts"];
        assert!(p["shows"]["total"].as_u64().unwrap() > 0);
        assert_eq!(p["shows"]["total"], p["showsCount"]);
        assert_eq!(sum(&p["yearly"]["podcastMs"]), p["podcastMs"].as_u64().unwrap());

        let k = &r["skips"];
        assert!(k["skipRate"].as_f64().unwrap() > 0.05 && k["skipRate"].as_f64().unwrap() < 0.5);
        assert_eq!(k["ends"][0]["reason"], "trackdone");
        assert_eq!(k["ends"][1]["label"], "forward button");
        assert_eq!(sum(&k["lengthHistogram"]), r["overview"]["streams"].as_u64().unwrap());

        let sh = &r["shuffle"];
        assert_eq!(sh["on"]["streams"].as_u64().unwrap() + sh["off"]["streams"].as_u64().unwrap(), sh["streams"].as_u64().unwrap());

        let d = &r["devices"];
        assert!(d["families"].as_array().unwrap().len() >= 3);
        assert_eq!(d["families"][0]["yearlyMs"].as_array().unwrap().len(), r["years"].as_array().unwrap().len());

        let c = &r["countries"];
        assert_eq!(c["count"], 2);
        assert_eq!(c["rows"][0]["code"], "XA");
        assert_eq!(c["stays"]["total"].as_u64().unwrap(), c["moves"].as_u64().unwrap() + 1);

        let l = &r["library"];
        assert_eq!(l["playlistCount"], 1);
        assert_eq!(l["playlists"]["rows"][0]["name"], "Fake playlist");
        assert!(l["selected"].is_null());
        assert_eq!(l["savedNeverPlayed"], 1);

        let data = &r["data"];
        assert_eq!(data["kind"], "both");
        assert!(data["files"].as_array().unwrap().iter().any(|f| f["status"] == "ignored" && f["name"].as_str().unwrap().ends_with("SearchQueries.json")));
    }

    #[test]
    fn the_added_views_add_up() {
        let mut e = engine(true, true);
        let r = report(&mut e, r#"{"timeZone":"Europe/Lisbon","playlist":0}"#);
        let total = r["overview"]["totalMs"].as_u64().unwrap();
        let months = r["months"].as_array().unwrap().len();
        let years = r["years"].as_array().unwrap().len();

        // Month by month: the months with listening, newest first, and their time.
        let t = &r["timeline"];
        let rows = t["months"].as_array().unwrap();
        assert!(rows.len() <= months && !rows.is_empty());
        assert_eq!(rows.iter().map(|m| m["ms"].as_u64().unwrap()).sum::<u64>(), total);
        assert!(rows.windows(2).all(|w| w[0]["month"].as_str() > w[1]["month"].as_str()));
        assert!(rows[0]["topArtist"]["name"].as_str().unwrap().starts_with("Artist "));
        assert!(rows[0]["topTrack"]["ms"].as_u64().unwrap() <= rows[0]["topArtist"]["ms"].as_u64().unwrap());
        assert!(rows.iter().all(|m| m["artists"].as_u64() <= m["tracks"].as_u64()));
        let tops = t["years"].as_array().unwrap();
        assert_eq!(tops.len(), years);
        // The year's first artist is the one the overview names for it.
        assert_eq!(tops[0]["artists"][0]["name"], r["overview"]["years"][0]["topArtist"]);
        assert_eq!(tops[0]["artists"].as_array().unwrap().len(), 5);
        let a = tops[0]["tracks"].as_array().unwrap();
        assert!(a.windows(2).all(|w| w[0]["ms"].as_u64() >= w[1]["ms"].as_u64()));
        assert!(t["artistReigns"].as_array().unwrap().iter().map(|x| x["months"].as_u64().unwrap()).sum::<u64>() <= rows.len() as u64);

        // Discovery: shares are shares, and every artist was found in some year.
        let d = &r["discovery"];
        assert_eq!(d["monthlyNewShare"].as_array().unwrap().len(), months);
        assert_eq!(d["monthlyArtists"].as_array().unwrap().len(), months);
        assert_eq!(d["yearlyTop10Share"].as_array().unwrap().len(), years);
        for rate in d["monthlyNewShare"].as_array().unwrap().iter().chain(d["yearlyTop10Share"].as_array().unwrap()) {
            assert!((0.0..=1.0).contains(&rate.as_f64().unwrap()));
        }
        assert!(d["newShare"].as_f64().unwrap() > 0.0 && d["newShare"].as_f64().unwrap() <= 1.0);
        assert_eq!(d["finds"].as_array().unwrap().iter().map(|y| y["count"].as_u64().unwrap()).sum::<u64>(), r["artists"]["count"].as_u64().unwrap());
        let loyal = d["loyal"]["rows"].as_array().unwrap();
        assert!(loyal.windows(2).all(|w| w[0]["months"].as_u64() >= w[1]["months"].as_u64()));
        assert!(loyal[0]["months"].as_u64().unwrap() as usize <= months && loyal[0]["days"].as_u64() >= loyal[0]["months"].as_u64());

        // Records.
        let k = &r["records"];
        assert_eq!(k["first"]["at"].as_str().unwrap().len(), 16);
        assert!(k["first"]["at"].as_str() < k["last"]["at"].as_str());
        let m = k["milestones"].as_array().unwrap();
        assert_eq!(m[0]["n"], 1);
        assert_eq!(m[3]["n"], 1000);
        assert!(m.windows(2).all(|w| w[0]["day"].as_str() <= w[1]["day"].as_str()));
        assert!(m.last().unwrap()["n"].as_u64() <= r["overview"]["plays"].as_u64());
        assert_eq!(k["mostPlaysDay"]["count"].as_u64().unwrap(), r["time"]["daily"]["plays"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap()).max().unwrap());
        assert!(k["mostArtistsDay"]["count"].as_u64() <= k["mostTracksDay"]["count"].as_u64());
        assert!(k["biggestWeek"]["ms"].as_u64() >= r["time"]["biggestDay"]["ms"].as_u64());
        assert_eq!(k["biggestWeek"]["ms"].as_u64().unwrap(), r["time"]["weekly"]["ms"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap()).max().unwrap());
        assert!(k["biggestMonth"]["ms"].as_u64() >= k["biggestWeek"]["ms"].as_u64() && k["biggestYear"]["ms"].as_u64() >= k["biggestMonth"]["ms"].as_u64());
        let days = k["artistDays"].as_array().unwrap();
        assert!(!days.is_empty() && days.len() <= 50);
        assert!(days[0]["ms"].as_u64() <= r["time"]["biggestDay"]["ms"].as_u64());
        assert!(k["longestStream"]["ms"].as_u64().unwrap() > 0);
        for list in ["artistStreaks", "trackStreaks"] {
            let rows = k[list]["rows"].as_array().unwrap();
            assert!(rows.iter().all(|s| s["days"].as_u64().unwrap() >= 3));
            assert!(rows.windows(2).all(|w| w[0]["days"].as_u64() >= w[1]["days"].as_u64()));
        }
        assert!(k["loops"].as_array().unwrap().iter().all(|l| l["plays"].as_u64().unwrap() >= 3));

        // Skips and shuffle by hour: rates, one per hour.
        assert_eq!(r["skips"]["hourlySkipRate"].as_array().unwrap().len(), 24);
        assert_eq!(r["skips"]["weekdaySkipRate"].as_array().unwrap().len(), 7);
        assert_eq!(r["shuffle"]["hourlyRate"].as_array().unwrap().len(), 24);
        assert!(r["skips"]["hourlySkipRate"].as_array().unwrap().iter().any(|v| v.as_f64().unwrap() > 0.0));

        // The library: the picked playlist's tracks carry their plays.
        let l = &r["library"];
        let sel = &l["selected"];
        let tracks = sel["tracks"]["rows"].as_array().unwrap();
        assert_eq!(tracks.len(), 6);
        assert_eq!(tracks.iter().map(|t| t["plays"].as_u64().unwrap()).sum::<u64>(), l["playlists"]["rows"][0]["plays"].as_u64().unwrap());
        assert_eq!(sel["neverPlayed"].as_u64().unwrap(), 6 - l["playlists"]["rows"][0]["played"].as_u64().unwrap());
        assert_eq!(sel["artists"][0]["name"], "Artist 03");
        assert_eq!(sel["artists"][0]["tracks"], 6);
        assert_eq!(sel["addedYears"][0]["name"], "2021");
        assert_eq!(l["added"]["months"][0], "2021-01");
        assert_eq!(l["added"]["tracks"][0], 6);
        assert_eq!(l["playlistArtists"]["rows"][0]["playlists"], 1);
        assert_eq!(l["shared"]["total"], 0);
        // Tracks of the playlist's artist that are in it are not "unsaved".
        assert!(!l["unsaved"]["rows"].as_array().unwrap().is_empty());
        assert!(l["unsaved"]["rows"].as_array().unwrap().iter().all(|t| t["plays"].as_u64().unwrap() >= 10 && t["name"] != "Song 3-1"));

        // Devices: each kind's hours of the day add up to its time.
        let families = r["devices"]["families"].as_array().unwrap();
        assert!(!families.is_empty());
        for f in families {
            let hourly = f["hourlyMs"].as_array().unwrap();
            assert_eq!(hourly.len(), 24);
            assert_eq!(hourly.iter().map(|h| h.as_u64().unwrap()).sum::<u64>(), f["ms"].as_u64().unwrap());
        }
    }

    #[test]
    fn playlists_to_make_and_the_card() {
        let mut e = engine(true, false);
        let r = report(&mut e, r#"{"timeZone":"Europe/Lisbon","views":["mixes","card","overview","tracks"]}"#);
        let mixes = r["mixes"]["mixes"].as_array().unwrap();
        let keys: Vec<&str> = mixes.iter().map(|m| m["key"].as_str().unwrap()).collect();
        assert!(keys.starts_with(&["top", "time", "oneEach"]), "{keys:?}");
        for m in mixes {
            let tracks = m["tracks"].as_array().unwrap();
            assert!(!tracks.is_empty() && tracks.len() <= 100);
            // From the extended history, every track has its Spotify id: 22 letters and digits.
            assert!(tracks.iter().all(|t| t["id"].as_str().is_some_and(|id| id.len() == 22 && id.bytes().all(|b| b.is_ascii_alphanumeric()))));
        }
        // The most played list is the tracks view's own order.
        let top = mixes[0]["tracks"].as_array().unwrap();
        assert!(top.windows(2).all(|w| w[0]["plays"].as_u64() >= w[1]["plays"].as_u64()));
        assert_eq!(top[0]["name"], r["tracks"]["byPlays"]["rows"][0]["name"]);
        // One per artist: no artist twice.
        let one = mixes[2]["tracks"].as_array().unwrap();
        let artists: std::collections::HashSet<&str> = one.iter().map(|t| t["artist"].as_str().unwrap()).collect();
        assert_eq!(artists.len(), one.len());

        let o = &r["card"];
        // A year's top track is a track and its new artists are artists, though
        // the fake history has podcast episodes far longer than any song.
        let all = report(&mut e, r#"{"views":["overview","artists"]}"#);
        let years = all["overview"]["years"].as_array().unwrap();
        assert!(years.iter().all(|y| y["topTrack"]["name"].as_str().unwrap().starts_with("Song ")));
        assert_eq!(years.iter().map(|y| y["newArtists"].as_u64().unwrap()).sum::<u64>(), all["artists"]["count"].as_u64().unwrap());
        // The card: the same totals as the overview, ten of each list by time,
        // tracks with their artist and how many times they were played.
        assert_eq!(o["totalMs"], r["overview"]["totalMs"]);
        assert_eq!(o["plays"], r["overview"]["plays"]);
        for list in ["topArtists", "topTracks", "topAlbums"] {
            let rows = o[list].as_array().unwrap();
            assert_eq!(rows.len(), 10, "{list}");
            assert!(rows.windows(2).all(|w| w[0]["ms"].as_u64() >= w[1]["ms"].as_u64()));
            assert!(rows.iter().all(|row| row["name"].as_str().unwrap().starts_with(if list == "topArtists" { "Artist " } else if list == "topTracks" { "Song " } else { "" })));
        }
        assert!(o["topTracks"][0]["plays"].as_u64().unwrap() > 0 && o["topTracks"][0]["artist"].as_str().unwrap().starts_with("Artist "));
        assert!(o["topArtists"][0]["artist"].is_null());
        assert!(o["skipRate"].as_f64().is_some() && o["peakHour"].as_u64().unwrap() < 24 && o["peakWeekday"].as_u64().unwrap() < 7);
        assert!(o["longestStreak"].as_u64().unwrap() >= 1 && o["biggestDay"]["ms"].as_u64().unwrap() > 0);
        assert!(o["newArtists"].as_u64() <= o["artists"].as_u64());

        // A URI that is not a track's 22 characters is not kept.
        let bad = r#"[{"ts":"2021-03-04T10:00:00Z","ms_played":200000,"master_metadata_track_name":"T","master_metadata_album_artist_name":"A","spotify_track_uri":"spotify:track:<script>alert(1)</script>"}]"#;
        let path = "x/Streaming_History_Audio_2021.json";
        let mut f = Folder::default();
        assert!(f.list(path, bad.len() as u64).unwrap());
        f.add(path, bad.as_bytes().to_vec()).unwrap();
        let mut e = f.finish().unwrap();
        let r = report(&mut e, r#"{"views":["mixes"]}"#);
        assert!(r["mixes"]["mixes"][0]["tracks"][0]["id"].is_null());
    }

    #[test]
    fn the_added_views_follow_the_filter() {
        let mut e = engine(true, true);
        let r = report(&mut e, r#"{"content":"podcasts"}"#);
        // With podcasts asked for, shows take the artists' place in the rankings.
        assert!(r["timeline"]["months"][0]["topArtist"]["name"].as_str().unwrap().starts_with("Show "));
        let r = report(&mut e, r#"{"period":"year","year":2021,"views":["records","discovery"]}"#);
        assert!(r["timeline"].is_null());
        assert!(r["records"]["first"]["at"].as_str().unwrap().starts_with("2021-"));
        assert_eq!(r["discovery"]["finds"].as_array().unwrap().len(), 1);
        // What was heard in 2020 is not new in 2021: the year alone finds what
        // the whole history says was found that year.
        let whole = report(&mut e, r#"{"views":["discovery","artists"]}"#);
        let years = whole["discovery"]["finds"].as_array().unwrap();
        let in_2021 = years.iter().find(|y| y["year"] == 2021).unwrap();
        assert_eq!(r["discovery"]["finds"][0]["count"], in_2021["count"]);
        assert!(in_2021["count"].as_u64().unwrap() < years.iter().find(|y| y["year"] == 2020).unwrap()["count"].as_u64().unwrap());
        assert!(r["discovery"]["newShare"].as_f64().unwrap() < 0.9);
        let found: u64 = years.iter().map(|y| y["count"].as_u64().unwrap()).sum();
        assert_eq!(found, whole["artists"]["count"].as_u64().unwrap());
        // An account-only export has no skips, and still fills the three views.
        let mut e = engine(false, true);
        let r = report(&mut e, "{}");
        for view in ["timeline", "discovery", "records"] {
            assert!(r[view].is_object(), "{view} is missing");
        }
    }

    #[test]
    fn nothing_private_is_in_the_output() {
        let mut e = engine(true, true);
        let out = format!("{}{}", e.summary_json().unwrap(), e.report_json(r#"{"limit":1000,"playlist":0,"artist":0}"#).unwrap());
        // The fixtures put an IP address in every record, URIs in most, and a
        // user name and a search query (both "fake") in files that are never opened.
        for secret in ["203.0.113", "ip_addr", "spotify:", "\"fake\"", "searchQuery", "username", "user_agent"] {
            assert!(!out.contains(secret), "{secret} leaked");
        }
    }

    /// Real records carry more personal fields than the fixtures write, and the
    /// account data holds whole files of them. None may reach the output.
    #[test]
    fn personal_fields_and_files_never_reach_the_output() {
        let record = r#"[{"ts":"2021-03-04T10:00:00Z","username":"MARK-user","platform":"Android OS 13 API 33 (acme, Phone-1)","ms_played":200000,"conn_country":"XA","ip_addr":"198.51.100.7","ip_addr_decrypted":"2001:db8::MARK-ip","user_agent_decrypted":"MARK-agent/1.0","master_metadata_track_name":"Song","master_metadata_album_artist_name":"Artist","master_metadata_album_album_name":"Album","spotify_track_uri":"spotify:track:MARK-uri","reason_start":"clickrow","reason_end":"trackdone","shuffle":false,"skipped":false,"offline":false,"offline_timestamp":1614852000,"incognito_mode":false,"email":"MARK-mail@example.com"}]"#;
        let d = "Spotify Account Data";
        let secret = |name: &str, body: &str| (format!("{d}/{name}"), body.as_bytes().to_vec());
        let files = vec![
            ("Spotify Extended Streaming History/Streaming_History_Audio_2021.json".to_string(), record.as_bytes().to_vec()),
            secret("Userdata.json", r#"{"username":"MARK-user","email":"MARK-mail@example.com","birthdate":"MARK-birth","postalCode":"MARK-post"}"#),
            secret("Identity.json", r#"{"displayName":"MARK-name","imageUrl":"https://example.com/MARK-image"}"#),
            secret("Payments.json", r#"{"payment_method":"MARK-card","postal_code":"MARK-post"}"#),
            secret("SearchQueries.json", r#"[{"platform":"ANDROID","searchQuery":"MARK-query","searchTime":"2021-03-04"}]"#),
            secret("Inferences.json", r#"{"inferences":["MARK-inference"]}"#),
            secret("Follow.json", r#"{"userIsFollowing":["MARK-friend"]}"#),
            secret("UserAttributes.json", r#"{"username":"MARK-user","email":"MARK-mail@example.com","birthdate":"MARK-birth","gender":"MARK-gender"}"#),
            secret("Identifiers.json", r#"{"identifierType":"email","identifierValue":"MARK-mail@example.com"}"#),
            secret("DuoNewFamily.json", r#"{"address":"MARK-address"}"#),
            secret("MessageData.json", r#"{"spotify:chat:MARK-chat":{"members":["MARK-friend"],"messages":[{"from":"MARK-friend","message":"MARK-message"}]}}"#),
            secret("Wrapped2025.json", r#"{"topArtists":{"topArtistUris":["spotify:artist:MARK-uri"]},"listeningAge":{"listeningAge":99}}"#),
            secret("YourSoundCapsule.json", r#"{"stats":[{"date":"2021-01-01","topTracks":[{"name":"MARK-capsule"}]}]}"#),
            secret("AdsIdentitySecondPartyIdentifiers.json", r#"{"ids":[{"identifier":"MARK-ads"}]}"#),
            secret("UserPrompts.json", r#"{"message":"MARK-prompt"}"#),
            // Read: the artists Spotify sorts the listener into segments for.
            secret("Marquee.json", r#"[{"artistName":"Artist","segment":"Super Listeners","listenerId":"MARK-id"}]"#),
            secret("Playlist1.json", r#"{"playlists":[{"name":"Mix","lastModifiedDate":"2021-02-01","description":"My own words about it","numberOfFollowers":3,"collaborators":["MARK-friend"],"history":[{"timestamp":"2021-01-05T10:00Z","author":"MARK-author","operations":[{"kind":"remove","items":[{"track":{"trackName":"MARK-removed","artistName":"MARK-removed","albumName":"MARK-removed","trackUri":"spotify:track:MARK-uri"}}]},{"kind":"add","items":[{"episode":{"episodeName":"MARK-episode","showName":"MARK-show","episodeUri":"MARK-uri"}},{"localTrack":{"uri":"MARK-local"}}]},{"kind":"update_list_attributes","changedAttributes":["MARK-attribute"]}]}],"items":[{"track":{"trackName":"Song","artistName":"Artist","albumName":"Album","trackUri":"spotify:track:MARK-uri"},"episode":null,"localTrack":{"uri":"MARK-local"},"addedDate":"2021-01-01"}]}]}"#),
        ];
        let mut e = Engine::load(&fx::zip_bytes(&files).unwrap()).unwrap();
        let out = format!("{}{}", e.summary_json().unwrap(), e.report_json(r#"{"limit":1000,"playlist":0,"artist":0}"#).unwrap());
        assert!(out.contains("\"name\":\"Mix\"") && out.contains("Phone-1"), "the export was read");
        // A playlist's description and its counts of changed tracks are shown (the
        // episode and the local file that were added are not tracks), and the
        // segments; who changed a playlist, and what was added or removed, never.
        assert!(out.contains("My own words about it") && out.contains("\"added\":0,\"removed\":1") && out.contains("Super Listeners"), "{out}");
        for secret in ["MARK", "198.51.100", "2001:db8", "example.com", "spotify:"] {
            assert!(!out.contains(secret), "{secret} leaked");
        }
    }

    /// A crash would take the whole engine down in the browser, so records
    /// at the edges of what the parser lets through must still give a report.
    #[test]
    fn odd_records_still_give_a_report() {
        let mut recs: Vec<String> = Vec::new();
        let mut rec = |ts: &str, more: &str| recs.push(format!(r#"{{"ts":"{ts}"{more}}}"#));
        rec("2006-01-01T00:00:00Z", r#","ms_played":4294967295,"master_metadata_track_name":"A","master_metadata_album_artist_name":"B","conn_country":"ZZ","reason_start":"","reason_end":"","platform":"(""#);
        rec("2100-12-31T23:59:60Z", r#","ms_played":1e300,"episode_name":"E","platform":")(","conn_country":"toolong""#);
        rec("2020-02-30T00:00:00Z", r#","ms_played":-5,"audiobook_title":"Book","skipped":"True","shuffle":"x""#);
        rec("2020-06-01T12:00:00Z", "");
        rec("2020-06-01T12:00:00Z", r#","spotify_track_uri":"spotify:track:x","ms_played":"30000","master_metadata_album_album_name":"Only an album""#);
        for i in 0..300 {
            rec("2019-01-01T00:00:00Z", &format!(r#","ms_played":40000,"master_metadata_track_name":"T{i}","reason_start":"start {i}","reason_end":"end {i}","platform":"device {i}","conn_country":"c{}""#, i % 99));
        }
        let files = vec![("Streaming_History_Audio_0.json".to_string(), format!("[{}]", recs.join(",")).into_bytes()), ("YourLibrary.json".to_string(), br#"{"tracks":[{}, 7, {"artist":3}],"albums":"x"}"#.to_vec()), ("Playlist1.json".to_string(), br#"{"playlists":[{"items":[{"track":{}},{"track":null},{}]},{}]}"#.to_vec())];
        let mut e = Engine::load(&fx::zip_bytes(&files).unwrap()).unwrap();
        assert_eq!(e.summary().counts.streams, 305, "every record was kept");
        for filter in [
            r#"{"limit":1000,"artist":0,"playlist":0}"#,
            r#"{"timeZone":"Pacific/Kiritimati","period":"last30","artist":4294967295,"playlist":1}"#,
            r#"{"timeZone":"Pacific/Pago_Pago","period":"year","year":2006,"content":"music"}"#,
            r#"{"period":"custom","from":"1990-01-01","to":"2200-12-31","content":"podcasts","includePrivate":false}"#,
            r#"{"period":"custom","from":"2200-01-01","to":"1990-01-01","content":"audiobooks"}"#,
            r#"{"artistSearch":"b","trackSearch":"t1","limit":1}"#,
        ] {
            let out = e.report_json(filter).unwrap();
            serde_json::from_str::<Value>(&out).unwrap();
        }
    }

    #[test]
    fn filters_and_options() {
        let mut e = engine(true, true);

        let r = report(&mut e, r#"{"period":"year","year":2021,"views":["overview","tracks"]}"#);
        assert_eq!(r["filter"]["from"], "2021-01-01");
        assert_eq!(r["filter"]["to"], "2021-12-31");
        assert_eq!(r["filter"]["year"], 2021);
        assert_eq!(r["years"], serde_json::json!([2021]));
        assert_eq!(r["range"]["years"], serde_json::json!([2020, 2021, 2022]));
        assert!(r["overview"].is_object() && r["tracks"].is_object());
        assert!(r.get("artists").is_none() && r.get("data").is_none());

        let r = report(&mut e, r#"{"period":"last30","content":"podcasts","views":["overview"]}"#);
        assert_eq!(r["filter"]["content"], "podcasts");
        assert_eq!(r["overview"]["totalMs"], r["overview"]["podcastMs"]);

        // An unknown time zone falls back to UTC and says so.
        let r = report(&mut e, r#"{"timeZone":"Mars/Olympus","views":[]}"#);
        assert_eq!(r["filter"]["timeZone"], "UTC");
        assert_eq!(r["filter"]["timeZoneKnown"], false);

        // Searching narrows the lists, not the totals.
        let r = report(&mut e, r#"{"artistSearch":" ARTIST 03 ","trackSearch":"song 3-1","limit":5,"views":["artists","tracks"]}"#);
        assert_eq!(r["artists"]["count"], 40);
        assert_eq!(r["artists"]["byTime"]["total"], 1);
        assert_eq!(r["artists"]["byPlays"]["rows"][0]["name"], "Artist 03");
        let found = r["tracks"]["byTime"]["rows"].as_array().unwrap();
        assert!(!found.is_empty() && found.len() <= 5);
        assert!(found.iter().all(|t| t["name"].as_str().unwrap().starts_with("Song 3-1")));

        // Picking an artist and a playlist.
        let id = r["artists"]["byTime"]["rows"][0]["id"].as_u64().unwrap();
        let r = report(&mut e, &format!(r#"{{"artist":{id},"playlist":0,"views":["artists","library"]}}"#));
        let sel = &r["artists"]["selected"];
        assert_eq!(sel["name"], "Artist 03");
        assert_eq!(sel["yearlyMs"].as_array().unwrap().len(), r["years"].as_array().unwrap().len());
        assert!(sel["tracks"]["rows"].as_array().unwrap().iter().all(|t| t["artist"] == "Artist 03"));
        assert_eq!(r["library"]["selected"]["tracks"]["total"], 6);
        let r = report(&mut e, r#"{"artist":4000000,"playlist":9,"views":["artists","library"]}"#);
        assert!(r["artists"]["selected"].is_null() && r["library"]["selected"].is_null());

        // A period with nothing in it: only the views about the whole export remain.
        let r = report(&mut e, r#"{"period":"custom","from":"2001-01-01","to":"2001-01-31"}"#);
        assert_eq!(r["empty"], true);
        assert!(r.get("overview").is_none() && r.get("skips").is_none());
        assert!(r["library"].is_object() && r["data"].is_object());

        for (bad, why) in [("{", "filter"), (r#"{"period":"year"}"#, "year"), (r#"{"period":"custom","from":"yesterday"}"#, "Dates"), (r#"{"period":"sometimes"}"#, "filter")] {
            let err = e.report_json(bad).unwrap_err();
            assert!(err.contains(why), "{err}");
        }
    }

    /// With every kind of content shown, the lists about songs still hold only songs.
    #[test]
    fn track_lists_hold_only_tracks() {
        // An episode listened to in 25 sittings on one day, and a song played 20 times the next day.
        let mut recs: Vec<String> = Vec::new();
        for i in 0..25 {
            recs.push(format!(r#"{{"ts":"2021-05-01T{:02}:{:02}:00Z","ms_played":60000,"episode_name":"Fake Episode","episode_show_name":"Fake Show","skipped":false}}"#, 8 + i / 6, (i % 6) * 10));
        }
        for i in 0..20 {
            recs.push(format!(r#"{{"ts":"2021-05-02T{:02}:{:02}:00Z","ms_played":60000,"master_metadata_track_name":"Fake Song","master_metadata_album_artist_name":"Fake Artist","skipped":false}}"#, 8 + i / 6, (i % 6) * 10));
        }
        let files = vec![("Streaming_History_Audio_0.json".to_string(), format!("[{}]", recs.join(",")).into_bytes())];
        let mut e = Engine::load(&fx::zip_bytes(&files).unwrap()).unwrap();
        let r = report(&mut e, r#"{"views":["tracks","skips"]}"#);
        assert_eq!(r["filter"]["content"], "all");
        assert_eq!(r["tracks"]["mostInOneDay"]["name"], "Fake Song");
        assert_eq!(r["tracks"]["mostInOneDay"]["plays"], 20);
        for list in [&r["tracks"]["onRepeat"], &r["skips"]["neverSkipped"]] {
            assert_eq!(list["total"], 1, "{list}");
            assert_eq!(list["rows"][0]["name"], "Fake Song");
        }
    }

    #[test]
    fn account_only_exports_leave_out_extended_views() {
        let mut e = engine(false, true);
        let r = report(&mut e, "{}");
        assert_eq!(r["hasExtended"], false);
        for v in ["skips", "shuffle", "devices", "countries", "offlinePrivate"] {
            assert!(r.get(v).is_none(), "{v}");
        }
        assert!(r["tracks"]["byTime"]["rows"][0]["skipRate"].is_null());
        assert_eq!(r["tracks"]["hasAlbums"], false);

        let mut e = engine(true, false);
        let r = report(&mut e, "{}");
        assert!(r.get("library").is_none());
        assert!(r["skips"].is_object());
    }

    #[test]
    fn bad_files_get_a_plain_sentence() {
        let secret = b"SECRET-CONTENT not a zip at all";
        let err = Engine::load(secret).err().unwrap();
        assert!(err.contains("could not be read as a zip") && !err.contains("SECRET"), "{err}");

        let none = fx::zip_bytes(&[("notes/SECRET.txt".to_string(), secret.to_vec())]).unwrap();
        let err = Engine::load(&none).err().unwrap();
        assert!(err.contains("No Spotify streaming history") && !err.contains("SECRET"), "{err}");

        // A file that is not JSON is rejected on its own; the reason names no content.
        let mut files = fx::export_files(true, false, 50);
        files.push(("x/Streaming_History_Audio_bad.json".to_string(), b"[{\"ts\": SECRET".to_vec()));
        // A path that climbs out of the folder is never read.
        files.push(("../../Streaming_History_Audio_out.json".to_string(), fx::extended_json(9, 10, fx::T2020).into_bytes()));
        let mut e = Engine::load(&fx::zip_bytes(&files).unwrap()).unwrap();
        let out = e.report_json(r#"{"views":["data"]}"#).unwrap();
        assert!(!out.contains("SECRET"));
        let r: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(r["data"]["filesRejected"], 2);
        assert_eq!(r["data"]["streams"], 105);
    }

    /// A file rejected part-way adds no stream, and none of its names to the
    /// header's counts or to what the views offer.
    #[test]
    fn a_file_rejected_part_way_adds_nothing() {
        let good = fx::export_files(false, true, 50);
        let before = Engine::load(&fx::zip_bytes(&good).unwrap()).unwrap().summary().counts;

        let broken = r#"[{"ts":"2021-05-01T10:00:00Z","ms_played":200000,"master_metadata_track_name":"Only Here","master_metadata_album_artist_name":"Only Here Artist","master_metadata_album_album_name":"Only Here Album","spotify_track_uri":"spotify:track:onlyhere"},{"ts": "#;
        let mut files = good.clone();
        files.push(("x/Streaming_History_Audio_cut.json".to_string(), broken.as_bytes().to_vec()));
        let mut e = Engine::load(&fx::zip_bytes(&files).unwrap()).unwrap();
        let after = e.summary().counts;
        assert_eq!(
            (after.streams, after.tracks, after.artists, after.albums, after.shows),
            (before.streams, before.tracks, before.artists, before.albums, before.shows)
        );
        let out = e.report_json(r#"{"views":["data","tracks"]}"#).unwrap();
        assert!(!out.contains("Only Here"));
        let r: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(r["data"]["filesRejected"], 1);
        // The account data names no albums, and the broken file's one doesn't count.
        assert_eq!(r["tracks"]["hasAlbums"], false);
    }

    /// Spotify sends the account data and the extended history apart: two
    /// zips, opened together, are one export.
    #[test]
    fn two_zips_open_as_one_export() {
        let zip = |extended: bool, account: bool| fx::zip_bytes(&fx::export_files(extended, account, 300)).unwrap();
        let mut both = Folder::default();
        both.add_zip(&zip(true, false)).unwrap();
        both.add_zip(&zip(false, true)).unwrap();
        let mut e = both.finish().unwrap();
        assert_eq!(e.summary_json().unwrap(), Engine::load(&zip(true, true)).unwrap().summary_json().unwrap());

        let r = report(&mut e, r#"{"views":["discovery","library","data"],"playlist":0}"#);
        // The listener segments, the most engaged first, with the period's listening.
        let segments = r["discovery"]["segments"].as_array().unwrap();
        assert_eq!(segments.iter().map(|s| s["name"].as_str().unwrap()).collect::<Vec<_>>(), ["Super Listeners", "Light listeners", "Previously Active Listeners"]);
        assert_eq!(segments.iter().map(|s| (s["artists"].as_u64().unwrap(), s["heard"].as_u64().unwrap())).collect::<Vec<_>>(), [(1, 1), (2, 2), (1, 0)]);
        assert_eq!(segments[0]["rows"]["rows"][0]["name"], "Artist 01");
        assert!(segments[0]["rows"]["rows"][0]["ms"].as_u64().unwrap() > 0 && segments[0]["ms"] == segments[0]["rows"]["rows"][0]["ms"]);
        assert_eq!(segments[2]["rows"]["rows"][0], serde_json::json!({"name": "Nobody", "ms": 0, "plays": 0, "last": null}));
        // The playlists' change history.
        let l = &r["library"];
        assert_eq!(l["changes"], serde_json::json!({"months": ["2021-01", "2021-02"], "added": [4, 3], "removed": [0, 1]}));
        assert_eq!((&l["playlists"]["rows"][0]["followers"], &l["playlists"]["rows"][0]["added"], &l["playlists"]["rows"][0]["removed"]), (&serde_json::json!(2), &serde_json::json!(7), &serde_json::json!(1)));
        assert_eq!(l["selected"]["description"], "A fake description");
        assert_eq!((&r["data"]["playlistsMerged"], &r["data"]["librariesReplaced"], &r["data"]["segmentsReplaced"]), (&serde_json::json!(0), &serde_json::json!(0), &serde_json::json!(0)));

        // The same account data twice: its playlist is kept once, and said so.
        let mut twice = Folder::default();
        twice.add_zip(&zip(false, true)).unwrap();
        twice.add_zip(&zip(false, true)).unwrap();
        let mut e = twice.finish().unwrap();
        let r = report(&mut e, r#"{"views":["data","library"]}"#);
        assert_eq!((&r["data"]["playlistsMerged"], &r["library"]["playlistCount"]), (&serde_json::json!(1), &serde_json::json!(1)));
        assert_eq!((&r["data"]["librariesReplaced"], &r["data"]["segmentsReplaced"], &r["library"]["hasFollowers"]), (&serde_json::json!(1), &serde_json::json!(1), &serde_json::json!(true)));

        // A zip among them that can't be read ends the load, with a sentence that names no content.
        let mut bad = Folder::default();
        bad.add_zip(&zip(true, false)).unwrap();
        let err = bad.add_zip(b"SECRET-CONTENT not a zip at all").unwrap_err();
        assert!(err.contains("One of the zips") && !err.contains("SECRET"), "{err}");
        let mut none = Folder::default();
        none.add_zip(&fx::zip_bytes(&[("notes/SECRET.txt".to_string(), b"x".to_vec())]).unwrap()).unwrap();
        let err = none.finish().err().unwrap();
        assert!(err.contains("No Spotify streaming history") && err.contains("what you picked") && !err.contains("SECRET"), "{err}");
    }

    /// Loads files the way the page's worker does: every file is listed, and
    /// only the ones the engine asks for have their contents handed over.
    fn folder(files: &[(String, Vec<u8>)]) -> Result<Engine, String> {
        let mut folder = Folder::default();
        let mut wanted = Vec::new();
        for (path, bytes) in files {
            if folder.list(path, bytes.len() as u64)? {
                wanted.push((path, bytes));
            }
        }
        for (path, bytes) in wanted {
            folder.add(path, bytes.clone())?;
        }
        folder.finish()
    }

    #[test]
    fn a_folder_gives_what_its_zip_gives() {
        for (extended, account) in [(true, false), (false, true), (true, true)] {
            let files = fx::export_files(extended, account, 400);
            let mut from_zip = Engine::load(&fx::zip_bytes(&files).unwrap()).unwrap();
            let mut from_folder = folder(&files).unwrap();
            assert_eq!(from_zip.summary_json().unwrap(), from_folder.summary_json().unwrap());
            for filter in ["{}", r#"{"timeZone":"Europe/Lisbon","period":"year","year":2021,"content":"music","artist":0,"playlist":0}"#] {
                assert_eq!(from_zip.report_json(filter).unwrap(), from_folder.report_json(filter).unwrap(), "{extended} {account} {filter}");
            }
        }
        // Both kinds in one folder are merged: each is there, and the views of both are filled.
        let both = folder(&fx::export_files(true, true, 400)).unwrap().summary();
        assert_eq!(both.kind, "both");
        assert!(both.has_extended && both.has_account && both.has_library);
    }

    #[test]
    fn folder_problems_get_a_plain_sentence() {
        let secret = b"SECRET-CONTENT".to_vec();
        // The wrong folder: nothing in it is streaming history.
        let err = folder(&[("Holiday/SECRET.txt".to_string(), secret.clone()), ("Holiday/notes.json".to_string(), secret.clone())]).err().unwrap();
        assert!(err.contains("No Spotify streaming history") && err.contains("2 files") && !err.contains("SECRET"), "{err}");
        // An empty one.
        assert!(folder(&[]).err().unwrap().contains("No Spotify streaming history"));
        // Far too many files: stopped while listing, before any contents.
        let mut f = Folder::default();
        let err = (0..6000).find_map(|i| f.list(&format!("x/{i}.txt"), 1).err()).unwrap();
        assert!(err.contains("too many files"), "{err}");
        // Contents for a file the engine left out are refused.
        let mut f = Folder::default();
        assert!(!f.list("MyData/SearchQueries.json", 14).unwrap());
        assert!(f.add("MyData/SearchQueries.json", secret.clone()).is_err());
        assert!(f.add("MyData/StreamingHistory_music_0.json", secret).is_err());

        // A broken file and an unsafe path are rejected on their own, as in a zip.
        let mut files = fx::export_files(true, false, 50);
        files.push(("x/Streaming_History_Audio_bad.json".to_string(), b"[{\"ts\": SECRET".to_vec()));
        files.push(("../../Streaming_History_Audio_out.json".to_string(), fx::extended_json(9, 10, fx::T2020).into_bytes()));
        let mut e = folder(&files).unwrap();
        let out = e.report_json(r#"{"views":["data"]}"#).unwrap();
        assert!(!out.contains("SECRET"));
        let r: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(r["data"]["filesRejected"], 2);
        assert_eq!(r["data"]["streams"], 105);
    }

    /// `cargo test -p spotify-stats-wasm --release -- --ignored --nocapture`
    /// prints how long a large export takes natively.
    #[test]
    #[ignore = "timing run, not a check"]
    fn timing_on_a_large_export() {
        use std::time::Instant;
        let zip = fx::zip_bytes(&fx::large_extended_files(300_000)).unwrap();
        let t = Instant::now();
        let mut e = Engine::load(&zip).unwrap();
        let summary = e.summary_json().unwrap();
        let load = t.elapsed();
        let t = Instant::now();
        let first = e.report_json(r#"{"timeZone":"Europe/Lisbon"}"#).unwrap();
        let report = t.elapsed();
        let t = Instant::now();
        let again = e.report_json(r#"{"timeZone":"Europe/Lisbon","trackSearch":"song 3","views":["tracks"]}"#).unwrap();
        let search = t.elapsed();
        let s: Value = serde_json::from_str(&summary).unwrap();
        println!("zip {} MB, {} streams, {} tracks", zip.len() >> 20, s["counts"]["streams"], s["counts"]["tracks"]);
        println!("load {load:?}, full report {report:?} ({} KB of JSON), search in one view {search:?} ({} KB)", first.len() >> 10, again.len() >> 10);
    }
}

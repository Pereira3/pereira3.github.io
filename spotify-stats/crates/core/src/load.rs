//! Loads an export from a zip, a folder, or zips and separate files together,
//! into a [`Dataset`].

use std::path::Path;

use crate::archive::{self, ArchiveError, Limits, Role};
use crate::model::{flag, Builder, Dataset, Kind};
use crate::parse;

#[derive(Clone, Debug, Default)]
pub struct Progress {
    pub done: u64,
    pub total: u64,
    pub file: String,
}

#[derive(Debug)]
pub enum LoadError {
    Archive(ArchiveError),
    /// Nothing usable was found; the report says what was seen.
    NoHistory(Box<crate::model::LoadReport>),
}

impl std::fmt::Display for LoadError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LoadError::Archive(e) => e.fmt(f),
            LoadError::NoHistory(r) => write!(
                f,
                "no Spotify streaming history was found ({} files looked at). \
                 Pick the zip Spotify sent you, or the folder it unpacks to.",
                r.entries_total
            ),
        }
    }
}

pub fn load_path(path: &Path, on_progress: &mut dyn FnMut(Progress)) -> Result<Dataset, LoadError> {
    load_with_limits(path, &Limits::default(), on_progress)
}

pub fn load_with_limits(path: &Path, limits: &Limits, on_progress: &mut dyn FnMut(Progress)) -> Result<Dataset, LoadError> {
    load_from(Source::Path(path), limits, on_progress)
}

/// Loads a zip that is already in memory, under the default limits.
pub fn load_bytes(bytes: &[u8], on_progress: &mut dyn FnMut(Progress)) -> Result<Dataset, LoadError> {
    load_bytes_with_limits(bytes, &Limits::default(), on_progress)
}

pub fn load_bytes_with_limits(bytes: &[u8], limits: &Limits, on_progress: &mut dyn FnMut(Progress)) -> Result<Dataset, LoadError> {
    load_from(Source::Bytes(bytes), limits, on_progress)
}

enum Source<'a> {
    Path(&'a Path),
    Bytes(&'a [u8]),
}

/// Turns the files of an export into a dataset, one file at a time, however
/// they arrive (a zip's entries, a folder's files).
#[derive(Default)]
struct Taker {
    b: Builder,
    bad: u32,
    over: u32,
    ext: u32,
    acc: u32,
}

impl Taker {
    /// Parses one file. Answers with the number of records taken from it.
    fn take(&mut self, e: archive::Entry<'_>) -> Result<u32, String> {
        let b = &mut self.b;
        match e.role {
            Role::ExtendedAudio | Role::ExtendedVideo | Role::AccountHistory => {
                let before = b.ds.plays.len();
                // Records are added while the file is still being read. If it turns
                // out to be broken further on, take them back out, so a file listed
                // as rejected adds nothing to the stats. (The names it brought stay
                // in the tables, unused: whoever counts names counts the used ones.)
                let c = match parse::parse_history(&e.bytes, e.role == Role::ExtendedVideo, b) {
                    Ok(c) => c,
                    Err(err) => {
                        b.ds.plays.truncate(before);
                        return Err(err);
                    }
                };
                self.bad += c.bad;
                self.over += c.over;
                for p in &b.ds.plays[before..] {
                    if p.has(flag::EXTENDED) {
                        self.ext += 1
                    } else {
                        self.acc += 1
                    }
                }
                Ok(c.records)
            }
            Role::Playlist => parse::parse_playlists(&e.bytes, e.source, b),
            Role::Library => parse::parse_library(&e.bytes, b),
            Role::Segments => parse::parse_segments(&e.bytes, b),
            Role::Ignored => Ok(0),
        }
    }

    /// Everything has been read: merges the two kinds of history, sorts, and
    /// removes duplicates.
    fn finish(self, mut report: crate::model::LoadReport) -> Result<Dataset, LoadError> {
        let (bad, ext, acc) = (self.bad, self.ext, self.acc);
        let mut ds = self.b.ds;
        report.bad_records = bad;
        report.over_limit = self.over;
        report.extended_records = ext;
        report.account_records = acc;
        ds.has_extended = ext > 0;
        ds.has_account = acc > 0;
        if ds.plays.is_empty() {
            return Err(LoadError::NoHistory(Box::new(report)));
        }

        // Where both histories exist, the extended one wins for the period it covers.
        if ds.has_extended && ds.has_account {
            let (mut lo, mut hi) = (i64::MAX, i64::MIN);
            for p in ds.plays.iter().filter(|p| p.has(flag::EXTENDED)) {
                lo = lo.min(p.ts);
                hi = hi.max(p.ts);
            }
            let before = ds.plays.len();
            ds.plays.retain(|p| p.has(flag::EXTENDED) || p.ts < lo - 60 || p.ts > hi + 60);
            report.account_overlap_dropped = (before - ds.plays.len()) as u32;
        }

        // By everything the comparison below looks at, so that equal records are neighbours.
        ds.plays.sort_by_key(|p| (p.ts, p.item, p.ms, p.kind as u8, p.flags));
        let before = ds.plays.len();
        ds.plays.dedup_by(|a, b| a.ts == b.ts && a.item == b.item && a.ms == b.ms && a.kind == b.kind && a.flags == b.flags);
        report.duplicates_removed = (before - ds.plays.len()) as u32;

        // Two exports opened together can both hold the same playlist, as it was
        // on two different days. The export where it changed last keeps it (the
        // one with more tracks, between equals), and the other's is left out.
        // Playlists of one export are never merged: two can share a name.
        let mut newest: std::collections::BTreeMap<(&str, u32), (&str, usize)> = Default::default();
        for p in &ds.playlists {
            let e = newest.entry((&p.name, p.source)).or_default();
            *e = (*e).max((&p.last_modified, p.tracks.len()));
        }
        let mut keeper: std::collections::HashMap<String, (u32, (&str, usize))> = Default::default();
        for ((name, source), state) in &newest {
            // In the order of the sources: between equals the first one stays.
            if keeper.get(*name).is_none_or(|(_, best)| state > best) {
                keeper.insert(name.to_string(), (*source, *state));
            }
        }
        let keeper: std::collections::HashMap<String, u32> = keeper.into_iter().map(|(name, (source, _))| (name, source)).collect();
        let before = ds.playlists.len();
        ds.playlists.retain(|p| keeper.get(&p.name).is_none_or(|source| *source == p.source));
        report.playlists_merged = (before - ds.playlists.len()) as u32;

        report.zero_ms = ds.plays.iter().filter(|p| p.ms == 0).count() as u32;
        report.no_content = ds.plays.iter().filter(|p| p.kind == Kind::Unknown).count() as u32;
        ds.playlists.sort_by_key(|p| p.name.to_lowercase());
        ds.report = report;
        Ok(ds)
    }
}

fn load_from(source: Source<'_>, limits: &Limits, on_progress: &mut dyn FnMut(Progress)) -> Result<Dataset, LoadError> {
    let mut taker = Taker::default();
    let mut report = crate::model::LoadReport::default();
    let mut on_entry = |e: archive::Entry<'_>| taker.take(e);
    let mut progress = |done: u64, total: u64, file: &str| on_progress(Progress { done, total, file: file.to_string() });
    match source {
        Source::Path(path) => archive::read_source(path, limits, &mut report, &mut on_entry, &mut progress),
        Source::Bytes(bytes) => archive::read_source_bytes(bytes, limits, &mut report, &mut on_entry, &mut progress),
    }
    .map_err(LoadError::Archive)?;
    taker.finish(report)
}

/// An export loaded piece by piece, as a browser hands it over: zips, and the
/// files of the folders zips unpack to. All of it becomes one dataset, so the
/// account data and the extended history, which Spotify sends apart, can be
/// opened together. The same checks, limits and merging as a single zip,
/// since everything goes through `archive`'s intake and the same parser.
///
/// List every separate file first, by path and size. Then add each zip, and
/// the contents of the files `list` answered `true` for, and only those: the
/// others are named in the report and their contents never come here.
pub struct Files {
    set: archive::FileSet,
    taker: Taker,
    report: crate::model::LoadReport,
}

impl Default for Files {
    fn default() -> Self {
        Files::with_limits(Limits::default())
    }
}

impl Files {
    pub fn with_limits(limits: Limits) -> Self {
        Files { set: archive::FileSet::new(limits), taker: Taker::default(), report: Default::default() }
    }

    /// Announces a file. `true` means its contents are wanted.
    pub fn list(&mut self, path: &str, size: u64) -> Result<bool, LoadError> {
        self.set.list(path, size, &mut self.report).map_err(LoadError::Archive)
    }

    /// The contents of a file `list` answered `true` for.
    pub fn add(&mut self, path: &str, bytes: Vec<u8>) -> Result<(), LoadError> {
        let taker = &mut self.taker;
        self.set.add(path, bytes, &mut self.report, &mut |e| taker.take(e)).map_err(LoadError::Archive)
    }

    /// A whole zip, read as part of this export.
    pub fn add_zip(&mut self, bytes: &[u8]) -> Result<(), LoadError> {
        let taker = &mut self.taker;
        self.set.add_zip(bytes, &mut self.report, &mut |e| taker.take(e)).map_err(LoadError::Archive)
    }

    pub fn finish(mut self) -> Result<Dataset, LoadError> {
        self.set.finish(&mut self.report);
        self.taker.finish(self.report)
    }
}

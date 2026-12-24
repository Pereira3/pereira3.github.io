//! Safe reading of an export: from a zip, from an already-unpacked folder on
//! disk, or from zips and files handed over one by one (what was picked in the
//! browser: Spotify sends the account data and the extended history apart, and
//! they can be opened together).
//!
//! Nothing is ever written to disk or executed. Entries are picked by file
//! name, read into memory under hard limits, and handed to the parser. Entries
//! the app has no use for are never decompressed, and their contents are never
//! asked for.

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Seek};
use std::path::{Component, Path, PathBuf};

use crate::model::{FileReport, FileStatus, LoadReport};

#[derive(Clone, Copy, Debug)]
pub struct Limits {
    pub max_archive_bytes: u64,
    pub max_entries: usize,
    pub max_entry_bytes: u64,
    pub max_total_bytes: u64,
    pub max_ratio: u64,
    pub max_folder_depth: usize,
}

impl Default for Limits {
    fn default() -> Self {
        Limits {
            max_archive_bytes: 2 << 30,
            max_entries: 5_000,
            max_entry_bytes: 64 << 20,
            max_total_bytes: 4 << 30,
            max_ratio: 200,
            max_folder_depth: 4,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Role {
    ExtendedAudio,
    ExtendedVideo,
    AccountHistory,
    Playlist,
    Library,
    /// `Marquee.json`: the artists Spotify sorts the listener into segments for.
    Segments,
    Ignored,
}

impl Role {
    pub fn label(self) -> &'static str {
        match self {
            Role::ExtendedAudio => "extended streaming history",
            Role::ExtendedVideo => "extended streaming history (video)",
            Role::AccountHistory => "account streaming history",
            Role::Playlist => "playlists",
            Role::Library => "library",
            Role::Segments => "listener segments",
            Role::Ignored => "not used by this app",
        }
    }
    /// The label of a file longer than what the app keeps of it.
    fn cut_label(self) -> &'static str {
        match self {
            Role::Playlist => "playlists, read in part: there are more than the app keeps",
            Role::Library => "library, read in part: there is more than the app keeps",
            Role::Segments => "listener segments, read in part: there are more than the app keeps",
            other => other.label(),
        }
    }
}

/// Decides what a file is from its name alone.
pub fn role_of(path: &str) -> Role {
    let base = path.rsplit(['/', '\\']).next().unwrap_or(path).to_ascii_lowercase();
    if !base.ends_with(".json") || base.starts_with("._") {
        return Role::Ignored;
    }
    if base.starts_with("streaming_history_video") || base.starts_with("endvideo") {
        Role::ExtendedVideo
    } else if base.starts_with("streaming_history_audio") || base.starts_with("endsong") {
        Role::ExtendedAudio
    } else if base.starts_with("streaminghistory") {
        Role::AccountHistory
    } else if base.starts_with("playlist") {
        Role::Playlist
    } else if base == "yourlibrary.json" {
        Role::Library
    } else if base == "marquee.json" {
        Role::Segments
    } else {
        Role::Ignored
    }
}

#[derive(Debug)]
pub enum ArchiveError {
    Io(std::io::Error),
    NotAZip(String),
    TooLarge(String),
    TooManyEntries(usize),
    /// Contents arrived for a file that was not listed first, or that the
    /// listing left out. The caller is at fault, not the export.
    NotAsked,
}

impl std::fmt::Display for ArchiveError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ArchiveError::Io(e) => write!(f, "could not read the file: {e}"),
            ArchiveError::NotAZip(e) => write!(f, "this is not a readable zip file ({e})"),
            ArchiveError::TooLarge(e) => write!(f, "too large: {e}"),
            ArchiveError::TooManyEntries(n) => write!(f, "too many files inside ({n})"),
            ArchiveError::NotAsked => write!(f, "contents were given for a file that was not asked for"),
        }
    }
}

impl From<std::io::Error> for ArchiveError {
    fn from(e: std::io::Error) -> Self {
        ArchiveError::Io(e)
    }
}

/// True when a name from a zip stays inside the folder: relative, no `..`,
/// no drive letter, no root, no NUL.
pub fn path_is_safe(name: &str) -> bool {
    if name.is_empty() || name.contains('\0') || name.starts_with(['/', '\\']) {
        return false;
    }
    let b = name.as_bytes();
    if b.len() >= 2 && b[1] == b':' {
        return false;
    }
    let unified = name.replace('\\', "/");
    if unified.split('/').any(|p| p == "..") {
        return false;
    }
    Path::new(&unified).components().all(|c| matches!(c, Component::Normal(_) | Component::CurDir))
}

pub struct Entry<'a> {
    pub name: &'a str,
    pub role: Role,
    pub bytes: Vec<u8>,
    /// A number for where the file sits: the folder it is in, inside the zip
    /// it came in. The files of one export share it, so two exports opened
    /// together can be told apart.
    pub source: u32,
}

/// Reads every useful file under the limits and calls `on_entry`, which
/// returns the number of records it took from the file (`Err` to reject it).
/// `on_progress` receives (bytes done, bytes expected, file name).
pub fn read_source(
    path: &Path,
    limits: &Limits,
    report: &mut LoadReport,
    on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>,
    on_progress: &mut dyn FnMut(u64, u64, &str),
) -> Result<(), ArchiveError> {
    let meta = fs::metadata(path)?;
    if meta.is_dir() {
        read_folder(path, limits, report, on_entry, on_progress)
    } else {
        if meta.len() > limits.max_archive_bytes {
            return Err(ArchiveError::TooLarge(format!("the zip is {} MB", meta.len() >> 20)));
        }
        let file = File::open(path)?;
        read_zip(std::io::BufReader::new(file), limits, report, on_entry, on_progress, &mut Intake::default(), 0)
    }
}

/// The same as [`read_source`] for a zip that is already in memory (the
/// browser hands over bytes, not a path). Same limits, same path checks;
/// folders do not exist here.
pub fn read_source_bytes(
    bytes: &[u8],
    limits: &Limits,
    report: &mut LoadReport,
    on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>,
    on_progress: &mut dyn FnMut(u64, u64, &str),
) -> Result<(), ArchiveError> {
    let len = bytes.len() as u64;
    if len > limits.max_archive_bytes {
        return Err(ArchiveError::TooLarge(format!("the zip is {} MB", len >> 20)));
    }
    read_zip(std::io::Cursor::new(bytes), limits, report, on_entry, on_progress, &mut Intake::default(), 0)
}

fn short_name(name: &str) -> String {
    let n = name.replace('\\', "/");
    let parts: Vec<&str> = n.split('/').filter(|p| !p.is_empty()).collect();
    let tail = if parts.len() > 2 { parts[parts.len() - 2..].join("/") } else { parts.join("/") };
    crate::model::clean(&tail)
}

fn check_count(n: usize, limits: &Limits) -> Result<(), ArchiveError> {
    if n > limits.max_entries {
        return Err(ArchiveError::TooManyEntries(n));
    }
    Ok(())
}

/// What is known about a file before its contents are looked at.
struct Listed<'a> {
    name: &'a str,
    size: u64,
    // Only a zip can say these three. A file handed over on its own is never
    // a link or encrypted, and has no packed size.
    is_link: bool,
    encrypted: bool,
    packed: Option<u64>,
}

/// The checks every file passes before its contents are read, whichever way
/// the export arrives: one place, so a zip and a folder are held to the same
/// rules.
#[derive(Default)]
struct Intake {
    /// The sizes of the files accepted so far, added up.
    total: u64,
    /// How many files were looked at so far, accepted or not.
    seen: usize,
    /// The folders files were accepted from, each with the zip it was in.
    sources: Vec<String>,
}

impl Intake {
    /// See [`Entry::source`]. `zip` is 0 for a file that came on its own.
    fn source(&mut self, zip: u32, name: &str) -> u32 {
        let unified = name.replace('\\', "/");
        let key = format!("{zip}/{}", unified.rsplit_once('/').map_or("", |(dir, _)| dir));
        let at = self.sources.iter().position(|s| *s == key).unwrap_or_else(|| {
            self.sources.push(key);
            self.sources.len() - 1
        });
        at as u32
    }

    /// `Some(role)` when the file's contents are wanted. `None` when it is
    /// left out: it is then listed in the report with the reason, by name only.
    fn screen(&mut self, f: &Listed<'_>, limits: &Limits, report: &mut LoadReport) -> Result<Option<Role>, ArchiveError> {
        let role = role_of(f.name);
        let problem = if !path_is_safe(f.name) {
            Some(FileStatus::Rejected("path escapes the folder".into()))
        } else if f.is_link {
            Some(FileStatus::Rejected("symbolic link".into()))
        } else if role == Role::Ignored {
            Some(FileStatus::Ignored(role.label()))
        } else if f.encrypted {
            Some(FileStatus::Rejected("encrypted entry".into()))
        } else if f.size > limits.max_entry_bytes {
            Some(FileStatus::Rejected("larger than the per-file limit".into()))
        } else if f.packed.is_some_and(|packed| f.size > 4096 && f.size / packed.max(1) > limits.max_ratio) {
            Some(FileStatus::Rejected("suspicious compression ratio".into()))
        } else {
            None
        };
        if let Some(status) = problem {
            report.files.push(FileReport { name: short_name(f.name), bytes: f.size, records: 0, status });
            return Ok(None);
        }
        self.total = self.total.saturating_add(f.size);
        if self.total > limits.max_total_bytes {
            return Err(ArchiveError::TooLarge("the files inside add up to more than the limit".into()));
        }
        Ok(Some(role))
    }
}

/// What a file's contents are taken as once they are in memory. The size that
/// was announced is not trusted: what arrived is measured again.
/// `listed` is the size the file was announced with, which the total and the
/// ratio limits were worked out from: contents that turn out larger are refused,
/// so a listing that understates its sizes cannot get past those limits.
fn status_of_read(len: usize, listed: u64, role: Role, limits: &Limits) -> FileStatus {
    if len as u64 > limits.max_entry_bytes {
        FileStatus::Rejected("larger than the per-file limit".into())
    } else if len as u64 > listed {
        FileStatus::Rejected("larger than its listing says".into())
    } else {
        FileStatus::Read(role.label())
    }
}

/// An export given piece by piece, by a caller that cannot hand over a path:
/// the browser, for the zips and folders the visitor picked. Everything given
/// to one set is read as one export, under one set of limits: the files are
/// counted and their sizes added up across all of it.
///
/// A zip is read whole by [`FileSet::add_zip`]. Separate files go through the
/// two passes `read_zip` makes, under the same checks:
/// 1. [`FileSet::list`] every file, by path and size only. The answer says
///    whether the contents are wanted. Files the app has no use for, unsafe
///    paths and oversized files get `false`, so the caller never reads them.
/// 2. [`FileSet::add`] the contents of each wanted file, one at a time, so only
///    one file is in memory at once.
pub struct FileSet {
    limits: Limits,
    intake: Intake,
    /// How many zips were read.
    zips: u32,
    /// Files listed as wanted whose contents have not arrived yet: what each
    /// is, its size and its source.
    waiting: BTreeMap<String, (Role, u64, u32)>,
}

impl FileSet {
    pub fn new(limits: Limits) -> Self {
        FileSet { limits, intake: Intake::default(), zips: 0, waiting: BTreeMap::new() }
    }

    /// Announces a file. `true` means its contents are wanted.
    pub fn list(&mut self, path: &str, size: u64, report: &mut LoadReport) -> Result<bool, ArchiveError> {
        self.intake.seen += 1;
        check_count(self.intake.seen, &self.limits)?;
        report.entries_total = self.intake.seen as u32;
        if self.waiting.contains_key(path) {
            // A folder cannot hold the same path twice. Reading it twice would count its streams twice.
            report.files.push(FileReport { name: short_name(path), bytes: size, records: 0, status: FileStatus::Rejected("listed twice".into()) });
            return Ok(false);
        }
        let listed = Listed { name: path, size, is_link: false, encrypted: false, packed: None };
        match self.intake.screen(&listed, &self.limits, report)? {
            Some(role) => {
                let source = self.intake.source(0, path);
                self.waiting.insert(path.to_string(), (role, size, source));
                Ok(true)
            }
            None => Ok(false),
        }
    }

    /// Takes the contents of a file that [`FileSet::list`] answered `true` for.
    /// Anything else is refused, so contents nobody asked for are never parsed.
    pub fn add(&mut self, path: &str, bytes: Vec<u8>, report: &mut LoadReport, on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>) -> Result<(), ArchiveError> {
        let Some((role, listed, source)) = self.waiting.remove(path) else { return Err(ArchiveError::NotAsked) };
        let status = status_of_read(bytes.len(), listed, role, &self.limits);
        finish(report, on_entry, short_name(path), role, bytes, status, source);
        Ok(())
    }

    /// Reads a whole zip into the set, as [`read_source_bytes`] would on its
    /// own, with its files counted and measured together with the rest.
    pub fn add_zip(&mut self, bytes: &[u8], report: &mut LoadReport, on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>) -> Result<(), ArchiveError> {
        let len = bytes.len() as u64;
        if len > self.limits.max_archive_bytes {
            return Err(ArchiveError::TooLarge(format!("the zip is {} MB", len >> 20)));
        }
        self.zips += 1;
        read_zip(std::io::Cursor::new(bytes), &self.limits, report, on_entry, &mut |_, _, _| {}, &mut self.intake, self.zips)
    }

    /// Ends the set: wanted files whose contents never came are listed as such.
    pub fn finish(self, report: &mut LoadReport) {
        for path in self.waiting.keys() {
            report.files.push(FileReport { name: short_name(path), bytes: 0, records: 0, status: FileStatus::Rejected("could not be read".into()) });
        }
    }
}

/// The most entries a zip says it has, from the records at its end: every
/// plausible end record in its last bytes, and the zip64 ones for counts that
/// don't fit there. A made-up zip can hold several, and which one the zip
/// reader goes by is its own business, so the largest count is the one
/// checked. This is a first look, to refuse a huge directory before it is
/// read; the count is checked again once the zip is open. `None` when no
/// record is found: the zip reader then decides what the file is. The reader
/// is left at the start.
fn announced_entries<R: Read + Seek>(reader: &mut R) -> Option<u64> {
    use std::io::SeekFrom;
    // An end record is 22 bytes and may be followed by a comment of up to
    // 65,535; the zip64 record and its locator (76 bytes) sit just before it.
    const TAIL: u64 = 22 + 65_535 + 76;
    let len = reader.seek(SeekFrom::End(0)).ok()?;
    let from = len.saturating_sub(TAIL);
    let mut tail = vec![0u8; (len - from) as usize];
    reader.seek(SeekFrom::Start(from)).ok()?;
    reader.read_exact(&mut tail).ok()?;
    let u64_at = |bytes: &[u8], at: usize| bytes.get(at..at + 8).and_then(|b| b.try_into().ok()).map(u64::from_le_bytes);
    let mut most: Option<u64> = None;
    let mut seen = |n: u64| most = Some(most.map_or(n, |m: u64| m.max(n)));
    let mut elsewhere = Vec::new();
    for at in 0..tail.len().saturating_sub(3) {
        match &tail[at..at + 4] {
            // An end record: on one disk, and with a comment that fits in the file.
            b"PK\x05\x06" if at + 22 <= tail.len() => {
                let comment = u16::from_le_bytes([tail[at + 20], tail[at + 21]]) as usize;
                if tail[at + 4..at + 8] == [0; 4] && at + 22 + comment <= tail.len() {
                    seen(u16::from_le_bytes([tail[at + 10], tail[at + 11]]) as u64);
                }
            }
            // A zip64 record, with the count itself.
            b"PK\x06\x06" => {
                if let Some(n) = u64_at(&tail, at + 32) {
                    seen(n);
                }
            }
            // A zip64 locator, saying where such a record is.
            b"PK\x06\x07" => elsewhere.extend(u64_at(&tail, at + 8).filter(|o| *o < from)),
            _ => {}
        }
    }
    // Records the locators point to, outside the bytes already read. A few at
    // most: a real zip has one.
    for offset in elsewhere.into_iter().take(8) {
        let mut record = [0u8; 40];
        if reader.seek(SeekFrom::Start(offset)).is_ok() && reader.read_exact(&mut record).is_ok() && record[..4] == *b"PK\x06\x06" {
            if let Some(n) = u64_at(&record, 32) {
                seen(n);
            }
        }
    }
    reader.seek(SeekFrom::Start(0)).ok()?;
    most
}

fn read_zip<R: Read + Seek>(
    reader: R,
    limits: &Limits,
    report: &mut LoadReport,
    on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>,
    on_progress: &mut dyn FnMut(u64, u64, &str),
    // What was accepted and counted before this zip, when it is one of several
    // things read as one export, and this zip's number among them (from 1).
    intake: &mut Intake,
    number: u32,
) -> Result<(), ArchiveError> {
    // The count the zip announces is checked before its directory is read:
    // reading a directory of millions of entries is what would take the memory.
    let mut reader = reader;
    if let Some(n) = announced_entries(&mut reader) {
        check_count(usize::try_from(n).unwrap_or(usize::MAX).saturating_add(intake.seen), limits)?;
    }
    let mut zip = zip::ZipArchive::new(reader).map_err(|e| ArchiveError::NotAZip(e.to_string()))?;
    let n = zip.len();
    intake.seen = intake.seen.saturating_add(n);
    check_count(intake.seen, limits)?;
    report.entries_total = intake.seen as u32;

    // First pass: metadata only. Decide what will be read and check totals.
    struct Plan {
        index: usize,
        name: String,
        role: Role,
        size: u64,
        source: u32,
    }
    let mut plan = Vec::new();
    for i in 0..n {
        let meta = zip.by_index_raw(i).map_err(|e| e.to_string()).and_then(|f| {
            let name = f.name().map(|n| n.into_owned()).map_err(|e| e.to_string())?;
            Ok((name, f.size(), f.compressed_size(), f.is_dir(), f.is_symlink(), f.encrypted()))
        });
        let (name, size, csize, is_dir, is_link, encrypted) = match meta {
            Ok(m) => m,
            Err(e) => {
                report.files.push(FileReport { name: format!("entry {i}"), bytes: 0, records: 0, status: FileStatus::Rejected(e) });
                continue;
            }
        };
        if is_dir {
            continue;
        }
        let listed = Listed { name: &name, size, is_link, encrypted, packed: Some(csize) };
        let Some(role) = intake.screen(&listed, limits, report)? else { continue };
        let source = intake.source(number, &name);
        plan.push(Plan { index: i, name, role, size, source });
    }
    let total: u64 = plan.iter().map(|p| p.size).sum();

    // Second pass: read. The declared size is not trusted: reads are capped, at the
    // per-file limit and at one byte past the declared size, which shows an entry
    // that holds more than it declared.
    let mut done: u64 = 0;
    for p in plan {
        let shown = short_name(&p.name);
        on_progress(done, total, &shown);
        let mut bytes = Vec::with_capacity(p.size.min(limits.max_entry_bytes) as usize);
        let read = match zip.by_index(p.index) {
            Ok(f) => f.take(p.size.min(limits.max_entry_bytes) + 1).read_to_end(&mut bytes).map_err(|e| e.to_string()),
            Err(e) => Err(e.to_string()),
        };
        let status = match read {
            Err(e) => FileStatus::Rejected(e),
            Ok(_) => status_of_read(bytes.len(), p.size, p.role, limits),
        };
        done += p.size;
        finish(report, on_entry, shown, p.role, bytes, status, p.source);
    }
    on_progress(total, total, "");
    Ok(())
}

fn finish(
    report: &mut LoadReport,
    on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>,
    shown: String,
    role: Role,
    bytes: Vec<u8>,
    status: FileStatus,
    source: u32,
) {
    let len = bytes.len() as u64;
    let (records, status) = match status {
        FileStatus::Read(l) => {
            let taken = on_entry(Entry { name: &shown, role, bytes, source });
            // Asked whatever the outcome, so that one file's answer is never the next one's.
            let cut = crate::parse::take_cut();
            match taken {
                // A playlist or library file too long to keep whole says so.
                Ok(n) => (n, FileStatus::Read(if cut { role.cut_label() } else { l })),
                Err(e) => (0, FileStatus::Rejected(e)),
            }
        }
        s => (0, s),
    };
    report.files.push(FileReport { name: shown, bytes: len, records, status });
}

fn read_folder(
    root: &Path,
    limits: &Limits,
    report: &mut LoadReport,
    on_entry: &mut dyn FnMut(Entry<'_>) -> Result<u32, String>,
    on_progress: &mut dyn FnMut(u64, u64, &str),
) -> Result<(), ArchiveError> {
    // Walk without following links.
    let mut stack: Vec<(PathBuf, usize)> = vec![(root.to_path_buf(), 0)];
    let mut files: Vec<(PathBuf, u64, Role)> = Vec::new();
    let mut intake = Intake::default();
    let mut seen = 0usize;
    let mut total = 0u64;
    while let Some((dir, depth)) = stack.pop() {
        let rd = match fs::read_dir(&dir) {
            Ok(rd) => rd,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            seen += 1;
            if seen > limits.max_entries {
                return Err(ArchiveError::TooManyEntries(seen));
            }
            let p = e.path();
            let Ok(meta) = fs::symlink_metadata(&p) else { continue };
            let shown = short_name(&p.to_string_lossy());
            if meta.file_type().is_symlink() {
                report.files.push(FileReport { name: shown, bytes: 0, records: 0, status: FileStatus::Rejected("symbolic link".into()) });
            } else if meta.is_dir() {
                if depth < limits.max_folder_depth {
                    stack.push((p, depth + 1));
                }
            } else if meta.is_file() {
                let role = role_of(&p.to_string_lossy());
                if role == Role::Ignored {
                    report.files.push(FileReport { name: shown, bytes: meta.len(), records: 0, status: FileStatus::Ignored(role.label()) });
                } else if meta.len() > limits.max_entry_bytes {
                    report.files.push(FileReport { name: shown, bytes: meta.len(), records: 0, status: FileStatus::Rejected("larger than the per-file limit".into()) });
                } else {
                    total = total.saturating_add(meta.len());
                    if total > limits.max_total_bytes {
                        return Err(ArchiveError::TooLarge("the files add up to more than the limit".into()));
                    }
                    files.push((p, meta.len(), role));
                }
            }
        }
    }
    report.entries_total = seen as u32;
    files.sort_by(|a, b| a.0.cmp(&b.0));
    let mut done = 0u64;
    for (p, size, role) in files {
        let shown = short_name(&p.to_string_lossy());
        on_progress(done, total, &shown);
        let mut bytes = Vec::with_capacity(size as usize);
        let read = File::open(&p).and_then(|f| f.take(limits.max_entry_bytes + 1).read_to_end(&mut bytes));
        let status = match read {
            Err(e) => FileStatus::Rejected(e.to_string()),
            Ok(_) => status_of_read(bytes.len(), size, role, limits),
        };
        done += size;
        let source = intake.source(0, &p.to_string_lossy());
        finish(report, on_entry, shown, role, bytes, status, source);
    }
    on_progress(total, total, "");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unsafe_paths_are_rejected() {
        for bad in ["../x.json", "a/../../x.json", "/etc/x.json", "\\x.json", "C:\\x.json", "c:/x.json", "a\\..\\x.json", "", "a\0b"] {
            assert!(!path_is_safe(bad), "{bad:?}");
        }
        for ok in ["x.json", "Spotify Extended Streaming History/Streaming_History_Audio_2020.json", "./a/b.json"] {
            assert!(path_is_safe(ok), "{ok:?}");
        }
    }

    #[test]
    fn roles() {
        assert_eq!(role_of("a/Streaming_History_Audio_2020_1.json"), Role::ExtendedAudio);
        assert_eq!(role_of("a/Streaming_History_Video_2020.json"), Role::ExtendedVideo);
        assert_eq!(role_of("MyData/endsong_3.json"), Role::ExtendedAudio);
        assert_eq!(role_of("MyData/StreamingHistory_music_0.json"), Role::AccountHistory);
        assert_eq!(role_of("MyData/Playlist1.json"), Role::Playlist);
        assert_eq!(role_of("MyData/YourLibrary.json"), Role::Library);
        assert_eq!(role_of("MyData/Marquee.json"), Role::Segments);
        assert_eq!(role_of("MyData/SearchQueries.json"), Role::Ignored);
        assert_eq!(role_of("MyData/Userdata.json"), Role::Ignored);
        assert_eq!(role_of("x/ReadMeFirst.pdf"), Role::Ignored);
    }
}

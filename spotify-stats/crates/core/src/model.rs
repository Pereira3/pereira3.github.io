//! Compact in-memory model of an export.

use std::collections::HashMap;

pub const NONE: u32 = u32::MAX;
pub const NONE16: u16 = u16::MAX;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Kind {
    Track,
    Episode,
    Audiobook,
    Unknown,
}

pub mod flag {
    pub const SHUFFLE: u8 = 1;
    pub const SKIPPED: u8 = 1 << 1;
    pub const OFFLINE: u8 = 1 << 2;
    pub const INCOGNITO: u8 = 1 << 3;
    pub const VIDEO: u8 = 1 << 4;
    /// Record came from the extended history, so device, country, skip,
    /// shuffle and reason fields are meaningful.
    pub const EXTENDED: u8 = 1 << 5;
}

/// One stream. `ts` is when it ended (Unix seconds, UTC).
#[derive(Clone, Copy, Debug)]
pub struct Play {
    pub ts: i64,
    pub ms: u32,
    /// Index into [`Dataset::items`], or [`NONE`].
    pub item: u32,
    /// Index into [`Dataset::albums`], or [`NONE`].
    pub album: u32,
    pub platform: u16,
    pub country: u16,
    pub reason_start: u8,
    pub reason_end: u8,
    pub kind: Kind,
    pub flags: u8,
}

impl Play {
    #[inline]
    pub fn has(&self, f: u8) -> bool {
        self.flags & f != 0
    }
    /// Approximate start (end minus time played; pauses are not recorded).
    #[inline]
    pub fn start(&self) -> i64 {
        self.ts - (self.ms / 1000) as i64
    }
}

/// A track, episode or audiobook chapter. Tracks are identified by artist and
/// name, so the same song on a single and on an album counts once.
#[derive(Clone, Debug)]
pub struct Item {
    pub kind: Kind,
    pub name: String,
    /// Index into [`Dataset::groups`]: the artist, show or audiobook.
    pub group: u32,
    /// A track's Spotify id (the 22 characters after `spotify:track:`), as
    /// the extended history gives it; zeros when it doesn't.
    pub track_id: [u8; 22],
}

impl Item {
    /// The track's Spotify id: 22 letters and digits, checked when it was read.
    pub fn track_id(&self) -> Option<&str> {
        if self.track_id[0] == 0 {
            return None;
        }
        std::str::from_utf8(&self.track_id).ok()
    }
}

/// An artist, podcast show or audiobook title.
#[derive(Clone, Debug)]
pub struct Group {
    pub kind: Kind,
    pub name: String,
}

#[derive(Clone, Debug)]
pub struct Album {
    pub name: String,
    pub group: u32,
}

#[derive(Clone, Debug)]
pub struct Platform {
    pub family: crate::platform::Family,
    pub label: String,
}

#[derive(Clone, Debug, Default)]
pub struct Playlist {
    pub name: String,
    pub last_modified: String,
    pub tracks: Vec<LibTrack>,
    pub description: String,
    pub followers: u32,
    /// From the playlist's change history: tracks added and removed, per month
    /// (year * 12 + month0), oldest first. Empty when the export has none.
    pub changes: Vec<MonthChanges>,
    /// Where its file was: see `archive::Entry::source`.
    pub source: u32,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct MonthChanges {
    pub month: i32,
    pub added: u32,
    pub removed: u32,
}

#[derive(Clone, Debug, Default)]
pub struct LibTrack {
    pub artist: String,
    pub name: String,
    pub album: String,
    pub added: String,
}

#[derive(Clone, Debug, Default)]
pub struct Library {
    pub present: bool,
    pub tracks: Vec<LibTrack>,
    /// (artist, album)
    pub albums: Vec<(String, String)>,
    pub artists: Vec<String>,
    pub shows: Vec<String>,
    pub banned_tracks: u32,
    pub banned_artists: u32,
}

#[derive(Clone, Debug)]
pub struct FileReport {
    pub name: String,
    pub bytes: u64,
    pub records: u32,
    pub status: FileStatus,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FileStatus {
    Read(&'static str),
    Ignored(&'static str),
    Rejected(String),
}

#[derive(Clone, Debug, Default)]
pub struct LoadReport {
    pub files: Vec<FileReport>,
    pub extended_records: u32,
    pub account_records: u32,
    pub duplicates_removed: u32,
    pub account_overlap_dropped: u32,
    pub bad_records: u32,
    /// Stream records left out because the cap on stored plays was reached.
    pub over_limit: u32,
    /// Playlists left out because another export opened with this one has the
    /// same playlist, changed more recently.
    pub playlists_merged: u32,
    pub zero_ms: u32,
    pub no_content: u32,
    pub entries_total: u32,
}

#[derive(Default)]
pub struct Dataset {
    /// Sorted by `ts`.
    pub plays: Vec<Play>,
    pub items: Vec<Item>,
    pub groups: Vec<Group>,
    pub albums: Vec<Album>,
    pub platforms: Vec<Platform>,
    pub countries: Vec<String>,
    pub reasons: Vec<String>,
    pub playlists: Vec<Playlist>,
    pub library: Library,
    /// The artists Spotify sorts the listener into a segment for, each with
    /// its segment's index in `segment_names`.
    pub segments: Vec<(String, u8)>,
    pub segment_names: Vec<String>,
    pub report: LoadReport,
    pub has_extended: bool,
    pub has_account: bool,
}

impl Dataset {
    pub fn group_name(&self, g: u32) -> &str {
        self.groups.get(g as usize).map(|g| g.name.as_str()).unwrap_or("")
    }
    pub fn item_name(&self, i: u32) -> &str {
        self.items.get(i as usize).map(|i| i.name.as_str()).unwrap_or("")
    }
    pub fn item_group(&self, i: u32) -> u32 {
        self.items.get(i as usize).map(|i| i.group).unwrap_or(NONE)
    }
    pub fn reason(&self, r: u8) -> &str {
        self.reasons.get(r as usize).map(|s| s.as_str()).unwrap_or("")
    }
}

/// Text from an export is stored with control characters removed and a length
/// cap, so nothing odd reaches the screen or an exported report.
pub fn clean(s: &str) -> String {
    const MAX: usize = 300;
    let mut out = String::with_capacity(s.len().min(MAX));
    for c in s.chars() {
        if out.len() >= MAX {
            out.push('…');
            break;
        }
        if c.is_control() || matches!(c, '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{FEFF}') {
            continue;
        }
        out.push(c);
    }
    out
}

/// Builds the id tables while records are parsed.
#[derive(Default)]
pub struct Builder {
    pub ds: Dataset,
    groups: HashMap<(Kind, String), u32>,
    items: HashMap<(u32, String), u32>,
    albums: HashMap<(u32, String), u32>,
    platforms: HashMap<String, u16>,
    countries: HashMap<String, u16>,
    reasons: HashMap<String, u8>,
}

/// Caps on distinct names, so a hostile file cannot grow the tables forever.
/// The most artists, the most tracks and the most albums kept. A name is up
/// to about 300 bytes and is held twice while loading, so this is what bounds
/// the memory names can take; real exports have tens of thousands. Streams of
/// a name past the cap are kept without it.
const MAX_NAMES: usize = 500_000;

impl Builder {
    pub fn group(&mut self, kind: Kind, name: &str) -> u32 {
        let name = clean(name);
        if let Some(&id) = self.groups.get(&(kind, name.clone())) {
            return id;
        }
        if self.ds.groups.len() >= MAX_NAMES {
            return NONE;
        }
        let id = self.ds.groups.len() as u32;
        self.ds.groups.push(Group { kind, name: name.clone() });
        self.groups.insert((kind, name), id);
        id
    }

    pub fn item(&mut self, kind: Kind, group: u32, name: &str) -> u32 {
        let name = clean(name);
        if let Some(&id) = self.items.get(&(group, name.clone())) {
            return id;
        }
        if self.ds.items.len() >= MAX_NAMES {
            return NONE;
        }
        let id = self.ds.items.len() as u32;
        self.ds.items.push(Item { kind, name: name.clone(), group, track_id: [0; 22] });
        self.items.insert((group, name), id);
        id
    }

    /// Remembers a track's Spotify id from its URI, the first one met. Anything
    /// but `spotify:track:` and 22 letters and digits is left out.
    pub fn track_uri(&mut self, item: u32, uri: &str) {
        let (Some(it), Some(id)) = (self.ds.items.get_mut(item as usize), uri.strip_prefix("spotify:track:")) else { return };
        let id = id.as_bytes();
        if it.track_id[0] == 0 && id.len() == 22 && id.iter().all(u8::is_ascii_alphanumeric) {
            it.track_id.copy_from_slice(id);
        }
    }

    pub fn album(&mut self, group: u32, name: &str) -> u32 {
        let name = clean(name);
        if let Some(&id) = self.albums.get(&(group, name.clone())) {
            return id;
        }
        if self.ds.albums.len() >= MAX_NAMES {
            return NONE;
        }
        let id = self.ds.albums.len() as u32;
        self.ds.albums.push(Album { name: name.clone(), group });
        self.albums.insert((group, name), id);
        id
    }

    pub fn platform(&mut self, raw: &str) -> u16 {
        let raw = clean(raw);
        if let Some(&id) = self.platforms.get(&raw) {
            return id;
        }
        if self.ds.platforms.len() >= 60_000 {
            return NONE16;
        }
        let id = self.ds.platforms.len() as u16;
        let (family, label) = crate::platform::classify(&raw);
        self.ds.platforms.push(Platform { family, label });
        self.platforms.insert(raw, id);
        id
    }

    pub fn country(&mut self, code: &str) -> u16 {
        let code = clean(code).to_uppercase();
        if code.is_empty() || code.len() > 3 {
            return NONE16;
        }
        if let Some(&id) = self.countries.get(&code) {
            return id;
        }
        if self.ds.countries.len() >= 1000 {
            return NONE16;
        }
        let id = self.ds.countries.len() as u16;
        self.ds.countries.push(code.clone());
        self.countries.insert(code, id);
        id
    }

    pub fn reason(&mut self, r: &str) -> u8 {
        let r = clean(r);
        let r = if r.is_empty() { "unknown".to_string() } else { r };
        if let Some(&id) = self.reasons.get(&r) {
            return id;
        }
        if self.ds.reasons.len() >= 250 {
            return self.reason("unknown");
        }
        let id = self.ds.reasons.len() as u8;
        self.ds.reasons.push(r.clone());
        self.reasons.insert(r, id);
        id
    }
}

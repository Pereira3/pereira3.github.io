//! Lenient JSON parsing of the files an export contains.
//!
//! Records are visited one at a time. A field with an unexpected type is
//! treated as missing, and a record that is not an object is counted as bad,
//! so one odd record never loses a whole file. Fields the app does not use
//! (IP address, user name, user agent) are skipped by the parser and never
//! stored.

use std::borrow::Cow;
use std::fmt;

use serde::de::{self, DeserializeSeed, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde::Deserialize;

use crate::model::{flag, Builder, Kind, LibTrack, MonthChanges, Play, Playlist, NONE, NONE16};

/// Any JSON scalar; containers are skipped.
#[derive(Debug, Default)]
pub enum Val<'a> {
    #[default]
    Missing,
    Str(Cow<'a, str>),
    Bool(bool),
    Num(f64),
}

impl<'a> Val<'a> {
    fn str(&self) -> Option<&str> {
        match self {
            Val::Str(s) if !s.is_empty() => Some(s),
            _ => None,
        }
    }
    fn bool(&self) -> Option<bool> {
        match self {
            Val::Bool(b) => Some(*b),
            Val::Num(n) => Some(*n != 0.0),
            Val::Str(s) => match s.as_ref() {
                "true" | "True" => Some(true),
                "false" | "False" => Some(false),
                _ => None,
            },
            Val::Missing => None,
        }
    }
    fn num(&self) -> Option<f64> {
        match self {
            Val::Num(n) => Some(*n),
            Val::Str(s) => s.trim().parse().ok(),
            _ => None,
        }
    }
}

impl<'de: 'a, 'a> Deserialize<'de> for Val<'a> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Val<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("any value")
            }
            fn visit_borrowed_str<E>(self, v: &'de str) -> Result<Val<'de>, E> {
                Ok(Val::Str(Cow::Borrowed(v)))
            }
            fn visit_str<E>(self, v: &str) -> Result<Val<'de>, E> {
                Ok(Val::Str(Cow::Owned(v.to_owned())))
            }
            fn visit_bool<E>(self, v: bool) -> Result<Val<'de>, E> {
                Ok(Val::Bool(v))
            }
            fn visit_i64<E>(self, v: i64) -> Result<Val<'de>, E> {
                Ok(Val::Num(v as f64))
            }
            fn visit_u64<E>(self, v: u64) -> Result<Val<'de>, E> {
                Ok(Val::Num(v as f64))
            }
            fn visit_f64<E>(self, v: f64) -> Result<Val<'de>, E> {
                Ok(Val::Num(v))
            }
            fn visit_unit<E>(self) -> Result<Val<'de>, E> {
                Ok(Val::Missing)
            }
            fn visit_none<E>(self) -> Result<Val<'de>, E> {
                Ok(Val::Missing)
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut a: A) -> Result<Val<'de>, A::Error> {
                while a.next_element::<IgnoredAny>()?.is_some() {}
                Ok(Val::Missing)
            }
            fn visit_map<A: MapAccess<'de>>(self, mut a: A) -> Result<Val<'de>, A::Error> {
                while a.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                Ok(Val::Missing)
            }
        }
        d.deserialize_any(V)
    }
}

/// One streaming record, in either the extended or the account format.
#[derive(Deserialize, Default)]
#[serde(default)]
struct Rec<'a> {
    // Extended history.
    #[serde(borrow)]
    ts: Val<'a>,
    #[serde(borrow)]
    platform: Val<'a>,
    #[serde(borrow)]
    ms_played: Val<'a>,
    #[serde(borrow)]
    conn_country: Val<'a>,
    #[serde(borrow)]
    master_metadata_track_name: Val<'a>,
    #[serde(borrow)]
    master_metadata_album_artist_name: Val<'a>,
    #[serde(borrow)]
    master_metadata_album_album_name: Val<'a>,
    #[serde(borrow)]
    spotify_track_uri: Val<'a>,
    #[serde(borrow)]
    episode_name: Val<'a>,
    #[serde(borrow)]
    episode_show_name: Val<'a>,
    #[serde(borrow)]
    spotify_episode_uri: Val<'a>,
    #[serde(borrow)]
    audiobook_title: Val<'a>,
    #[serde(borrow)]
    audiobook_chapter_title: Val<'a>,
    #[serde(borrow)]
    reason_start: Val<'a>,
    #[serde(borrow)]
    reason_end: Val<'a>,
    #[serde(borrow)]
    shuffle: Val<'a>,
    #[serde(borrow)]
    skipped: Val<'a>,
    #[serde(borrow)]
    offline: Val<'a>,
    #[serde(borrow)]
    incognito_mode: Val<'a>,
    // Account history.
    #[serde(borrow, rename = "endTime")]
    end_time: Val<'a>,
    #[serde(borrow, rename = "artistName")]
    artist_name: Val<'a>,
    #[serde(borrow, rename = "trackName")]
    track_name: Val<'a>,
    #[serde(borrow, rename = "podcastName")]
    podcast_name: Val<'a>,
    #[serde(borrow, rename = "episodeName")]
    episode_name_account: Val<'a>,
    #[serde(borrow, rename = "msPlayed")]
    ms_played_account: Val<'a>,
}

/// An array element: an object we understand, or anything else.
enum Elem<'a> {
    Rec(Box<Rec<'a>>),
    Bad,
}

impl<'de: 'a, 'a> Deserialize<'de> for Elem<'a> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Elem<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("a record")
            }
            fn visit_map<A: MapAccess<'de>>(self, a: A) -> Result<Elem<'de>, A::Error> {
                Rec::deserialize(de::value::MapAccessDeserializer::new(a)).map(|r| Elem::Rec(Box::new(r)))
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut a: A) -> Result<Elem<'de>, A::Error> {
                while a.next_element::<IgnoredAny>()?.is_some() {}
                Ok(Elem::Bad)
            }
            fn visit_str<E>(self, _: &str) -> Result<Elem<'de>, E> {
                Ok(Elem::Bad)
            }
            fn visit_bool<E>(self, _: bool) -> Result<Elem<'de>, E> {
                Ok(Elem::Bad)
            }
            fn visit_i64<E>(self, _: i64) -> Result<Elem<'de>, E> {
                Ok(Elem::Bad)
            }
            fn visit_u64<E>(self, _: u64) -> Result<Elem<'de>, E> {
                Ok(Elem::Bad)
            }
            fn visit_f64<E>(self, _: f64) -> Result<Elem<'de>, E> {
                Ok(Elem::Bad)
            }
            fn visit_unit<E>(self) -> Result<Elem<'de>, E> {
                Ok(Elem::Bad)
            }
        }
        d.deserialize_any(V)
    }
}

/// Parses `YYYY-MM-DD[T ]HH:MM[:SS]` (UTC) to Unix seconds.
pub fn parse_ts(s: &str) -> Option<i64> {
    let b = s.as_bytes();
    if b.len() < 16 || b[4] != b'-' || b[7] != b'-' || !(b[10] == b'T' || b[10] == b' ') || b[13] != b':' {
        return None;
    }
    let num = |a: usize, n: usize| -> Option<i64> {
        let mut v = 0i64;
        for &c in &b[a..a + n] {
            if !c.is_ascii_digit() {
                return None;
            }
            v = v * 10 + (c - b'0') as i64;
        }
        Some(v)
    };
    let (y, m, d, h, mi) = (num(0, 4)?, num(5, 2)?, num(8, 2)?, num(11, 2)?, num(14, 2)?);
    let sec = if b.len() >= 19 && b[16] == b':' { num(17, 2)? } else { 0 };
    // Spotify launched in 2008; anything outside a generous window is noise.
    if !(2006..=2100).contains(&y) || !(1..=12).contains(&m) || !(1..=31).contains(&d) || h > 23 || mi > 59 || sec > 60 {
        return None;
    }
    // Days from civil (Howard Hinnant's algorithm).
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    Some(days * 86_400 + h * 3600 + mi * 60 + sec)
}

#[derive(Default, Debug)]
pub struct ParseCounts {
    pub records: u32,
    pub bad: u32,
    /// Records left out because [`MAX_PLAYS`] were already kept.
    pub over: u32,
}

/// Hard cap on stored plays, which take about 30 bytes each. The statistics
/// keep tables that can grow with them (time per artist and year, per track
/// and year...), so this and the cap on names in `model.rs` are what bound
/// the engine's memory on an export made to be heavy. The heaviest real
/// histories are a few hundred thousand plays; what is past the cap is left
/// out and counted.
pub const MAX_PLAYS: usize = 5_000_000;

fn ms_of(v: &Val) -> u32 {
    v.num().filter(|n| n.is_finite() && *n > 0.0).map(|n| n.min(u32::MAX as f64) as u32).unwrap_or(0)
}

fn push_rec(b: &mut Builder, r: &Rec, video: bool, counts: &mut ParseCounts) {
    if b.ds.plays.len() >= MAX_PLAYS {
        counts.over += 1;
        return;
    }
    let play = if let Some(ts) = r.ts.str().and_then(parse_ts) {
        // Extended record.
        let (kind, item, album) = if r.master_metadata_track_name.str().is_some() || r.spotify_track_uri.str().is_some() {
            let g = b.group(Kind::Track, r.master_metadata_album_artist_name.str().unwrap_or("(unknown artist)"));
            let i = b.item(Kind::Track, g, r.master_metadata_track_name.str().unwrap_or("(unknown track)"));
            if let Some(uri) = r.spotify_track_uri.str() {
                b.track_uri(i, uri);
            }
            let a = r.master_metadata_album_album_name.str().map(|n| b.album(g, n)).unwrap_or(NONE);
            (Kind::Track, i, a)
        } else if r.episode_name.str().is_some() || r.spotify_episode_uri.str().is_some() {
            let g = b.group(Kind::Episode, r.episode_show_name.str().unwrap_or("(unknown show)"));
            (Kind::Episode, b.item(Kind::Episode, g, r.episode_name.str().unwrap_or("(unknown episode)")), NONE)
        } else if let Some(title) = r.audiobook_title.str() {
            let g = b.group(Kind::Audiobook, title);
            (Kind::Audiobook, b.item(Kind::Audiobook, g, r.audiobook_chapter_title.str().unwrap_or("(chapter)")), NONE)
        } else {
            (Kind::Unknown, NONE, NONE)
        };
        let reason_end = r.reason_end.str().unwrap_or("unknown");
        let skipped = r.skipped.bool().unwrap_or(reason_end == "fwdbtn");
        let mut flags = flag::EXTENDED;
        let mut set = |on: bool, f: u8| {
            if on {
                flags |= f
            }
        };
        set(r.shuffle.bool().unwrap_or(false), flag::SHUFFLE);
        set(skipped, flag::SKIPPED);
        set(r.offline.bool().unwrap_or(false), flag::OFFLINE);
        set(r.incognito_mode.bool().unwrap_or(false), flag::INCOGNITO);
        set(video, flag::VIDEO);
        Play {
            ts,
            ms: ms_of(&r.ms_played),
            item,
            album,
            platform: b.platform(r.platform.str().unwrap_or("unknown")),
            country: r.conn_country.str().map(|c| b.country(c)).unwrap_or(NONE16),
            reason_start: b.reason(r.reason_start.str().unwrap_or("unknown")),
            reason_end: b.reason(reason_end),
            kind,
            flags,
        }
    } else if let Some(ts) = r.end_time.str().and_then(parse_ts) {
        // Account record: time, names and duration only.
        let (kind, item) = if let Some(show) = r.podcast_name.str() {
            let g = b.group(Kind::Episode, show);
            (Kind::Episode, b.item(Kind::Episode, g, r.episode_name_account.str().unwrap_or("(unknown episode)")))
        } else if r.artist_name.str().is_some() || r.track_name.str().is_some() {
            let g = b.group(Kind::Track, r.artist_name.str().unwrap_or("(unknown artist)"));
            (Kind::Track, b.item(Kind::Track, g, r.track_name.str().unwrap_or("(unknown track)")))
        } else {
            (Kind::Unknown, NONE)
        };
        Play {
            ts,
            ms: ms_of(&r.ms_played_account),
            item,
            album: NONE,
            platform: NONE16,
            country: NONE16,
            reason_start: 0,
            reason_end: 0,
            kind,
            flags: 0,
        }
    } else {
        counts.bad += 1;
        return;
    };
    b.ds.plays.push(play);
    counts.records += 1;
}

/// Parses one streaming-history file (a JSON array of records).
pub fn parse_history(bytes: &[u8], video: bool, b: &mut Builder) -> Result<ParseCounts, String> {
    struct Seed<'b> {
        b: &'b mut Builder,
        video: bool,
        counts: ParseCounts,
    }
    impl<'de, 'b> DeserializeSeed<'de> for &mut Seed<'b> {
        type Value = ();
        fn deserialize<D: Deserializer<'de>>(self, d: D) -> Result<(), D::Error> {
            d.deserialize_seq(self)
        }
    }
    impl<'de, 'b> Visitor<'de> for &mut Seed<'b> {
        type Value = ();
        fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
            f.write_str("a list of streaming records")
        }
        fn visit_seq<A: SeqAccess<'de>>(self, mut a: A) -> Result<(), A::Error> {
            while let Some(e) = a.next_element::<Elem<'de>>()? {
                match e {
                    Elem::Rec(r) => push_rec(self.b, &r, self.video, &mut self.counts),
                    Elem::Bad => self.counts.bad += 1,
                }
            }
            Ok(())
        }
    }
    // Make sure a reason id 0 exists for account records.
    b.reason("unknown");
    let mut seed = Seed { b, video, counts: ParseCounts::default() };
    let mut de = serde_json::Deserializer::from_slice(strip_bom(bytes));
    (&mut seed).deserialize(&mut de).map_err(|e| format!("not valid JSON: {}", describe(&e)))?;
    de.end().map_err(|e| format!("not valid JSON: {}", describe(&e)))?;
    Ok(seed.counts)
}

fn strip_bom(b: &[u8]) -> &[u8] {
    b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b)
}

/// Error text without echoing any content from the file.
fn describe(e: &serde_json::Error) -> String {
    format!("{:?} error at line {}, column {}", e.classify(), e.line(), e.column())
}

// ---- Playlists and library -------------------------------------------------

#[derive(Deserialize, Default)]
#[serde(default)]
struct PlFile<'a> {
    #[serde(borrow)]
    playlists: Capped<Pl<'a>>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Pl<'a> {
    #[serde(borrow)]
    name: Val<'a>,
    #[serde(borrow, rename = "lastModifiedDate")]
    last_modified: Val<'a>,
    #[serde(borrow)]
    items: Capped<PlItem<'a>>,
    #[serde(borrow)]
    description: Val<'a>,
    #[serde(borrow, rename = "numberOfFollowers")]
    followers: Val<'a>,
    history: Changes,
}

/// A playlist's change history, added up while it is read: the tracks added
/// and removed per month, and nothing else. What was added or removed, and by
/// whom, is read past and never kept.
#[derive(Default)]
struct Changes(std::collections::BTreeMap<i32, (u32, u32)>);

/// One entry of the history: when, and what was done.
#[derive(Deserialize, Default)]
#[serde(default)]
struct Change<'a> {
    #[serde(borrow)]
    timestamp: Val<'a>,
    operations: Ops,
}

/// The tracks one entry added and removed.
#[derive(Default)]
struct Ops {
    added: u32,
    removed: u32,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Op<'a> {
    #[serde(borrow)]
    kind: Val<'a>,
    items: Count,
}

/// How many tracks a list of playlist items holds. Episodes, local files and
/// anything else are not counted, as in a playlist's own list, and nothing of
/// an item is kept.
#[derive(Default)]
struct Count(u32);

/// A playlist item, for whether it is a track.
#[derive(Deserialize)]
struct Changed {
    #[serde(default)]
    track: Option<IgnoredAny>,
}

/// The visitor methods for everything but a list or an object: each answers
/// with the type's empty value, so a field holding something unexpected is
/// read past instead of ending the file.
macro_rules! past_scalars {
    ($ty:ty) => {
        fn visit_unit<E>(self) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
        fn visit_none<E>(self) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
        fn visit_bool<E>(self, _: bool) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
        fn visit_i64<E>(self, _: i64) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
        fn visit_u64<E>(self, _: u64) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
        fn visit_f64<E>(self, _: f64) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
        fn visit_str<E>(self, _: &str) -> Result<$ty, E> {
            Ok(<$ty>::default())
        }
    };
}

/// An element of a list that is taken when it is an object and read past
/// when it is anything else.
struct Loose<T>(Option<T>);

impl<T> Default for Loose<T> {
    fn default() -> Self {
        Loose(None)
    }
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for Loose<T> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V<T>(std::marker::PhantomData<T>);
        impl<'de, T: Deserialize<'de>> Visitor<'de> for V<T> {
            type Value = Loose<T>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("any value")
            }
            past_scalars!(Loose<T>);
            fn visit_seq<A: SeqAccess<'de>>(self, mut a: A) -> Result<Loose<T>, A::Error> {
                while a.next_element::<IgnoredAny>()?.is_some() {}
                Ok(Loose(None))
            }
            fn visit_map<A: MapAccess<'de>>(self, a: A) -> Result<Loose<T>, A::Error> {
                T::deserialize(de::value::MapAccessDeserializer::new(a)).map(|v| Loose(Some(v)))
            }
        }
        d.deserialize_any(V(std::marker::PhantomData))
    }
}

/// `Deserialize` for a type built from a list, element by element, with
/// nothing kept of the list itself. Anything that is not a list is an empty one.
macro_rules! from_list {
    ($ty:ty, $what:literal, |$out:ident, $a:ident| $body:block) => {
        impl<'de> Deserialize<'de> for $ty {
            fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
                struct V;
                impl<'de> Visitor<'de> for V {
                    type Value = $ty;
                    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                        f.write_str($what)
                    }
                    past_scalars!($ty);
                    fn visit_map<A: MapAccess<'de>>(self, mut a: A) -> Result<$ty, A::Error> {
                        while a.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                        Ok(<$ty>::default())
                    }
                    fn visit_seq<A: SeqAccess<'de>>(self, mut $a: A) -> Result<$ty, A::Error> {
                        let mut $out = <$ty>::default();
                        $body
                        Ok($out)
                    }
                }
                d.deserialize_any(V)
            }
        }
    };
}

from_list!(Count, "a list", |out, a| {
    while let Some(item) = a.next_element::<Loose<Changed>>()? {
        if item.0.is_some_and(|item| item.track.is_some()) {
            out.0 = out.0.saturating_add(1);
        }
    }
});

from_list!(Ops, "a list of operations", |out, a| {
    while let Some(op) = a.next_element::<Loose<Op>>()? {
        let Some(op) = op.0 else { continue };
        match op.kind.str() {
            Some("add") => out.added = out.added.saturating_add(op.items.0),
            Some("remove") => out.removed = out.removed.saturating_add(op.items.0),
            // A rename, a new description and the like.
            _ => {}
        }
    }
});

from_list!(Changes, "a list of changes", |out, a| {
    while let Some(change) = a.next_element::<Loose<Change>>()? {
        let Some(change) = change.0 else { continue };
        let Ops { added, removed } = change.operations;
        if added == 0 && removed == 0 {
            continue;
        }
        // The months are bounded (see `month_index`), so this map is small
        // however long the history is.
        if let Some(month) = change.timestamp.str().and_then(crate::stats::month_index) {
            let e = out.0.entry(month).or_default();
            e.0 = e.0.saturating_add(added);
            e.1 = e.1.saturating_add(removed);
        }
    }
});

#[derive(Deserialize, Default)]
#[serde(default)]
struct PlItem<'a> {
    #[serde(borrow)]
    track: Option<PlTrack<'a>>,
    #[serde(borrow, rename = "addedDate")]
    added: Val<'a>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct PlTrack<'a> {
    #[serde(borrow, rename = "trackName")]
    track_name: Val<'a>,
    #[serde(borrow, rename = "artistName")]
    artist_name: Val<'a>,
    #[serde(borrow, rename = "albumName")]
    album_name: Val<'a>,
}

const MAX_PLAYLISTS: usize = 20_000;
const MAX_LIB_ITEMS: usize = 2_000_000;
/// The most list elements kept in memory while one playlist or library file
/// is read, all its lists together. An element is a few bytes of text and
/// about a hundred in memory, so a file of empty ones would otherwise take
/// many times its size. No real export comes near it.
const MAX_PARSED: usize = 500_000;

thread_local! {
    /// How many more elements the file being read may keep: see [`Capped`].
    static ROOM: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
    /// Whether the file being read had more elements than there was room for.
    static CUT: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

/// True when the playlist, library or segments file read last held more than is kept
/// (see [`MAX_PARSED`], and for playlists `MAX_PLAYLISTS` and `MAX_LIB_ITEMS`).
/// Asking forgets it.
pub fn take_cut() -> bool {
    CUT.replace(false)
}

/// A list that keeps its elements while there is room (see [`MAX_PARSED`])
/// and reads past the rest without storing them.
struct Capped<T>(Vec<T>);

impl<T> Default for Capped<T> {
    fn default() -> Self {
        Capped(Vec::new())
    }
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for Capped<T> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V<T>(std::marker::PhantomData<T>);
        impl<'de, T: Deserialize<'de>> Visitor<'de> for V<T> {
            type Value = Capped<T>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("a list")
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut a: A) -> Result<Self::Value, A::Error> {
                let mut kept = Vec::new();
                while ROOM.get() > 0 {
                    match a.next_element::<T>()? {
                        Some(v) => {
                            // One room for the whole file: an element's own
                            // lists have taken theirs from it already.
                            kept.push(v);
                            ROOM.set(ROOM.get().saturating_sub(1));
                        }
                        None => return Ok(Capped(kept)),
                    }
                }
                while a.next_element::<IgnoredAny>()?.is_some() {
                    CUT.set(true);
                }
                Ok(Capped(kept))
            }
        }
        d.deserialize_seq(V(std::marker::PhantomData))
    }
}

fn s(v: &Val) -> String {
    crate::model::clean(v.str().unwrap_or(""))
}

/// `source` says which export the file is from: see `archive::Entry::source`.
pub fn parse_playlists(bytes: &[u8], source: u32, b: &mut Builder) -> Result<u32, String> {
    ROOM.set(MAX_PARSED);
    CUT.set(false);
    let f: PlFile = serde_json::from_slice(strip_bom(bytes)).map_err(|e| format!("not the expected format: {}", describe(&e)))?;
    let mut n = 0;
    let mut stored: usize = b.ds.playlists.iter().map(|p| p.tracks.len()).sum();
    for p in f.playlists.0 {
        if b.ds.playlists.len() >= MAX_PLAYLISTS {
            CUT.set(true);
            break;
        }
        let mut out = Playlist {
            name: s(&p.name),
            last_modified: s(&p.last_modified),
            description: s(&p.description),
            followers: p.followers.num().filter(|n| *n >= 0.0).map_or(0, |n| n.min(u32::MAX as f64) as u32),
            changes: p.history.0.into_iter().map(|(month, (added, removed))| MonthChanges { month, added, removed }).collect(),
            source,
            ..Default::default()
        };
        for it in p.items.0 {
            match it.track {
                Some(t) if stored < MAX_LIB_ITEMS => {
                    stored += 1;
                    out.tracks.push(LibTrack { artist: s(&t.artist_name), name: s(&t.track_name), album: s(&t.album_name), added: s(&it.added) });
                }
                // More tracks than are kept: the file is read in part.
                Some(_) => CUT.set(true),
                // An episode or another kind of item.
                None => {}
            }
        }
        b.ds.playlists.push(out);
        n += 1;
    }
    Ok(n)
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct LibFile<'a> {
    #[serde(borrow)]
    tracks: Capped<LibRow<'a>>,
    #[serde(borrow)]
    albums: Capped<LibRow<'a>>,
    #[serde(borrow)]
    artists: Capped<LibRow<'a>>,
    #[serde(borrow)]
    shows: Capped<LibRow<'a>>,
    #[serde(rename = "bannedTracks")]
    banned_tracks: Vec<IgnoredAny>,
    #[serde(rename = "bannedArtists")]
    banned_artists: Vec<IgnoredAny>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct LibRow<'a> {
    #[serde(borrow)]
    artist: Val<'a>,
    #[serde(borrow)]
    album: Val<'a>,
    #[serde(borrow)]
    track: Val<'a>,
    #[serde(borrow)]
    name: Val<'a>,
}

pub fn parse_library(bytes: &[u8], b: &mut Builder) -> Result<u32, String> {
    ROOM.set(MAX_PARSED);
    CUT.set(false);
    let f: LibFile = serde_json::from_slice(strip_bom(bytes)).map_err(|e| format!("not the expected format: {}", describe(&e)))?;
    let lib = &mut b.ds.library;
    lib.present = true;
    lib.tracks = f.tracks.0.iter().map(|r| LibTrack { artist: s(&r.artist), name: s(&r.track), album: s(&r.album), added: String::new() }).collect();
    lib.albums = f.albums.0.iter().map(|r| (s(&r.artist), s(&r.album))).collect();
    lib.artists = f.artists.0.iter().map(|r| s(&r.name)).collect();
    lib.shows = f.shows.0.iter().map(|r| s(&r.name)).collect();
    lib.banned_tracks = f.banned_tracks.len() as u32;
    lib.banned_artists = f.banned_artists.len() as u32;
    Ok((lib.tracks.len() + lib.albums.len() + lib.artists.len() + lib.shows.len()) as u32)
}

// ---- Listener segments -----------------------------------------------------

#[derive(Deserialize, Default)]
#[serde(default)]
struct Seg<'a> {
    #[serde(borrow, rename = "artistName")]
    artist: Val<'a>,
    #[serde(borrow)]
    segment: Val<'a>,
}

/// Spotify has a handful of segments. A file naming more is not one of its.
const MAX_SEGMENT_NAMES: usize = 32;

/// `Marquee.json`: for each artist, the segment Spotify puts the listener in
/// ("Super Listeners", "Light listeners", ...). The file read last is the one
/// kept, as with the library.
pub fn parse_segments(bytes: &[u8], b: &mut Builder) -> Result<u32, String> {
    ROOM.set(MAX_PARSED);
    CUT.set(false);
    let rows: Capped<Loose<Seg>> = serde_json::from_slice(strip_bom(bytes)).map_err(|e| format!("not the expected format: {}", describe(&e)))?;
    let ds = &mut b.ds;
    ds.segments.clear();
    ds.segment_names.clear();
    // An artist is in one segment: a second row for one is left out.
    let mut seen = std::collections::HashSet::new();
    for r in rows.0.into_iter().filter_map(|r| r.0) {
        let (Some(artist), Some(segment)) = (r.artist.str(), r.segment.str()) else { continue };
        let artist = crate::model::clean(artist);
        if !seen.insert(artist.to_lowercase()) {
            continue;
        }
        let name = crate::model::clean(segment);
        let at = match ds.segment_names.iter().position(|n| *n == name) {
            Some(at) => at,
            None if ds.segment_names.len() < MAX_SEGMENT_NAMES => {
                ds.segment_names.push(name);
                ds.segment_names.len() - 1
            }
            None => {
                CUT.set(true);
                continue;
            }
        };
        ds.segments.push((artist, at as u8));
    }
    Ok(ds.segments.len() as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timestamps() {
        assert_eq!(parse_ts("1970-01-01T00:00:00Z"), None);
        assert_eq!(parse_ts("2020-01-01T00:00:00Z"), Some(1_577_836_800));
        assert_eq!(parse_ts("2020-01-01 00:01"), Some(1_577_836_860));
        assert_eq!(parse_ts("2024-02-29T23:59:59Z"), Some(1_709_251_199));
        assert_eq!(parse_ts("2020-13-01T00:00:00Z"), None);
        assert_eq!(parse_ts("garbage"), None);
    }

    #[test]
    fn odd_records_do_not_lose_the_file() {
        let json = br#"[
            {"ts":"2020-01-01T00:00:00Z","ms_played":"1000","master_metadata_track_name":"A","master_metadata_album_artist_name":"B","skipped":null,"shuffle":1,"ip_addr":"203.0.113.9"},
            42, "x", null, [1,2], {"ts":{"nested":true}},
            {"endTime":"2021-05-05 10:00","artistName":"B","trackName":"A","msPlayed":5000}
        ]"#;
        let mut b = Builder::default();
        let c = parse_history(json, false, &mut b).unwrap();
        assert_eq!((c.records, c.bad), (2, 5));
        assert_eq!(b.ds.items.len(), 1, "same artist and track is one item in both formats");
        assert!(b.ds.plays[0].has(flag::SHUFFLE) && !b.ds.plays[0].has(flag::SKIPPED));
        assert_eq!(b.ds.plays[0].ms, 1000);
    }

    #[test]
    fn broken_json_is_an_error_without_content() {
        let mut b = Builder::default();
        let e = parse_history(br#"[{"ts":"secret"#, false, &mut b).unwrap_err();
        assert!(!e.contains("secret"));
    }
}

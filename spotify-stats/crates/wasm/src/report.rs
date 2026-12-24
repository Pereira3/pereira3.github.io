//! Everything the eighteen views show, as plain data.
//!
//! The numbers come from `core::stats`; this module only picks, ranks, caps
//! and names them. Durations are milliseconds, rates are fractions from 0 to
//! 1, days are `YYYY-MM-DD` in the filter's time zone. Nothing is formatted
//! for display, and names from the export travel as plain strings.
//!
//! The TypeScript mirror of these types is `src/projects/SpotifyStats/types.ts`
//! in the website; change both together.

use serde::{Deserialize, Serialize};
use spotify_stats_core::extras::Extras;
use spotify_stats_core::stats::{active_families, civil_from_days, ranked, ratio, weekday, Agg, Content, LibraryStats, Metric, Stats};
use spotify_stats_core::{countries, Dataset, FileStatus, Kind};

/// The most rows a list may ask for.
pub const MAX_LIMIT: usize = 1000;
pub const DEFAULT_LIMIT: usize = 100;
/// Lists the app caps on its own, whatever the limit (they stay readable that way).
const BIGGEST_DAYS: usize = 50;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ViewId {
    Overview,
    Card,
    Time,
    Habits,
    Artists,
    Tracks,
    Podcasts,
    Timeline,
    Discovery,
    Records,
    Mixes,
    Skips,
    Shuffle,
    Devices,
    Countries,
    OfflinePrivate,
    Library,
    Data,
}

impl ViewId {
    pub const ALL: [ViewId; 18] = [
        ViewId::Overview,
        ViewId::Card,
        ViewId::Time,
        ViewId::Habits,
        ViewId::Artists,
        ViewId::Tracks,
        ViewId::Podcasts,
        ViewId::Timeline,
        ViewId::Discovery,
        ViewId::Records,
        ViewId::Mixes,
        ViewId::Skips,
        ViewId::Shuffle,
        ViewId::Devices,
        ViewId::Countries,
        ViewId::OfflinePrivate,
        ViewId::Library,
        ViewId::Data,
    ];
    pub fn name(self) -> &'static str {
        match self {
            ViewId::Overview => "Overview",
            ViewId::Card => "Summary card",
            ViewId::Time => "Listening time",
            ViewId::Habits => "Habits",
            ViewId::Artists => "Artists",
            ViewId::Tracks => "Tracks & albums",
            ViewId::Podcasts => "Podcasts & more",
            ViewId::Timeline => "Month by month",
            ViewId::Discovery => "Discovery & loyalty",
            ViewId::Records => "Records",
            ViewId::Mixes => "Make a playlist",
            ViewId::Skips => "Skips & control",
            ViewId::Shuffle => "Shuffle",
            ViewId::Devices => "Devices",
            ViewId::Countries => "Countries",
            ViewId::OfflinePrivate => "Offline & private",
            ViewId::Library => "Library & playlists",
            ViewId::Data => "Your data",
        }
    }
    /// Skips, shuffle, devices, countries and offline/private flags exist only
    /// in the extended streaming history.
    pub fn needs_extended(self) -> bool {
        matches!(self, ViewId::Skips | ViewId::Shuffle | ViewId::Devices | ViewId::Countries | ViewId::OfflinePrivate)
    }
    /// Library and "Your data" describe the whole export, not the period.
    pub fn follows_filter(self) -> bool {
        !matches!(self, ViewId::Library | ViewId::Data)
    }
    pub fn available(self, ds: &Dataset) -> bool {
        match self {
            ViewId::Library => has_library(ds),
            v => !v.needs_extended() || ds.has_extended,
        }
    }
}

pub fn has_library(ds: &Dataset) -> bool {
    !ds.playlists.is_empty() || ds.library.present
}

/// What the views can be asked to narrow or pick, besides the filter itself.
#[derive(Clone, Debug, Default)]
pub struct Options {
    pub limit: usize,
    /// Lowercased.
    pub artist_search: String,
    /// Lowercased.
    pub track_search: String,
    pub artist: Option<u32>,
    pub playlist: Option<usize>,
    /// `None` builds every view.
    pub views: Option<Vec<ViewId>>,
}

// ---- Small helpers ------------------------------------------------------------

/// `YYYY-MM-DD`, or `None` for "never".
pub fn date(day: i32) -> Option<String> {
    if day == i32::MAX || day == i32::MIN {
        return None;
    }
    let (y, m, d) = civil_from_days(day);
    Some(format!("{y:04}-{m:02}-{d:02}"))
}

fn day(day: i32) -> String {
    date(day).unwrap_or_default()
}

/// Month index (year * 12 + month0) to `YYYY-MM`.
fn month(index: i32) -> String {
    format!("{:04}-{:02}", index.div_euclid(12), index.rem_euclid(12) + 1)
}

/// Local Unix seconds to `YYYY-MM-DD HH:MM`.
fn datetime(local: i64) -> String {
    let secs = local.rem_euclid(86_400);
    format!("{} {:02}:{:02}", day(local.div_euclid(86_400) as i32), secs / 3600, secs % 3600 / 60)
}

/// A rate that only exists where the extended history has records.
fn rate(n: u32, ext: u32) -> Option<f64> {
    (ext > 0).then(|| ratio(n, ext))
}

fn share(ms: u64, total: u64) -> f64 {
    if total == 0 {
        0.0
    } else {
        ms as f64 / total as f64
    }
}

/// A ranked list cut to the limit; `total` is its length before the cut.
#[derive(Serialize)]
pub struct List<T> {
    pub total: usize,
    pub rows: Vec<T>,
}

fn list<I: Copy, T>(ids: &[I], limit: usize, row: impl Fn(I) -> T) -> List<T> {
    List { total: ids.len(), rows: ids.iter().take(limit).map(|i| row(*i)).collect() }
}

#[derive(Serialize)]
pub struct Named {
    pub name: String,
    pub ms: u64,
}

struct Cx<'a> {
    ds: &'a Dataset,
    s: &'a Stats,
    x: &'a Extras,
    o: &'a Options,
}

impl Cx<'_> {
    fn group(&self, g: u32) -> String {
        self.ds.group_name(g).to_string()
    }
    fn item_artist(&self, i: usize) -> String {
        self.ds.group_name(self.ds.items[i].group).to_string()
    }
    fn top(&self, slot: Option<(u32, u64)>) -> Option<Named> {
        slot.map(|(g, ms)| Named { name: self.group(g), ms })
    }
    fn item_matches(&self, i: usize) -> bool {
        let q = &self.o.track_search;
        q.is_empty() || self.ds.items[i].name.to_lowercase().contains(q) || self.ds.group_name(self.ds.items[i].group).to_lowercase().contains(q)
    }
    fn yearly(&self, f: impl Fn(&spotify_stats_core::stats::YearStats) -> u64) -> Vec<u64> {
        self.s.years.iter().map(f).collect()
    }
    fn group_yearly(&self, g: u32) -> Vec<u64> {
        self.s.years.iter().map(|y| self.s.year_group_ms.get(&(y.year, g)).copied().unwrap_or(0)).collect()
    }
}

// ---- The report -----------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterUsed {
    pub time_zone: String,
    /// False when the name asked for is not in the bundled database and UTC
    /// was used instead.
    pub time_zone_known: bool,
    pub period: &'static str,
    pub year: Option<i32>,
    pub from: String,
    pub to: String,
    pub content: &'static str,
    pub include_private: bool,
    pub limit: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Range {
    pub from: String,
    pub to: String,
    pub years: Vec<i32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub filter: FilterUsed,
    pub range: Range,
    pub empty: bool,
    pub has_extended: bool,
    pub years: Vec<i32>,
    pub months: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub overview: Option<Overview>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub card: Option<Card>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time: Option<Time>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub habits: Option<Habits>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artists: Option<Artists>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tracks: Option<Tracks>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub podcasts: Option<Podcasts>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub timeline: Option<Timeline>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discovery: Option<Discovery>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub records: Option<Records>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mixes: Option<Mixes>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub skips: Option<Skips>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shuffle: Option<Shuffle>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub devices: Option<Devices>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub countries: Option<Countries>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offline_private: Option<OfflinePrivate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub library: Option<Library>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<Data>,
}

pub fn build(ds: &Dataset, lib: &LibraryStats, s: &Stats, x: &Extras, filter: FilterUsed, range: Range, o: &Options) -> Report {
    let c = Cx { ds, s, x, o };
    // A view is left out when it was not asked for, when the export cannot
    // feed it, or when nothing was played under the filter.
    let want = |v: ViewId| o.views.as_ref().is_none_or(|l| l.contains(&v)) && v.available(ds) && !(s.empty && v.follows_filter());
    Report {
        filter,
        range,
        empty: s.empty,
        has_extended: ds.has_extended,
        years: s.years.iter().map(|y| y.year).collect(),
        months: s.months.iter().map(|m| month(m.index)).collect(),
        overview: want(ViewId::Overview).then(|| overview(&c)),
        card: want(ViewId::Card).then(|| card(&c)),
        time: want(ViewId::Time).then(|| time(&c)),
        habits: want(ViewId::Habits).then(|| habits(&c)),
        artists: want(ViewId::Artists).then(|| artists(&c)),
        tracks: want(ViewId::Tracks).then(|| tracks(&c)),
        podcasts: want(ViewId::Podcasts).then(|| podcasts(&c)),
        timeline: want(ViewId::Timeline).then(|| timeline(&c)),
        discovery: want(ViewId::Discovery).then(|| discovery(&c, lib)),
        records: want(ViewId::Records).then(|| records(&c)),
        mixes: want(ViewId::Mixes).then(|| mixes(&c)),
        skips: want(ViewId::Skips).then(|| skips(&c)),
        shuffle: want(ViewId::Shuffle).then(|| shuffle(&c)),
        devices: want(ViewId::Devices).then(|| devices(&c)),
        countries: want(ViewId::Countries).then(|| countries_view(&c)),
        offline_private: want(ViewId::OfflinePrivate).then(|| offline_private(&c)),
        library: want(ViewId::Library).then(|| library(&c, lib)),
        data: want(ViewId::Data).then(|| data(ds)),
    }
}

// ---- Overview -------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub total_ms: u64,
    pub plays: u32,
    pub streams: u32,
    pub tracks: u32,
    pub artists: u32,
    pub albums: u32,
    pub shows: u32,
    pub podcast_ms: u64,
    pub active_days: u32,
    pub calendar_days: u32,
    pub first_day: String,
    pub last_day: String,
    pub monthly_ms: Vec<u64>,
    pub years: Vec<YearRow>,
}

#[derive(Serialize)]
pub struct TrackName {
    pub name: String,
    pub artist: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct YearRow {
    pub year: i32,
    pub ms: u64,
    pub plays: u32,
    pub active_days: u32,
    pub new_artists: u32,
    pub top_artist: Option<String>,
    pub top_track: Option<TrackName>,
    pub top_album: Option<String>,
}

fn overview(c: &Cx) -> Overview {
    let (s, ds) = (c.s, c.ds);
    Overview {
        total_ms: s.total.ms,
        plays: s.total.plays,
        streams: s.total.records,
        tracks: s.distinct_items,
        artists: s.distinct_artists,
        albums: s.distinct_albums,
        shows: s.distinct_shows,
        podcast_ms: s.podcasts.ms,
        active_days: s.streaks.active_days,
        calendar_days: (s.last_day - s.first_day + 1).max(1) as u32,
        first_day: day(s.first_day),
        last_day: day(s.last_day),
        monthly_ms: s.months.iter().map(|m| m.all.ms).collect(),
        years: s
            .years
            .iter()
            .rev()
            .map(|y| YearRow {
                year: y.year,
                ms: y.all.ms,
                plays: y.all.plays,
                active_days: y.active_days,
                new_artists: y.new_groups,
                top_artist: y.top_group.map(|(g, _)| c.group(g)),
                top_track: y.top_item.map(|(i, _)| TrackName { name: ds.item_name(i).to_string(), artist: c.group(ds.item_group(i)) }),
                top_album: y.top_album.and_then(|(a, _)| ds.albums.get(a as usize)).map(|a| a.name.clone()),
            })
            .collect(),
    }
}

// ---- Summary card ---------------------------------------------------------------

/// How many rows of each list the card can be asked to show.
const CARD_ROWS: usize = 10;

/// An artist, a track or an album on the card.
#[derive(Serialize)]
pub struct CardRow {
    pub name: String,
    /// Whose it is, for a track or an album.
    pub artist: Option<String>,
    pub ms: u64,
    pub plays: u32,
}

/// Everything the summary card can be made of: the page lets the visitor
/// choose which of it is drawn. Music only in the lists, unless the filter
/// asks for podcasts or audiobooks.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub total_ms: u64,
    pub plays: u32,
    pub tracks: u32,
    pub artists: u32,
    pub albums: u32,
    pub active_days: u32,
    pub first_day: String,
    pub last_day: String,
    /// Artists not heard before the period.
    pub new_artists: u32,
    pub longest_streak: u32,
    pub sessions: u32,
    pub longest_session_ms: u64,
    pub biggest_day: DayMs,
    /// 0 to 23, and 0 (Monday) to 6.
    pub peak_hour: usize,
    pub peak_weekday: usize,
    /// Only where the extended history has records.
    pub skip_rate: Option<f64>,
    pub shuffle_rate: Option<f64>,
    pub top_artists: Vec<CardRow>,
    pub top_tracks: Vec<CardRow>,
    pub top_albums: Vec<CardRow>,
}

fn card(c: &Cx) -> Card {
    let (s, ds) = (c.s, c.ds);
    let music = |k: Kind| k == Kind::Track || c.x.any_kind;
    let hw = &s.hour_weekday;
    let by_hour: Vec<u64> = (0..24).map(|h| hw.iter().map(|d| d[h]).sum()).collect();
    let by_weekday: Vec<u64> = hw.iter().map(|d| d.iter().sum()).collect();
    // The first of equal peaks, as in the Habits view.
    let peak = |v: &[u64]| (0..v.len()).max_by_key(|i| (v[*i], std::cmp::Reverse(*i))).unwrap_or(0);
    let big = (0..s.daily_ms.len()).max_by_key(|i| (s.daily_ms[*i], std::cmp::Reverse(*i))).unwrap_or(0);
    let row = |name: String, artist: Option<String>, a: &Agg| CardRow { name, artist, ms: a.ms, plays: a.plays };
    Card {
        total_ms: s.total.ms,
        plays: s.total.plays,
        tracks: s.distinct_items,
        artists: s.distinct_artists,
        albums: s.distinct_albums,
        active_days: s.streaks.active_days,
        first_day: day(s.first_day),
        last_day: day(s.last_day),
        new_artists: (0..s.groups.len()).filter(|g| s.groups[*g].records > 0 && ds.groups[*g].kind == Kind::Track && !s.group_before[*g]).count() as u32,
        longest_streak: s.streaks.longest.0,
        sessions: s.sessions.count,
        longest_session_ms: s.sessions.longest.map_or(0, |(_, ms, _)| ms),
        biggest_day: DayMs { day: day(s.first_day + big as i32), ms: s.daily_ms.get(big).copied().unwrap_or(0) },
        peak_hour: peak(&by_hour),
        peak_weekday: peak(&by_weekday),
        skip_rate: rate(s.total.skips, s.total.ext),
        shuffle_rate: rate(s.total.shuffle, s.total.ext),
        top_artists: ranked(&s.groups, Metric::Time, |g| music(ds.groups[g].kind)).iter().take(CARD_ROWS).map(|g| row(c.group(*g), None, &s.groups[*g as usize])).collect(),
        top_tracks: ranked(&s.items, Metric::Time, |i| music(ds.items[i].kind))
            .iter()
            .take(CARD_ROWS)
            .map(|i| row(ds.item_name(*i).to_string(), Some(c.item_artist(*i as usize)), &s.items[*i as usize]))
            .collect(),
        top_albums: ranked(&s.albums, Metric::Time, |_| true)
            .iter()
            .take(CARD_ROWS)
            .map(|a| row(ds.albums[*a as usize].name.clone(), Some(c.group(ds.albums[*a as usize].group)), &s.albums[*a as usize]))
            .collect(),
    }
}

// ---- Listening time ---------------------------------------------------------------

#[derive(Serialize)]
pub struct DayMs {
    pub day: String,
    pub ms: u64,
}

#[derive(Serialize)]
pub struct Run {
    pub days: u32,
    /// The first day of the run; `None` when there is no run.
    pub from: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Streaks {
    pub longest: Run,
    pub current: u32,
    pub longest_gap: Run,
}

#[derive(Serialize)]
pub struct LongestSession {
    pub start: String,
    pub ms: u64,
    pub plays: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sessions {
    pub count: u32,
    pub median_ms: u64,
    pub mean_ms: u64,
    pub longest: Option<LongestSession>,
    pub histogram: [u32; 6],
}

#[derive(Serialize)]
pub struct Daily {
    pub first: String,
    pub ms: Vec<u64>,
    pub plays: Vec<u32>,
}

#[derive(Serialize)]
pub struct Weekly {
    pub weeks: Vec<String>,
    pub ms: Vec<u64>,
}

#[derive(Serialize)]
pub struct BigDay {
    pub day: String,
    pub weekday: usize,
    pub ms: u64,
    pub plays: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Time {
    pub biggest_day: DayMs,
    pub streaks: Streaks,
    pub sessions: Sessions,
    pub daily: Daily,
    pub weekly: Weekly,
    pub monthly_ms: Vec<u64>,
    pub yearly_ms: Vec<u64>,
    pub biggest_days: Vec<BigDay>,
}

fn time(c: &Cx) -> Time {
    let s = c.s;
    let run = |(days, from): (u32, i32)| Run { days, from: (days > 0).then(|| day(from)) };

    let mut weekly = Weekly { weeks: Vec::new(), ms: Vec::new() };
    let mut week = i32::MIN;
    for (i, ms) in s.daily_ms.iter().enumerate() {
        let d = s.first_day + i as i32;
        let monday = d - weekday(d) as i32;
        if monday != week {
            week = monday;
            weekly.weeks.push(day(monday));
            weekly.ms.push(0);
        }
        if let Some(last) = weekly.ms.last_mut() {
            *last += *ms;
        }
    }

    let mut top: Vec<usize> = (0..s.daily_ms.len()).filter(|i| s.daily_ms[*i] > 0).collect();
    top.sort_by_key(|i| (std::cmp::Reverse(s.daily_ms[*i]), *i));
    top.truncate(BIGGEST_DAYS);
    let big = |i: usize| {
        let d = s.first_day + i as i32;
        BigDay { day: day(d), weekday: weekday(d), ms: s.daily_ms[i], plays: s.daily_plays[i] }
    };

    Time {
        biggest_day: top.first().map(|i| DayMs { day: day(s.first_day + *i as i32), ms: s.daily_ms[*i] }).unwrap_or(DayMs { day: day(s.first_day), ms: 0 }),
        streaks: Streaks { longest: run(s.streaks.longest), current: s.streaks.current, longest_gap: run(s.streaks.longest_gap) },
        sessions: Sessions {
            count: s.sessions.count,
            median_ms: s.sessions.median_ms,
            mean_ms: s.sessions.mean_ms,
            longest: s.sessions.longest.map(|(start, ms, plays)| LongestSession { start: datetime(start), ms, plays }),
            histogram: s.sessions.histogram,
        },
        daily: Daily { first: day(s.first_day), ms: s.daily_ms.clone(), plays: s.daily_plays.clone() },
        weekly,
        monthly_ms: s.months.iter().map(|m| m.all.ms).collect(),
        yearly_ms: c.yearly(|y| y.all.ms),
        biggest_days: top.iter().map(|i| big(*i)).collect(),
    }
}

// ---- Habits ---------------------------------------------------------------------

#[derive(Serialize)]
pub struct DayParts {
    pub night: u64,
    pub morning: u64,
    pub afternoon: u64,
    pub evening: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Habits {
    pub total_ms: u64,
    pub hour_weekday: Vec<Vec<u64>>,
    pub by_hour: Vec<u64>,
    pub by_weekday: Vec<u64>,
    pub month_of_year: Vec<u64>,
    pub peak_hour: usize,
    pub peak_weekday: usize,
    pub parts: DayParts,
    pub weekday_days: u32,
    pub weekend_days: u32,
    pub year_hours: Vec<Vec<u64>>,
    pub top_artist_by_hour: Vec<Option<Named>>,
    pub top_artist_by_weekday: Vec<Option<Named>>,
    pub top_artist_by_month: Vec<Option<Named>>,
}

fn habits(c: &Cx) -> Habits {
    let s = c.s;
    let hw = &s.hour_weekday;
    let by_hour: Vec<u64> = (0..24).map(|h| hw.iter().map(|d| d[h]).sum()).collect();
    let by_weekday: Vec<u64> = hw.iter().map(|d| d.iter().sum()).collect();
    // The first of equal peaks, so the answer does not depend on the order
    // the hours were visited in.
    let peak = |v: &[u64]| (0..v.len()).max_by_key(|i| (v[*i], std::cmp::Reverse(*i))).unwrap_or(0);
    let part = |a: usize, b: usize| by_hour[a..b].iter().sum();
    let (mut weekday_days, mut weekend_days) = (0u32, 0u32);
    for d in s.first_day..=s.last_day {
        if weekday(d) >= 5 {
            weekend_days += 1
        } else {
            weekday_days += 1
        }
    }
    Habits {
        total_ms: by_weekday.iter().sum(),
        hour_weekday: hw.iter().map(|d| d.to_vec()).collect(),
        peak_hour: peak(&by_hour),
        peak_weekday: peak(&by_weekday),
        parts: DayParts { night: part(0, 6), morning: part(6, 12), afternoon: part(12, 18), evening: part(18, 24) },
        by_hour,
        by_weekday,
        month_of_year: s.month_of_year.to_vec(),
        weekday_days,
        weekend_days,
        year_hours: s.years.iter().map(|y| y.hours.to_vec()).collect(),
        top_artist_by_hour: s.top_group_by_hour.iter().map(|t| c.top(*t)).collect(),
        top_artist_by_weekday: s.top_group_by_weekday.iter().map(|t| c.top(*t)).collect(),
        top_artist_by_month: s.top_group_by_month.iter().map(|t| c.top(*t)).collect(),
    }
}

// ---- Artists --------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistRow {
    pub id: u32,
    pub name: String,
    pub ms: u64,
    pub plays: u32,
    pub tracks: u32,
    pub years: u32,
    pub first: Option<String>,
    pub last: Option<String>,
    pub skip_rate: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackRow {
    pub name: String,
    pub artist: String,
    pub ms: u64,
    pub plays: u32,
    pub first: Option<String>,
    pub last: Option<String>,
    pub skip_rate: Option<f64>,
    pub done_rate: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistDetail {
    pub id: u32,
    pub name: String,
    pub yearly_ms: Vec<u64>,
    pub tracks: List<TrackRow>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistSeries {
    pub name: String,
    pub yearly_ms: Vec<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Artists {
    pub count: usize,
    pub music_ms: u64,
    pub top_name: Option<String>,
    pub top_share: f64,
    pub top10_share: f64,
    pub top100_share: f64,
    pub half_count: usize,
    pub every_year: usize,
    pub one_track: usize,
    pub by_time: List<ArtistRow>,
    pub by_plays: List<ArtistRow>,
    pub selected: Option<ArtistDetail>,
    pub across_years: Vec<ArtistSeries>,
    pub new_per_month: Vec<u32>,
}

fn track_row(c: &Cx, i: usize) -> TrackRow {
    let a = &c.s.items[i];
    TrackRow {
        name: c.ds.items[i].name.clone(),
        artist: c.item_artist(i),
        ms: a.ms,
        plays: a.plays,
        first: date(a.first),
        last: date(a.last),
        skip_rate: rate(a.skips, a.ext),
        done_rate: rate(a.done, a.ext),
    }
}

fn artists(c: &Cx) -> Artists {
    let (s, ds, o) = (c.s, c.ds, c.o);
    let all = ranked(&s.groups, Metric::Time, |g| ds.groups[g].kind == Kind::Track);
    let ms = |g: &u32| s.groups[*g as usize].ms;
    let top_share = |n: usize| share(all.iter().take(n).map(ms).sum(), s.music.ms);
    let year_mask = s.years.iter().filter(|y| y.music_ms > 0).fold(0u64, |m, y| m | 1u64 << (y.year - 2006).clamp(0, 63));
    let mut acc = 0u64;
    let half_count = all
        .iter()
        .position(|g| {
            acc += ms(g);
            acc as f64 >= s.music.ms.max(1) as f64 / 2.0
        })
        .map(|i| i + 1)
        .unwrap_or(0);

    let q = &o.artist_search;
    let keep = |g: usize| ds.groups[g].kind == Kind::Track && (q.is_empty() || ds.groups[g].name.to_lowercase().contains(q));
    let row = |g: u32| {
        let a = &s.groups[g as usize];
        ArtistRow {
            id: g,
            name: c.group(g),
            ms: a.ms,
            plays: a.plays,
            tracks: s.group_items[g as usize],
            years: s.group_years[g as usize].count_ones(),
            first: date(a.first),
            last: date(a.last),
            skip_rate: rate(a.skips, a.ext),
        }
    };
    let by_time = if q.is_empty() { list(&all, o.limit, row) } else { list(&ranked(&s.groups, Metric::Time, keep), o.limit, row) };

    let selected = o.artist.filter(|g| s.groups.get(*g as usize).is_some_and(|a| a.records > 0)).map(|g| ArtistDetail {
        id: g,
        name: c.group(g),
        yearly_ms: c.group_yearly(g),
        tracks: list(&ranked(&s.items, Metric::Time, |i| ds.items[i].group == g), o.limit, |i| track_row(c, i as usize)),
    });

    Artists {
        count: all.len(),
        music_ms: s.music.ms,
        top_name: all.first().map(|g| c.group(*g)),
        top_share: top_share(1),
        top10_share: top_share(10),
        top100_share: top_share(100),
        half_count,
        every_year: all.iter().filter(|g| s.group_years[**g as usize] & year_mask == year_mask).count(),
        one_track: all.iter().filter(|g| s.group_items[**g as usize] == 1).count(),
        by_time,
        by_plays: list(&ranked(&s.groups, Metric::Plays, keep), o.limit, row),
        selected,
        across_years: all.iter().take(8).map(|g| ArtistSeries { name: c.group(*g), yearly_ms: c.group_yearly(*g) }).collect(),
        new_per_month: s.months.iter().map(|m| m.new_groups).collect(),
    }
}

// ---- Tracks and albums ------------------------------------------------------------

#[derive(Serialize)]
pub struct AlbumRow {
    pub name: String,
    pub artist: String,
    pub ms: u64,
    pub plays: u32,
    pub first: Option<String>,
    pub last: Option<String>,
}

#[derive(Serialize)]
pub struct TrackPlays {
    pub name: String,
    pub artist: String,
    pub plays: u32,
}

#[derive(Serialize)]
pub struct RepeatRow {
    pub name: String,
    pub artist: String,
    pub plays: u32,
    pub day: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tracks {
    pub tracks: u32,
    pub albums: u32,
    pub most_played: Option<TrackPlays>,
    pub most_in_one_day: Option<RepeatRow>,
    pub heard_once: usize,
    pub heard_once_share: f64,
    pub plays_per_track: f64,
    pub by_time: List<TrackRow>,
    pub by_plays: List<TrackRow>,
    pub has_albums: bool,
    pub albums_by_time: List<AlbumRow>,
    pub albums_by_plays: List<AlbumRow>,
    pub forgotten: List<TrackRow>,
    pub on_repeat: List<RepeatRow>,
}

fn tracks(c: &Cx) -> Tracks {
    let (s, ds, o) = (c.s, c.ds, c.o);
    let top = ranked(&s.items, Metric::Plays, |i| ds.items[i].kind == Kind::Track);
    let heard_once = top.iter().filter(|i| s.items[**i as usize].records == 1).count();
    let repeat = |i: usize| RepeatRow { name: ds.items[i].name.clone(), artist: c.item_artist(i), plays: s.item_best_day[i].0 as u32, day: day(s.item_best_day[i].1) };
    // Tracks only: an episode resumed a few times in a day is not a song on repeat.
    let is_track = |i: usize| ds.items[i].kind == Kind::Track;
    let best = (0..s.items.len()).filter(|i| is_track(*i)).max_by_key(|i| (s.item_best_day[*i].0, std::cmp::Reverse(*i))).filter(|i| s.item_best_day[*i].0 > 0);

    let searching = !o.track_search.is_empty();
    let keep = |i: usize| ds.items[i].kind == Kind::Track && c.item_matches(i);
    let row = |i: u32| track_row(c, i as usize);
    let by_plays = if searching { list(&ranked(&s.items, Metric::Plays, keep), o.limit, row) } else { list(&top, o.limit, row) };

    let q = &o.track_search;
    let keep_album = |a: usize| q.is_empty() || ds.albums[a].name.to_lowercase().contains(q) || ds.group_name(ds.albums[a].group).to_lowercase().contains(q);
    let album = |i: u32| {
        let a = &s.albums[i as usize];
        AlbumRow { name: ds.albums[i as usize].name.clone(), artist: c.group(ds.albums[i as usize].group), ms: a.ms, plays: a.plays, first: date(a.first), last: date(a.last) }
    };

    // Favourites played at least 15 times and then not once in the last year
    // of the period.
    let cutoff = s.last_day - 365;
    let forgotten = ranked(&s.items, Metric::Plays, |i| ds.items[i].kind == Kind::Track && s.items[i].plays >= 15 && s.items[i].last < cutoff && c.item_matches(i));

    let mut on_repeat: Vec<u32> = (0..s.items.len() as u32).filter(|i| is_track(*i as usize) && s.item_best_day[*i as usize].0 >= 3 && c.item_matches(*i as usize)).collect();
    on_repeat.sort_by_key(|i| (std::cmp::Reverse(s.item_best_day[*i as usize].0), *i));

    Tracks {
        tracks: s.distinct_items,
        albums: s.distinct_albums,
        most_played: top.first().map(|i| TrackPlays { name: ds.item_name(*i).to_string(), artist: c.item_artist(*i as usize), plays: s.items[*i as usize].plays }),
        most_in_one_day: best.map(repeat),
        heard_once,
        heard_once_share: heard_once as f64 / top.len().max(1) as f64,
        plays_per_track: s.music.plays as f64 / s.distinct_items.max(1) as f64,
        by_time: list(&ranked(&s.items, Metric::Time, keep), o.limit, row),
        by_plays,
        // Albums that a kept stream names: a file rejected part-way leaves its
        // names in the table.
        has_albums: ds.plays.iter().any(|p| (p.album as usize) < ds.albums.len()),
        albums_by_time: list(&ranked(&s.albums, Metric::Time, keep_album), o.limit, album),
        albums_by_plays: list(&ranked(&s.albums, Metric::Plays, keep_album), o.limit, album),
        forgotten: list(&forgotten, o.limit, row),
        on_repeat: list(&on_repeat, o.limit, |i| repeat(i as usize)),
    }
}

// ---- Podcasts, audiobooks, video ----------------------------------------------------

#[derive(Serialize)]
pub struct GroupRow {
    pub name: String,
    pub ms: u64,
    pub plays: u32,
    /// Different episodes or chapters played.
    pub items: u32,
    pub first: Option<String>,
    pub last: Option<String>,
}

#[derive(Serialize)]
pub struct ItemRow {
    pub name: String,
    /// The show or the audiobook.
    pub group: String,
    pub ms: u64,
    pub plays: u32,
    pub last: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KindYears {
    pub music_ms: Vec<u64>,
    pub podcast_ms: Vec<u64>,
    pub audiobook_ms: Vec<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Podcasts {
    pub total_ms: u64,
    pub music_ms: u64,
    pub podcast_ms: u64,
    pub shows_count: u32,
    pub episode_plays: u32,
    pub episodes_done_rate: Option<f64>,
    pub audiobook_ms: u64,
    pub audiobook_streams: u32,
    pub video_ms: u64,
    pub video_streams: u32,
    pub yearly: KindYears,
    pub shows: List<GroupRow>,
    pub episodes: List<ItemRow>,
    pub audiobooks: List<GroupRow>,
    pub chapters: List<ItemRow>,
}

fn podcasts(c: &Cx) -> Podcasts {
    let (s, ds, o) = (c.s, c.ds, c.o);
    let groups = |kind: Kind| {
        list(&ranked(&s.groups, Metric::Time, |g| ds.groups[g].kind == kind), o.limit, |g| {
            let a = &s.groups[g as usize];
            GroupRow { name: c.group(g), ms: a.ms, plays: a.plays, items: s.group_items[g as usize], first: date(a.first), last: date(a.last) }
        })
    };
    let items = |kind: Kind| {
        list(&ranked(&s.items, Metric::Time, |i| ds.items[i].kind == kind), o.limit, |i| {
            let a = &s.items[i as usize];
            ItemRow { name: ds.items[i as usize].name.clone(), group: c.item_artist(i as usize), ms: a.ms, plays: a.plays, last: date(a.last) }
        })
    };
    Podcasts {
        total_ms: s.total.ms,
        music_ms: s.music.ms,
        podcast_ms: s.podcasts.ms,
        shows_count: s.distinct_shows,
        episode_plays: s.podcasts.plays,
        episodes_done_rate: rate(s.podcasts.done, s.podcasts.ext),
        audiobook_ms: s.audiobooks.ms,
        audiobook_streams: s.audiobooks.records,
        video_ms: s.video.ms,
        video_streams: s.video.records,
        yearly: KindYears { music_ms: c.yearly(|y| y.music_ms), podcast_ms: c.yearly(|y| y.podcast_ms), audiobook_ms: c.yearly(|y| y.audiobook_ms) },
        shows: groups(Kind::Episode),
        episodes: items(Kind::Episode),
        audiobooks: groups(Kind::Audiobook),
        chapters: items(Kind::Audiobook),
    }
}

// ---- Month by month ---------------------------------------------------------------

/// A track or an album with its artist and the time on it.
#[derive(Serialize)]
pub struct TitleMs {
    pub name: String,
    pub artist: String,
    pub ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthRow {
    pub month: String,
    pub ms: u64,
    pub plays: u32,
    pub artists: u32,
    pub tracks: u32,
    pub top_artist: Option<Named>,
    pub top_track: Option<TitleMs>,
}

#[derive(Serialize)]
pub struct YearTops {
    pub year: i32,
    pub ms: u64,
    pub artists: Vec<Named>,
    pub tracks: Vec<TitleMs>,
    pub albums: Vec<TitleMs>,
}

/// How many months something was the most listened of.
#[derive(Serialize)]
pub struct Reign {
    pub name: String,
    /// Empty for an artist.
    pub artist: String,
    pub months: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Timeline {
    pub months: Vec<MonthRow>,
    pub years: Vec<YearTops>,
    pub artist_reigns: Vec<Reign>,
    pub track_reigns: Vec<Reign>,
}

/// How many of the slots each id tops, the most first, cut to ten.
fn reigns(slots: &[Option<(u32, u64)>]) -> Vec<(u32, u32)> {
    let mut counts: std::collections::HashMap<u32, u32> = std::collections::HashMap::new();
    for (id, _) in slots.iter().flatten() {
        *counts.entry(*id).or_default() += 1;
    }
    let mut v: Vec<(u32, u32)> = counts.into_iter().collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    v.truncate(10);
    v
}

fn timeline(c: &Cx) -> Timeline {
    let (s, ds, x) = (c.s, c.ds, c.x);
    let track = |(i, ms): (u32, u64)| TitleMs { name: ds.item_name(i).to_string(), artist: c.item_artist(i as usize), ms };
    let album = |(a, ms): (u32, u64)| TitleMs { name: ds.albums[a as usize].name.clone(), artist: c.group(ds.albums[a as usize].group), ms };
    let months = s.months.iter().enumerate().rev().filter(|(_, m)| m.all.records > 0).map(|(i, m)| MonthRow {
        month: month(m.index),
        ms: m.all.ms,
        plays: m.all.plays,
        artists: x.month_artists[i],
        tracks: x.month_tracks[i],
        top_artist: c.top(x.month_top_group[i]),
        top_track: x.month_top_item[i].map(track),
    });
    let years = s.years.iter().enumerate().rev().map(|(i, y)| YearTops {
        year: y.year,
        ms: y.all.ms,
        artists: x.year_top_groups[i].iter().map(|(g, ms)| Named { name: c.group(*g), ms: *ms }).collect(),
        tracks: x.year_top_items[i].iter().copied().map(track).collect(),
        albums: x.year_top_albums[i].iter().copied().map(album).collect(),
    });
    Timeline {
        months: months.collect(),
        years: years.collect(),
        artist_reigns: reigns(&x.month_top_group).into_iter().map(|(g, months)| Reign { name: c.group(g), artist: String::new(), months }).collect(),
        track_reigns: reigns(&x.month_top_item).into_iter().map(|(i, months)| Reign { name: ds.item_name(i).to_string(), artist: c.item_artist(i as usize), months }).collect(),
    }
}

// ---- Discovery and loyalty ----------------------------------------------------------

#[derive(Serialize)]
pub struct YearFinds {
    pub year: i32,
    /// Artists first heard that year.
    pub count: usize,
    /// The ones listened to the most since, best first.
    pub artists: Vec<Named>,
}

#[derive(Serialize)]
pub struct DroppedRow {
    pub name: String,
    pub ms: u64,
    pub plays: u32,
    pub first: Option<String>,
    pub last: Option<String>,
}

#[derive(Serialize)]
pub struct ComebackRow {
    pub name: String,
    /// Days without them.
    pub days: u32,
    pub from: String,
    pub to: String,
    pub ms: u64,
}

#[derive(Serialize)]
pub struct LoyalRow {
    pub name: String,
    pub months: u32,
    pub days: u32,
    pub ms: u64,
    pub first: Option<String>,
    pub last: Option<String>,
}

#[derive(Serialize)]
pub struct OneDayRow {
    pub name: String,
    pub day: String,
    pub plays: u32,
    pub ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Discovery {
    pub new_ms: u64,
    pub new_share: f64,
    pub monthly_new_share: Vec<f64>,
    pub monthly_artists: Vec<u32>,
    pub monthly_tracks: Vec<u32>,
    pub yearly_top10_share: Vec<f64>,
    pub finds: Vec<YearFinds>,
    pub dropped: List<DroppedRow>,
    pub comebacks: List<ComebackRow>,
    pub loyal: List<LoyalRow>,
    pub one_day: List<OneDayRow>,
    /// Empty when the export doesn't say.
    pub segments: Vec<Segment>,
}

#[derive(Serialize)]
pub struct SegmentArtist {
    pub name: String,
    pub ms: u64,
    pub plays: u32,
    pub last: Option<String>,
}

/// One of the groups Spotify sorts a listener into, artist by artist
/// ("Super Listeners", "Light listeners", ...), with the listening the period
/// has for its artists.
#[derive(Serialize)]
pub struct Segment {
    pub name: String,
    /// How many artists Spotify puts the listener in this segment for.
    pub artists: usize,
    /// How many of them were played in the period, and for how long.
    pub heard: usize,
    pub ms: u64,
    /// Its artists, the most listened in the period first.
    pub rows: List<SegmentArtist>,
}

/// Spotify's segments from the most engaged to the least, as its names read.
/// A name not listed here comes after these.
const SEGMENT_ORDER: [&str; 4] = ["super listeners", "moderate listeners", "light listeners", "previously active listeners"];

fn segments(c: &Cx, lib: &LibraryStats) -> Vec<Segment> {
    let (ds, s) = (c.ds, c.s);
    let mut per: Vec<Vec<usize>> = vec![Vec::new(); ds.segment_names.len()];
    for (i, (_, segment)) in ds.segments.iter().enumerate() {
        if let Some(of) = per.get_mut(*segment as usize) {
            of.push(i);
        }
    }
    // What the period has for an artist of the list: (ms, plays, last day).
    let heard = |i: usize| lib.segment_groups.get(i).and_then(|g| s.groups.get(*g as usize)).filter(|a| a.records > 0).map(|a| (a.ms, a.plays, a.last));
    let mut order: Vec<usize> = (0..per.len()).collect();
    order.sort_by_key(|n| {
        let name = ds.segment_names[*n].to_lowercase();
        (SEGMENT_ORDER.iter().position(|known| *known == name).unwrap_or(SEGMENT_ORDER.len()), per[*n].len(), *n)
    });
    order
        .into_iter()
        .map(|n| {
            let mut of = std::mem::take(&mut per[n]);
            of.sort_by(|a, b| heard(*b).map(|h| h.0).cmp(&heard(*a).map(|h| h.0)).then_with(|| ds.segments[*a].0.cmp(&ds.segments[*b].0)));
            Segment {
                name: ds.segment_names[n].clone(),
                artists: of.len(),
                heard: of.iter().filter(|i| heard(**i).is_some()).count(),
                ms: of.iter().filter_map(|i| heard(*i)).map(|h| h.0).sum(),
                rows: list(&of, c.o.limit, |i| {
                    let h = heard(i);
                    SegmentArtist { name: ds.segments[i].0.clone(), ms: h.map_or(0, |h| h.0), plays: h.map_or(0, |h| h.1), last: h.and_then(|h| date(h.2)) }
                }),
            }
        })
        .collect()
}

/// An artist counts as dropped after this many plays and a year of silence,
/// and as back after this many days away.
const DROPPED_PLAYS: u32 = 20;
const COMEBACK_DAYS: u32 = 180;
const ONE_DAY_PLAYS: u32 = 5;

fn discovery(c: &Cx, lib: &LibraryStats) -> Discovery {
    let (s, ds, x, o) = (c.s, c.ds, c.x, c.o);
    // The artists these lists are about: music, unless the filter asks for
    // podcasts or audiobooks, whose shows and titles then take their place.
    let mut groups: Vec<u32> = (0..s.groups.len() as u32).filter(|g| s.groups[*g as usize].records > 0 && (x.any_kind || ds.groups[*g as usize].kind == Kind::Track)).collect();
    groups.sort_by(|a, b| s.groups[*b as usize].ms.cmp(&s.groups[*a as usize].ms).then(a.cmp(b)));
    let agg = |g: u32| &s.groups[g as usize];

    // By the year each was first heard: how many, and the five most listened.
    let mut found: std::collections::HashMap<i32, (usize, Vec<u32>)> = std::collections::HashMap::new();
    for g in groups.iter().filter(|g| !s.group_before[**g as usize]) {
        let e = found.entry(civil_from_days(agg(*g).first).0).or_default();
        e.0 += 1;
        if e.1.len() < 5 {
            e.1.push(*g);
        }
    }
    let finds = s.years.iter().rev().map(|y| {
        let (count, top) = found.remove(&y.year).unwrap_or_default();
        YearFinds { year: y.year, count, artists: top.iter().map(|g| Named { name: c.group(*g), ms: agg(*g).ms }).collect() }
    });

    let cutoff = s.last_day - 365;
    let dropped: Vec<u32> = groups.iter().copied().filter(|g| agg(*g).plays >= DROPPED_PLAYS && agg(*g).last < cutoff).collect();
    let mut comebacks: Vec<u32> = groups.iter().copied().filter(|g| x.group_gap[*g as usize].days >= COMEBACK_DAYS).collect();
    comebacks.sort_by_key(|g| (std::cmp::Reverse(x.group_gap[*g as usize].days), *g));
    let mut loyal: Vec<u32> = groups.iter().copied().filter(|g| x.group_months[*g as usize] >= 2).collect();
    loyal.sort_by_key(|g| (std::cmp::Reverse(x.group_months[*g as usize]), std::cmp::Reverse(agg(*g).ms), *g));
    let mut one_day: Vec<u32> = groups.iter().copied().filter(|g| x.group_days[*g as usize] == 1 && agg(*g).plays >= ONE_DAY_PLAYS).collect();
    one_day.sort_by_key(|g| (std::cmp::Reverse(agg(*g).plays), *g));

    let new_ms: u64 = x.month_new_ms.iter().sum();
    Discovery {
        new_ms,
        new_share: share(new_ms, x.month_named_ms.iter().sum()),
        monthly_new_share: x.month_new_ms.iter().zip(&x.month_named_ms).map(|(new, all)| share(*new, *all)).collect(),
        monthly_artists: x.month_artists.clone(),
        monthly_tracks: x.month_tracks.clone(),
        yearly_top10_share: x.year_top10_ms.iter().zip(&x.year_named_ms).map(|(top, all)| share(*top, *all)).collect(),
        finds: finds.collect(),
        dropped: list(&dropped, o.limit, |g| DroppedRow { name: c.group(g), ms: agg(g).ms, plays: agg(g).plays, first: date(agg(g).first), last: date(agg(g).last) }),
        comebacks: list(&comebacks, o.limit, |g| {
            let gap = x.group_gap[g as usize];
            ComebackRow { name: c.group(g), days: gap.days, from: day(gap.from), to: day(gap.to), ms: agg(g).ms }
        }),
        loyal: list(&loyal, o.limit, |g| LoyalRow { name: c.group(g), months: x.group_months[g as usize], days: x.group_days[g as usize], ms: agg(g).ms, first: date(agg(g).first), last: date(agg(g).last) }),
        one_day: list(&one_day, o.limit, |g| OneDayRow { name: c.group(g), day: day(agg(g).first), plays: agg(g).plays, ms: agg(g).ms }),
        segments: segments(c, lib),
    }
}

// ---- Records --------------------------------------------------------------------

#[derive(Serialize)]
pub struct Moment {
    pub name: String,
    pub artist: String,
    /// `YYYY-MM-DD HH:MM`, local time.
    pub at: String,
}

#[derive(Serialize)]
pub struct Milestone {
    /// Which play: 1, 100, 1000...
    pub n: u32,
    pub day: String,
    /// Empty when that stream has no title.
    pub name: String,
    pub artist: String,
}

#[derive(Serialize)]
pub struct StreamRecord {
    pub name: String,
    pub artist: String,
    pub ms: u32,
    pub day: String,
}

#[derive(Serialize)]
pub struct Peak {
    /// A day, a week's Monday (`YYYY-MM-DD`), a month (`YYYY-MM`) or a year.
    pub when: String,
    pub ms: u64,
}

#[derive(Serialize)]
pub struct DayCount {
    pub day: String,
    pub count: u32,
}

#[derive(Serialize)]
pub struct ArtistDay {
    pub name: String,
    pub day: String,
    pub ms: u64,
}

#[derive(Serialize)]
pub struct LoopRow {
    pub name: String,
    pub artist: String,
    pub plays: u32,
    pub day: String,
}

#[derive(Serialize)]
pub struct StreakRow {
    pub name: String,
    /// Empty for an artist.
    pub artist: String,
    pub days: u32,
    pub from: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Records {
    pub first: Option<Moment>,
    pub last: Option<Moment>,
    pub milestones: Vec<Milestone>,
    pub longest_stream: Option<StreamRecord>,
    pub biggest_week: Peak,
    pub biggest_month: Peak,
    pub biggest_year: Peak,
    pub most_plays_day: DayCount,
    pub most_artists_day: DayCount,
    pub most_tracks_day: DayCount,
    pub artist_days: Vec<ArtistDay>,
    pub loops: Vec<LoopRow>,
    pub artist_streaks: List<StreakRow>,
    pub track_streaks: List<StreakRow>,
}

/// A run of days shorter than this is not a streak worth listing.
const STREAK_DAYS: u32 = 3;

fn records(c: &Cx) -> Records {
    let (s, ds, x, o) = (c.s, c.ds, c.x, c.o);
    let moment = |(i, at): (u32, i64)| Moment { name: ds.item_name(i).to_string(), artist: c.item_artist(i as usize), at: datetime(at) };

    // Weeks run from Monday: the busiest one.
    let mut week = (0u64, s.first_day);
    let mut cur = (0u64, i32::MIN);
    for (i, ms) in s.daily_ms.iter().enumerate() {
        let d = s.first_day + i as i32;
        let monday = d - weekday(d) as i32;
        cur = if monday == cur.1 { (cur.0 + ms, monday) } else { (*ms, monday) };
        if cur.0 > week.0 {
            week = cur;
        }
    }
    let best_month = s.months.iter().max_by_key(|m| (m.all.ms, std::cmp::Reverse(m.index)));
    let best_year = s.years.iter().max_by_key(|y| (y.all.ms, std::cmp::Reverse(y.year)));
    let plays_day = s.daily_plays.iter().enumerate().max_by_key(|(i, n)| (**n, std::cmp::Reverse(*i))).map(|(i, n)| (*n, s.first_day + i as i32)).unwrap_or((0, s.first_day));
    let count = |(count, d): (u32, i32)| DayCount { day: day(d), count };

    let keep_group = |g: usize| x.any_kind || ds.groups[g].kind == Kind::Track;
    let mut artist_streaks: Vec<u32> = (0..x.group_run.len() as u32).filter(|g| x.group_run[*g as usize].days >= STREAK_DAYS && keep_group(*g as usize)).collect();
    artist_streaks.sort_by_key(|g| (std::cmp::Reverse(x.group_run[*g as usize].days), *g));
    let mut track_streaks: Vec<u32> = (0..x.item_run.len() as u32).filter(|i| x.item_run[*i as usize].days >= STREAK_DAYS).collect();
    track_streaks.sort_by_key(|i| (std::cmp::Reverse(x.item_run[*i as usize].days), *i));

    Records {
        first: x.first.map(moment),
        last: x.last.map(moment),
        milestones: x.milestones.iter().map(|(n, d, i)| Milestone { n: *n, day: day(*d), name: ds.item_name(*i).to_string(), artist: c.group(ds.item_group(*i)) }).collect(),
        longest_stream: x.longest_stream.map(|(i, ms, d)| StreamRecord { name: ds.item_name(i).to_string(), artist: c.item_artist(i as usize), ms, day: day(d) }),
        biggest_week: Peak { when: day(week.1), ms: week.0 },
        biggest_month: Peak { when: best_month.map(|m| month(m.index)).unwrap_or_default(), ms: best_month.map(|m| m.all.ms).unwrap_or(0) },
        biggest_year: Peak { when: best_year.map(|y| y.year.to_string()).unwrap_or_default(), ms: best_year.map(|y| y.all.ms).unwrap_or(0) },
        most_plays_day: count(plays_day),
        most_artists_day: count(x.most_artists_day),
        most_tracks_day: count(x.most_tracks_day),
        artist_days: x.artist_days.iter().map(|(g, d, ms)| ArtistDay { name: c.group(*g), day: day(*d), ms: *ms }).collect(),
        loops: x.loops.iter().map(|(i, plays, d)| LoopRow { name: ds.item_name(*i).to_string(), artist: c.item_artist(*i as usize), plays: *plays, day: day(*d) }).collect(),
        artist_streaks: list(&artist_streaks, o.limit, |g| StreakRow { name: c.group(g), artist: String::new(), days: x.group_run[g as usize].days, from: day(x.group_run[g as usize].from) }),
        track_streaks: list(&track_streaks, o.limit, |i| StreakRow { name: ds.item_name(i).to_string(), artist: c.item_artist(i as usize), days: x.item_run[i as usize].days, from: day(x.item_run[i as usize].from) }),
    }
}

// ---- Make a playlist ----------------------------------------------------------------

/// How many tracks a list holds at most.
const MIX_TRACKS: usize = 100;

#[derive(Serialize)]
pub struct MixTrack {
    pub name: String,
    pub artist: String,
    /// The track's Spotify id (22 letters and digits), when the export has it.
    pub id: Option<String>,
    pub plays: u32,
    pub ms: u64,
}

#[derive(Serialize)]
pub struct Mix {
    /// Which list this is: the page has its title and what it says.
    pub key: &'static str,
    pub tracks: Vec<MixTrack>,
}

#[derive(Serialize)]
pub struct Mixes {
    /// The lists with any track, in a fixed order.
    pub mixes: Vec<Mix>,
}

/// Lists of tracks worth a playlist, from the period and content shown. Music only.
fn mixes(c: &Cx) -> Mixes {
    let (s, ds, x) = (c.s, c.ds, c.x);
    let is_track = |i: usize| ds.items[i].kind == Kind::Track;
    let by_plays = ranked(&s.items, Metric::Plays, is_track);
    let pick = |keep: &dyn Fn(usize) -> bool| -> Vec<u32> { by_plays.iter().copied().filter(|i| keep(*i as usize)).take(MIX_TRACKS).collect() };
    let agg = |i: usize| &s.items[i];

    // One per artist: each artist's most played track, the most played first.
    let mut met = std::collections::HashSet::new();
    let one_each: Vec<u32> = by_plays.iter().copied().filter(|i| agg(*i as usize).plays >= 3 && met.insert(ds.items[*i as usize].group)).take(MIX_TRACKS).collect();
    // Played again and again in a row, the longest loop first; each track once.
    let mut met = std::collections::HashSet::new();
    let loops: Vec<u32> = x.loops.iter().map(|l| l.0).filter(|i| ds.items.get(*i as usize).is_some_and(|it| it.kind == Kind::Track) && met.insert(*i)).collect();
    let mut streaks: Vec<u32> = (0..x.item_run.len() as u32).filter(|i| x.item_run[*i as usize].days >= STREAK_DAYS && is_track(*i as usize)).collect();
    streaks.sort_by_key(|i| (std::cmp::Reverse(x.item_run[*i as usize].days), *i));
    streaks.truncate(MIX_TRACKS);
    // "Lately" and "at the start" only say something over a long period.
    let long = s.last_day - s.first_day >= 365;

    let lists: [(&'static str, Vec<u32>); 9] = [
        // A track only ever skipped is not one that was played.
        ("top", pick(&|i| agg(i).plays >= 1)),
        ("time", ranked(&s.items, Metric::Time, |i| is_track(i) && agg(i).plays >= 1).into_iter().take(MIX_TRACKS).collect()),
        ("oneEach", one_each),
        ("forgotten", pick(&|i| agg(i).plays >= 15 && agg(i).last < s.last_day - 365)),
        ("recent", if long { pick(&|i| agg(i).plays >= 3 && agg(i).first > s.last_day - 90 && !s.item_before[i]) } else { Vec::new() }),
        ("early", if long { pick(&|i| agg(i).plays >= 3 && agg(i).first < s.first_day + 90) } else { Vec::new() }),
        ("neverSkipped", pick(&|i| agg(i).skips == 0 && agg(i).ext >= 20 && agg(i).plays >= 20)),
        ("loops", loops),
        ("streaks", streaks),
    ];
    let track = |i: u32| {
        let it = &ds.items[i as usize];
        MixTrack { name: it.name.clone(), artist: c.item_artist(i as usize), id: it.track_id().map(str::to_string), plays: agg(i as usize).plays, ms: agg(i as usize).ms }
    };
    Mixes { mixes: lists.into_iter().filter(|(_, ids)| !ids.is_empty()).map(|(key, ids)| Mix { key, tracks: ids.into_iter().map(track).collect() }).collect() }
}

// ---- Skips and control --------------------------------------------------------------

#[derive(Serialize)]
pub struct Reason {
    /// Spotify's own word, such as `fwdbtn`.
    pub reason: String,
    pub label: String,
    pub count: u32,
}

#[derive(Serialize)]
pub struct SkippedTrack {
    pub name: String,
    pub artist: String,
    pub skips: u32,
    pub streams: u32,
    pub rate: f64,
}

#[derive(Serialize)]
pub struct KeptTrack {
    pub name: String,
    pub artist: String,
    pub plays: u32,
    pub ms: u64,
}

#[derive(Serialize)]
pub struct SkippedArtist {
    pub name: String,
    pub rate: f64,
    pub skips: u32,
    pub streams: u32,
    pub ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Skips {
    pub streams: u32,
    pub skips: u32,
    pub skip_rate: f64,
    pub done: u32,
    pub done_rate: f64,
    pub under_30s: u32,
    pub under_30s_rate: f64,
    pub back_button: u32,
    pub average_ms: u64,
    pub monthly_skip_rate: Vec<f64>,
    pub hourly_skip_rate: Vec<f64>,
    pub weekday_skip_rate: Vec<f64>,
    pub starts: Vec<Reason>,
    pub ends: Vec<Reason>,
    pub length_histogram: [u32; 10],
    pub most_skipped: List<SkippedTrack>,
    pub never_skipped: List<KeptTrack>,
    pub artists: List<SkippedArtist>,
}

fn reason_label(r: &str) -> &str {
    match r {
        "trackdone" => "previous track ended",
        "clickrow" => "picked a track",
        "fwdbtn" => "forward button",
        "backbtn" => "back button",
        "playbtn" => "play button",
        "appload" => "app opened",
        "remote" => "another device",
        "trackerror" => "playback error",
        "endplay" => "playback stopped",
        "logout" => "logged out",
        "unexpected-exit" => "app closed unexpectedly",
        "unexpected-exit-while-paused" => "app closed while paused",
        "reconnect" => "reconnected",
        "switched-to-audio" => "switched to audio",
        "switched-to-video" => "switched to video",
        other => other,
    }
}

fn reasons(ds: &Dataset, counts: &[u32]) -> Vec<Reason> {
    let mut v: Vec<(usize, u32)> = counts.iter().copied().enumerate().filter(|(_, n)| *n > 0).collect();
    v.sort_by_key(|(i, n)| (std::cmp::Reverse(*n), *i));
    v.truncate(10);
    v.into_iter()
        .map(|(i, count)| {
            let reason = ds.reason(i as u8);
            Reason { reason: reason.to_string(), label: reason_label(reason).to_string(), count }
        })
        .collect()
}

fn skips(c: &Cx) -> Skips {
    let (s, ds, o) = (c.s, c.ds, c.o);
    let t = &s.total;
    let items = |keep: &dyn Fn(&Agg, usize) -> bool, key: &dyn Fn(&Agg) -> u32| {
        let mut v: Vec<u32> = (0..s.items.len() as u32).filter(|i| keep(&s.items[*i as usize], *i as usize)).collect();
        v.sort_by_key(|i| (std::cmp::Reverse(key(&s.items[*i as usize])), *i));
        v
    };
    let most_skipped = items(&|a, i| a.skips >= 3 && ds.items[i].kind == Kind::Track, &|a| a.skips);
    let never_skipped = items(&|a, i| a.skips == 0 && a.ext >= 20 && a.plays >= 20 && ds.items[i].kind == Kind::Track, &|a| a.plays);
    let mut artists: Vec<u32> = (0..s.groups.len() as u32).filter(|g| s.groups[*g as usize].ext >= 100 && ds.groups[*g as usize].kind == Kind::Track).collect();
    artists.sort_by(|a, b| s.groups[*b as usize].skip_rate().total_cmp(&s.groups[*a as usize].skip_rate()).then(a.cmp(b)));

    Skips {
        streams: t.ext,
        skips: t.skips,
        skip_rate: t.skip_rate(),
        done: t.done,
        done_rate: t.done_rate(),
        under_30s: s.under_30s,
        under_30s_rate: ratio(s.under_30s, t.records),
        back_button: ds.reasons.iter().position(|r| r == "backbtn").map(|i| s.reason_start[i]).unwrap_or(0),
        average_ms: t.ms / t.records.max(1) as u64,
        monthly_skip_rate: s.months.iter().map(|m| m.all.skip_rate()).collect(),
        hourly_skip_rate: c.x.hour_ext.iter().map(|h| ratio(h[1], h[0])).collect(),
        weekday_skip_rate: c.x.weekday_ext.iter().map(|d| ratio(d[1], d[0])).collect(),
        starts: reasons(ds, &s.reason_start),
        ends: reasons(ds, &s.reason_end),
        length_histogram: s.length_histogram,
        most_skipped: list(&most_skipped, o.limit, |i| {
            let a = &s.items[i as usize];
            SkippedTrack { name: ds.items[i as usize].name.clone(), artist: c.item_artist(i as usize), skips: a.skips, streams: a.ext, rate: a.skip_rate() }
        }),
        never_skipped: list(&never_skipped, o.limit, |i| {
            let a = &s.items[i as usize];
            KeptTrack { name: ds.items[i as usize].name.clone(), artist: c.item_artist(i as usize), plays: a.plays, ms: a.ms }
        }),
        artists: list(&artists, o.limit, |g| {
            let a = &s.groups[g as usize];
            SkippedArtist { name: c.group(g), rate: a.skip_rate(), skips: a.skips, streams: a.ext, ms: a.ms }
        }),
    }
}

// ---- Shuffle --------------------------------------------------------------------

#[derive(Serialize)]
pub struct SkipSplit {
    pub streams: u32,
    pub skips: u32,
    pub rate: f64,
}

#[derive(Serialize)]
pub struct DeviceRate {
    pub name: &'static str,
    pub rate: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shuffle {
    pub streams: u32,
    pub shuffled: u32,
    pub rate: f64,
    pub on: SkipSplit,
    pub off: SkipSplit,
    pub monthly_rate: Vec<f64>,
    pub yearly_rate: Vec<f64>,
    pub hourly_rate: Vec<f64>,
    pub by_device: Vec<DeviceRate>,
}

fn shuffle(c: &Cx) -> Shuffle {
    let s = c.s;
    let split = |(streams, skips): (u32, u32)| SkipSplit { streams, skips, rate: ratio(skips, streams) };
    Shuffle {
        streams: s.total.ext,
        shuffled: s.total.shuffle,
        rate: s.total.shuffle_rate(),
        on: split(s.skip_shuffle_on),
        off: split(s.skip_shuffle_off),
        monthly_rate: s.months.iter().map(|m| m.all.shuffle_rate()).collect(),
        yearly_rate: s.years.iter().map(|y| y.all.shuffle_rate()).collect(),
        hourly_rate: c.x.hour_ext.iter().map(|h| ratio(h[2], h[0])).collect(),
        by_device: active_families(s).iter().map(|f| DeviceRate { name: f.name(), rate: s.families[f.index()].shuffle_rate() }).collect(),
    }
}

// ---- Devices --------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FamilyRow {
    pub name: &'static str,
    pub ms: u64,
    pub streams: u32,
    pub skip_rate: f64,
    pub shuffle_rate: f64,
    pub first: Option<String>,
    pub last: Option<String>,
    pub yearly_ms: Vec<u64>,
    /// Time on it in each hour of the day (24).
    pub hourly_ms: Vec<u64>,
}

#[derive(Serialize)]
pub struct PlatformRow {
    pub label: String,
    pub family: &'static str,
    pub ms: u64,
    pub streams: u32,
    pub first: Option<String>,
    pub last: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Devices {
    pub total_ms: u64,
    pub families: Vec<FamilyRow>,
    pub platforms: List<PlatformRow>,
}

fn devices(c: &Cx) -> Devices {
    let (s, ds, o) = (c.s, c.ds, c.o);
    let mut ids: Vec<usize> = (0..ds.platforms.len()).filter(|i| s.platforms[*i].records > 0).collect();
    ids.sort_by_key(|i| (std::cmp::Reverse(s.platforms[*i].ms), *i));
    Devices {
        total_ms: s.total.ms,
        families: active_families(s)
            .iter()
            .map(|f| {
                let a = &s.families[f.index()];
                FamilyRow {
                    name: f.name(),
                    ms: a.ms,
                    streams: a.records,
                    skip_rate: a.skip_rate(),
                    shuffle_rate: a.shuffle_rate(),
                    first: date(a.first),
                    last: date(a.last),
                    yearly_ms: c.yearly(|y| y.family_ms[f.index()]),
                    hourly_ms: c.x.hour_family_ms.iter().map(|h| h[f.index()]).collect(),
                }
            })
            .collect(),
        platforms: list(&ids, o.limit, |i| {
            let a = &s.platforms[i];
            PlatformRow { label: ds.platforms[i].label.clone(), family: ds.platforms[i].family.name(), ms: a.ms, streams: a.records, first: date(a.first), last: date(a.last) }
        }),
    }
}

// ---- Countries ------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CountryRow {
    pub code: String,
    pub name: String,
    pub ms: u64,
    pub streams: u32,
    pub days: u32,
    pub first: Option<String>,
    pub last: Option<String>,
    pub top_artist: Option<String>,
}

#[derive(Serialize)]
pub struct Stay {
    pub from: String,
    pub to: String,
    pub days: u32,
    pub code: String,
    pub name: String,
    pub ms: u64,
    pub streams: u32,
}

#[derive(Serialize)]
pub struct Countries {
    pub count: usize,
    pub top: Option<Named>,
    pub moves: usize,
    pub rows: Vec<CountryRow>,
    pub stays: List<Stay>,
}

fn countries_view(c: &Cx) -> Countries {
    let (s, ds, o) = (c.s, c.ds, c.o);
    let mut ids: Vec<usize> = (0..ds.countries.len()).filter(|i| s.countries[*i].records > 0).collect();
    ids.sort_by_key(|i| (std::cmp::Reverse(s.countries[*i].ms), *i));
    // Newest stay first.
    let stays: Vec<usize> = (0..s.trips.len()).rev().collect();
    Countries {
        count: ids.len(),
        top: ids.first().map(|i| Named { name: countries::name(&ds.countries[*i]), ms: s.countries[*i].ms }),
        moves: s.trips.len().saturating_sub(1),
        rows: ids
            .iter()
            .map(|&i| {
                let a = &s.countries[i];
                CountryRow {
                    code: ds.countries[i].clone(),
                    name: countries::name(&ds.countries[i]),
                    ms: a.ms,
                    streams: a.records,
                    days: s.country_days[i],
                    first: date(a.first),
                    last: date(a.last),
                    top_artist: s.country_top_group[i].map(|(g, _)| c.group(g)),
                }
            })
            .collect(),
        stays: list(&stays, o.limit, |i| {
            let t = &s.trips[i];
            let code = ds.countries.get(t.country as usize).cloned().unwrap_or_default();
            Stay { from: day(t.from), to: day(t.to), days: (t.to - t.from + 1).max(1) as u32, name: countries::name(&code), code, ms: t.ms, streams: t.records }
        }),
    }
}

// ---- Offline and private ------------------------------------------------------------

#[derive(Serialize)]
pub struct Span {
    pub ms: u64,
    pub streams: u32,
    pub first: Option<String>,
    pub last: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfflinePrivate {
    pub total_ms: u64,
    pub offline: Span,
    pub private: Span,
    pub yearly_offline_ms: Vec<u64>,
    pub yearly_private_ms: Vec<u64>,
}

fn offline_private(c: &Cx) -> OfflinePrivate {
    let s = c.s;
    let span = |a: &Agg| Span { ms: a.ms, streams: a.records, first: date(a.first), last: date(a.last) };
    OfflinePrivate {
        total_ms: s.total.ms,
        offline: span(&s.offline),
        private: span(&s.private),
        yearly_offline_ms: c.yearly(|y| y.offline_ms),
        yearly_private_ms: c.yearly(|y| y.private_ms),
    }
}

// ---- Library and playlists ----------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistRow {
    pub index: usize,
    pub name: String,
    pub tracks: u32,
    pub played: u32,
    pub artists: u32,
    pub ms: u64,
    pub plays: u32,
    pub last_modified: String,
    pub followers: u32,
    /// Tracks added and removed over time, from its change history.
    pub added: u32,
    pub removed: u32,
}

#[derive(Serialize)]
pub struct PlaylistTrack {
    pub name: String,
    pub artist: String,
    pub album: String,
    pub added: String,
    pub ms: u64,
    pub plays: u32,
    /// The last day it was played (UTC), over the whole history.
    pub last: Option<String>,
}

#[derive(Serialize)]
pub struct NameCount {
    pub name: String,
    pub tracks: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistDetail {
    pub index: usize,
    pub name: String,
    pub description: String,
    pub never_played: usize,
    /// The artists with the most tracks in it, at most ten.
    pub artists: Vec<NameCount>,
    /// Tracks added per year, oldest first. Empty when the export gives no dates.
    pub added_years: Vec<NameCount>,
    pub tracks: List<PlaylistTrack>,
}

#[derive(Serialize)]
pub struct SharedTrack {
    pub name: String,
    pub artist: String,
    pub playlists: usize,
    /// The first five of them.
    pub names: Vec<String>,
}

#[derive(Serialize)]
pub struct Overlap {
    pub a: String,
    pub b: String,
    pub shared: u32,
    /// Of the smaller playlist's tracks.
    pub share: f64,
}

#[derive(Serialize)]
pub struct Added {
    pub months: Vec<String>,
    pub tracks: Vec<u32>,
}

/// Tracks added to and removed from playlists, one of each per month. Empty
/// when the export has no change history.
#[derive(Serialize)]
pub struct Changes {
    pub months: Vec<String>,
    pub added: Vec<u32>,
    pub removed: Vec<u32>,
}

#[derive(Serialize)]
pub struct PlaylistArtist {
    pub name: String,
    pub tracks: u32,
    pub playlists: u32,
}

#[derive(Serialize)]
pub struct UnsavedTrack {
    pub name: String,
    pub artist: String,
    pub ms: u64,
    pub plays: u32,
}

#[derive(Serialize)]
pub struct SavedTrack {
    pub name: String,
    pub artist: String,
    pub album: String,
    pub ms: u64,
    pub plays: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub playlist_count: usize,
    pub playlist_tracks: usize,
    pub saved_tracks: usize,
    pub saved_played: u32,
    pub saved_never_played: usize,
    pub saved_ms: u64,
    pub saved_albums: usize,
    pub followed_artists: usize,
    pub saved_shows: usize,
    pub hidden_tracks: u32,
    pub hidden_artists: u32,
    pub playlists: List<PlaylistRow>,
    pub selected: Option<PlaylistDetail>,
    pub saved: List<SavedTrack>,
    pub shared: List<SharedTrack>,
    pub overlaps: Vec<Overlap>,
    pub added: Added,
    pub changes: Changes,
    /// Whether any playlist, listed here or not, has a follower.
    pub has_followers: bool,
    pub playlist_artists: List<PlaylistArtist>,
    pub unsaved: List<UnsavedTrack>,
}

fn playlist_detail(c: &Cx, lib: &LibraryStats, index: usize) -> Option<PlaylistDetail> {
    let (p, stats) = (c.ds.playlists.get(index)?, lib.playlist_track_stats.get(index)?);
    let mut artists: std::collections::HashMap<&str, u32> = std::collections::HashMap::new();
    let mut years: std::collections::BTreeMap<&str, u32> = std::collections::BTreeMap::new();
    for t in &p.tracks {
        if !t.artist.is_empty() {
            *artists.entry(t.artist.as_str()).or_default() += 1;
        }
        if let Some(y) = t.added.get(..4).filter(|y| y.bytes().all(|b| b.is_ascii_digit())) {
            *years.entry(y).or_default() += 1;
        }
    }
    let mut artists: Vec<(&str, u32)> = artists.into_iter().collect();
    artists.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    Some(PlaylistDetail {
        index,
        name: p.name.clone(),
        description: p.description.clone(),
        never_played: stats.iter().filter(|st| st.0 == 0).count(),
        artists: artists.into_iter().take(10).map(|(name, tracks)| NameCount { name: name.to_string(), tracks }).collect(),
        added_years: years.into_iter().map(|(y, tracks)| NameCount { name: y.to_string(), tracks }).collect(),
        tracks: List {
            total: p.tracks.len(),
            rows: p.tracks.iter().zip(stats).take(c.o.limit).map(|(t, st)| PlaylistTrack { name: t.name.clone(), artist: t.artist.clone(), album: t.album.clone(), added: t.added.clone(), ms: st.0, plays: st.1, last: date(st.2) }).collect(),
        },
    })
}

fn library(c: &Cx, lib: &LibraryStats) -> Library {
    let (ds, o) = (c.ds, c.o);
    let l = &ds.library;
    let all: Vec<usize> = (0..ds.playlists.len()).collect();
    let mut saved: Vec<usize> = (0..l.tracks.len()).collect();
    saved.sort_by_key(|i| (std::cmp::Reverse(lib.saved_track_stats[*i].0), *i));
    Library {
        playlist_count: ds.playlists.len(),
        playlist_tracks: ds.playlists.iter().map(|p| p.tracks.len()).sum(),
        saved_tracks: l.tracks.len(),
        saved_played: lib.saved_played,
        saved_never_played: lib.saved_never_played.len(),
        saved_ms: lib.saved_ms,
        saved_albums: l.albums.len(),
        followed_artists: l.artists.len(),
        saved_shows: l.shows.len(),
        hidden_tracks: l.banned_tracks,
        hidden_artists: l.banned_artists,
        playlists: list(&all, o.limit, |i| {
            let (p, st) = (&ds.playlists[i], &lib.playlists[i]);
            PlaylistRow {
                index: i,
                name: p.name.clone(),
                tracks: st.tracks,
                played: st.played,
                artists: st.artists,
                ms: st.ms,
                plays: st.plays,
                last_modified: p.last_modified.clone(),
                followers: p.followers,
                added: p.changes.iter().fold(0, |n, c| n.saturating_add(c.added)),
                removed: p.changes.iter().fold(0, |n, c| n.saturating_add(c.removed)),
            }
        }),
        selected: o.playlist.and_then(|i| playlist_detail(c, lib, i)),
        saved: list(&saved, o.limit, |i| {
            let (t, st) = (&l.tracks[i], lib.saved_track_stats[i]);
            SavedTrack { name: t.name.clone(), artist: t.artist.clone(), album: t.album.clone(), ms: st.0, plays: st.1 }
        }),
        shared: List {
            total: lib.shared.len(),
            rows: lib.shared.iter().take(o.limit).map(|(artist, name, lists)| SharedTrack { name: name.clone(), artist: artist.clone(), playlists: lists.len(), names: lists.iter().take(5).map(|i| ds.playlists[*i as usize].name.clone()).collect() }).collect(),
        },
        overlaps: lib.overlaps.iter().map(|(a, b, shared)| {
            let smaller = lib.playlists[*a as usize].tracks.min(lib.playlists[*b as usize].tracks);
            Overlap { a: ds.playlists[*a as usize].name.clone(), b: ds.playlists[*b as usize].name.clone(), shared: *shared, share: ratio(*shared, smaller).min(1.0) }
        }).collect(),
        added: Added { months: (0..lib.added_per_month.len() as i32).map(|i| month(lib.added_first_month + i)).collect(), tracks: lib.added_per_month.clone() },
        has_followers: ds.playlists.iter().any(|p| p.followers > 0),
        changes: Changes {
            months: (0..lib.changes_per_month.len() as i32).map(|i| month(lib.changes_first_month + i)).collect(),
            added: lib.changes_per_month.iter().map(|c| c.0).collect(),
            removed: lib.changes_per_month.iter().map(|c| c.1).collect(),
        },
        playlist_artists: List { total: lib.playlist_artists.len(), rows: lib.playlist_artists.iter().take(o.limit).map(|(name, tracks, playlists)| PlaylistArtist { name: name.clone(), tracks: *tracks, playlists: *playlists }).collect() },
        unsaved: List { total: lib.unsaved.len(), rows: lib.unsaved.iter().take(o.limit).map(|(i, ms, plays)| UnsavedTrack { name: ds.item_name(*i).to_string(), artist: c.item_artist(*i as usize), ms: *ms, plays: *plays }).collect() },
    }
}

// ---- Your data ------------------------------------------------------------------

#[derive(Serialize)]
pub struct FileRow {
    pub name: String,
    pub bytes: u64,
    pub records: u32,
    /// `read`, `ignored` or `rejected`.
    pub status: &'static str,
    pub detail: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Data {
    /// `extended`, `account` or `both`.
    pub kind: &'static str,
    pub streams: usize,
    pub extended_records: u32,
    pub account_records: u32,
    pub files_read: usize,
    pub files_ignored: usize,
    pub files_rejected: usize,
    pub entries_total: u32,
    pub duplicates_removed: u32,
    pub overlap_dropped: u32,
    pub bad_records: u32,
    /// Streams left out because the most the app keeps was reached.
    pub over_limit: u32,
    /// Playlists left out because another export opened with this one has the
    /// same one, changed more recently.
    pub playlists_merged: u32,
    /// Library files and listener-segment files read beyond the first of each,
    /// when several exports were opened together: the last one read is the one
    /// shown.
    pub libraries_replaced: usize,
    pub segments_replaced: usize,
    pub zero_ms: u32,
    pub no_content: u32,
    pub files: Vec<FileRow>,
}

pub fn export_kind(ds: &Dataset) -> &'static str {
    match (ds.has_extended, ds.has_account) {
        (true, true) => "both",
        (true, false) => "extended",
        _ => "account",
    }
}

/// (read, ignored, rejected)
pub fn file_counts(ds: &Dataset) -> (usize, usize, usize) {
    let count = |f: fn(&FileStatus) -> bool| ds.report.files.iter().filter(|x| f(&x.status)).count();
    (count(|s| matches!(s, FileStatus::Read(_))), count(|s| matches!(s, FileStatus::Ignored(_))), count(|s| matches!(s, FileStatus::Rejected(_))))
}

fn data(ds: &Dataset) -> Data {
    let r = &ds.report;
    let (files_read, files_ignored, files_rejected) = file_counts(ds);
    // Files read as this kind, whole or in part.
    let read_as = |kind: &str| r.files.iter().filter(|f| matches!(&f.status, FileStatus::Read(label) if label.split(',').next() == Some(kind))).count();
    Data {
        kind: export_kind(ds),
        streams: ds.plays.len(),
        extended_records: r.extended_records,
        account_records: r.account_records,
        files_read,
        files_ignored,
        files_rejected,
        entries_total: r.entries_total,
        duplicates_removed: r.duplicates_removed,
        overlap_dropped: r.account_overlap_dropped,
        bad_records: r.bad_records,
        over_limit: r.over_limit,
        playlists_merged: r.playlists_merged,
        libraries_replaced: read_as("library").saturating_sub(1),
        segments_replaced: read_as("listener segments").saturating_sub(1),
        zero_ms: r.zero_ms,
        no_content: r.no_content,
        files: r
            .files
            .iter()
            .map(|f| {
                let (status, detail) = match &f.status {
                    FileStatus::Read(l) => ("read", l.to_string()),
                    FileStatus::Ignored(l) => ("ignored", l.to_string()),
                    FileStatus::Rejected(why) => ("rejected", why.clone()),
                };
                FileRow { name: f.name.clone(), bytes: f.bytes, records: f.records, status, detail }
            })
            .collect(),
    }
}

pub fn content_name(c: Content) -> &'static str {
    match c {
        Content::All => "all",
        Content::Music => "music",
        Content::Podcasts => "podcasts",
        Content::Audiobooks => "audiobooks",
    }
}

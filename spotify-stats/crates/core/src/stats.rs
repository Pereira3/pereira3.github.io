//! Every statistic, computed in one pass over the filtered plays.
//!
//! Conventions: "time" counts every millisecond played; a "play" is a stream
//! of at least 30 seconds (Spotify's own definition); days, hours and months
//! are in the time zone of the filter and refer to when a stream started.

use std::collections::HashMap;

/// A time zone, by its IANA name: `Tz::get("Europe/Lisbon")`, or `Tz::UTC`.
pub use jiff::tz::TimeZone as Tz;

use crate::model::{flag, Dataset, Kind, Play, NONE, NONE16};
use crate::platform::Family;

pub const PLAY_MS: u32 = 30_000;
pub const SESSION_GAP_S: i64 = 30 * 60;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Content {
    All,
    Music,
    Podcasts,
    Audiobooks,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Filter {
    pub tz: Tz,
    /// Local days since 1970-01-01, inclusive.
    pub from_day: i32,
    pub to_day: i32,
    pub content: Content,
    pub include_private: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct Agg {
    pub ms: u64,
    /// Streams of at least 30 seconds.
    pub plays: u32,
    /// All records.
    pub records: u32,
    /// Records from the extended history (the base for skip and completion rates).
    pub ext: u32,
    pub skips: u32,
    pub done: u32,
    pub shuffle: u32,
    pub first: i32,
    pub last: i32,
}

impl Default for Agg {
    fn default() -> Self {
        Agg { ms: 0, plays: 0, records: 0, ext: 0, skips: 0, done: 0, shuffle: 0, first: i32::MAX, last: i32::MIN }
    }
}

impl Agg {
    #[inline]
    fn add(&mut self, p: &Play, day: i32, done: bool) {
        self.ms += p.ms as u64;
        self.records += 1;
        if p.ms >= PLAY_MS {
            self.plays += 1;
        }
        if p.has(flag::EXTENDED) {
            self.ext += 1;
            if p.has(flag::SKIPPED) {
                self.skips += 1;
            }
            if done {
                self.done += 1;
            }
            if p.has(flag::SHUFFLE) {
                self.shuffle += 1;
            }
        }
        self.first = self.first.min(day);
        self.last = self.last.max(day);
    }
    pub fn hours(&self) -> f64 {
        self.ms as f64 / 3_600_000.0
    }
    pub fn skip_rate(&self) -> f64 {
        ratio(self.skips, self.ext)
    }
    pub fn done_rate(&self) -> f64 {
        ratio(self.done, self.ext)
    }
    pub fn shuffle_rate(&self) -> f64 {
        ratio(self.shuffle, self.ext)
    }
}

pub fn ratio(a: u32, b: u32) -> f64 {
    if b == 0 {
        0.0
    } else {
        a as f64 / b as f64
    }
}

#[derive(Clone, Debug, Default)]
pub struct YearStats {
    pub year: i32,
    pub all: Agg,
    pub music_ms: u64,
    pub podcast_ms: u64,
    pub audiobook_ms: u64,
    pub offline_ms: u64,
    pub private_ms: u64,
    pub hours: [u64; 24],
    pub family_ms: [u64; 12],
    pub active_days: u32,
    pub new_groups: u32,
    pub top_group: Option<(u32, u64)>,
    pub top_item: Option<(u32, u64)>,
    pub top_album: Option<(u32, u64)>,
}

#[derive(Clone, Debug, Default)]
pub struct MonthStats {
    /// year * 12 + month0
    pub index: i32,
    pub all: Agg,
    pub new_groups: u32,
}

#[derive(Clone, Debug, Default)]
pub struct Sessions {
    pub count: u32,
    pub median_ms: u64,
    pub mean_ms: u64,
    /// Local Unix seconds of the start, listening time, plays.
    pub longest: Option<(i64, u64, u32)>,
    /// <15 min, 15-30, 30-60, 1-2 h, 2-4 h, 4 h+
    pub histogram: [u32; 6],
}

#[derive(Clone, Debug)]
pub struct Trip {
    pub country: u16,
    pub from: i32,
    pub to: i32,
    pub ms: u64,
    pub records: u32,
}

#[derive(Clone, Debug, Default)]
pub struct Streaks {
    pub active_days: u32,
    /// (length in days, first day)
    pub longest: (u32, i32),
    pub current: u32,
    pub longest_gap: (u32, i32),
}

#[derive(Default)]
pub struct Stats {
    pub empty: bool,
    pub first_day: i32,
    pub last_day: i32,
    pub total: Agg,
    pub music: Agg,
    pub podcasts: Agg,
    pub audiobooks: Agg,
    pub video: Agg,
    pub offline: Agg,
    pub private: Agg,
    pub under_30s: u32,

    /// One entry per day from `first_day` to `last_day`.
    pub daily_ms: Vec<u64>,
    pub daily_plays: Vec<u32>,
    pub streaks: Streaks,
    pub sessions: Sessions,

    /// Indexed like the dataset tables.
    pub groups: Vec<Agg>,
    pub group_items: Vec<u32>,
    pub group_years: Vec<u64>,
    pub items: Vec<Agg>,
    /// Heard before the period began, under the same content and private
    /// choices: such a track or artist is not new in the period.
    pub item_before: Vec<bool>,
    pub group_before: Vec<bool>,
    /// Most plays of one item in a single day: (plays, day).
    pub item_best_day: Vec<(u16, i32)>,
    pub albums: Vec<Agg>,
    pub platforms: Vec<Agg>,
    pub countries: Vec<Agg>,
    pub country_days: Vec<u32>,
    pub country_top_group: Vec<Option<(u32, u64)>>,
    pub families: [Agg; 12],

    pub distinct_items: u32,
    pub distinct_artists: u32,
    pub distinct_albums: u32,
    pub distinct_shows: u32,

    pub hour_weekday: [[u64; 24]; 7],
    pub month_of_year: [u64; 12],
    pub top_group_by_hour: [Option<(u32, u64)>; 24],
    pub top_group_by_weekday: [Option<(u32, u64)>; 7],
    pub top_group_by_month: [Option<(u32, u64)>; 12],

    pub years: Vec<YearStats>,
    pub months: Vec<MonthStats>,
    /// (year, group) to milliseconds, for artist-over-the-years charts.
    pub year_group_ms: HashMap<(i32, u32), u64>,

    pub reason_start: Vec<u32>,
    pub reason_end: Vec<u32>,
    /// 0, <5 s, 5-30 s, 30-60 s, 1-2, 2-3, 3-4, 4-5, 5-10, 10 min+
    pub length_histogram: [u32; 10],
    /// (extended records, skips) with shuffle on and off.
    pub skip_shuffle_on: (u32, u32),
    pub skip_shuffle_off: (u32, u32),
    pub trips: Vec<Trip>,
    pub extended_records: u32,
}

// ---- Calendar helpers ---------------------------------------------------------

pub fn days_from_civil(y: i32, m: u32, d: u32) -> i32 {
    let (y, m, d) = (y as i64, m as i64, d as i64);
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    (era * 146_097 + doe - 719_468) as i32
}

/// (year, month 1-12, day 1-31)
pub fn civil_from_days(z: i32) -> (i32, u32, u32) {
    let z = z as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    (y as i32, m as u32, d as u32)
}

/// Monday = 0.
pub fn weekday(day: i32) -> usize {
    (day + 3).rem_euclid(7) as usize
}

/// Converts UTC seconds to local seconds, remembering the last offset.
pub struct LocalClock {
    tz: Tz,
    bucket: i64,
    offset: i64,
}

impl LocalClock {
    pub fn new(tz: Tz) -> Self {
        LocalClock { tz, bucket: i64::MIN, offset: 0 }
    }
    #[inline]
    pub fn local(&mut self, ts: i64) -> i64 {
        let bucket = ts.div_euclid(900);
        if bucket != self.bucket {
            self.bucket = bucket;
            self.offset = jiff::Timestamp::from_second(ts).map(|t| self.tz.to_offset(t).seconds() as i64).unwrap_or(0);
        }
        ts + self.offset
    }
    pub fn day(&mut self, ts: i64) -> i32 {
        self.local(ts).div_euclid(86_400) as i32
    }
}

/// First and last local day with any play.
pub fn day_range(ds: &Dataset, tz: Tz) -> (i32, i32) {
    let mut c = LocalClock::new(tz);
    // Plays are sorted by when they ended but counted on the day they started,
    // so the first and last of the list are not always the earliest and latest
    // start: every play is looked at.
    let (mut lo, mut hi) = (i64::MAX, i64::MIN);
    for p in &ds.plays {
        lo = lo.min(p.start());
        hi = hi.max(p.start());
    }
    if lo > hi {
        return (0, 0);
    }
    (c.day(lo), c.day(hi))
}

/// Whether a play is of the content the filter asks for. Its day is checked
/// apart, since that needs the clock.
pub fn keeps(p: &Play, f: &Filter) -> bool {
    let content = match f.content {
        Content::All => true,
        Content::Music => p.kind == Kind::Track,
        Content::Podcasts => p.kind == Kind::Episode,
        Content::Audiobooks => p.kind == Kind::Audiobook,
    };
    content && (f.include_private || !p.has(flag::INCOGNITO))
}

fn bump(slot: &mut Option<(u32, u64)>, id: u32, ms: u64) {
    // Ties go to the lower id, so the answer doesn't depend on a map's order.
    if slot.is_none_or(|(best_id, best)| ms > best || (ms == best && id < best_id)) {
        *slot = Some((id, ms));
    }
}

// ---- The pass -------------------------------------------------------------------

pub fn compute(ds: &Dataset, f: &Filter) -> Stats {
    let mut s = Stats {
        groups: vec![Agg::default(); ds.groups.len()],
        group_items: vec![0; ds.groups.len()],
        group_years: vec![0; ds.groups.len()],
        items: vec![Agg::default(); ds.items.len()],
        item_before: vec![false; ds.items.len()],
        group_before: vec![false; ds.groups.len()],
        item_best_day: vec![(0, 0); ds.items.len()],
        albums: vec![Agg::default(); ds.albums.len()],
        platforms: vec![Agg::default(); ds.platforms.len()],
        countries: vec![Agg::default(); ds.countries.len()],
        country_days: vec![0; ds.countries.len()],
        country_top_group: vec![None; ds.countries.len()],
        reason_start: vec![0; ds.reasons.len()],
        reason_end: vec![0; ds.reasons.len()],
        first_day: i32::MAX,
        last_day: i32::MIN,
        ..Default::default()
    };
    let trackdone = ds.reasons.iter().position(|r| r == "trackdone").map(|i| i as u8);

    let mut clock = LocalClock::new(f.tz.clone());
    let mut day_ms: HashMap<i32, (u64, u32)> = HashMap::new();
    let mut year_map: HashMap<i32, YearStats> = HashMap::new();
    let mut month_map: HashMap<i32, MonthStats> = HashMap::new();
    let mut year_item: HashMap<(i32, u32), u64> = HashMap::new();
    let mut year_album: HashMap<(i32, u32), u64> = HashMap::new();
    let mut hour_group: HashMap<(u8, u32), u64> = HashMap::new();
    let mut wd_group: HashMap<(u8, u32), u64> = HashMap::new();
    let mut month_group: HashMap<(u8, u32), u64> = HashMap::new();
    let mut country_group: HashMap<(u16, u32), u64> = HashMap::new();
    let mut item_day: Vec<(i32, u16)> = vec![(i32::MIN, 0); ds.items.len()];
    let mut country_last_day: Vec<i32> = vec![i32::MIN; ds.countries.len()];

    // Sessions.
    let mut session_lengths: Vec<u64> = Vec::new();
    let mut cur: Option<(i64, i64, u64, u32)> = None; // (local start, last end utc, ms, plays)
    let close = |c: Option<(i64, i64, u64, u32)>, s: &mut Stats, lens: &mut Vec<u64>| {
        if let Some((start, _, ms, plays)) = c {
            if ms == 0 {
                return;
            }
            lens.push(ms);
            if s.sessions.longest.is_none_or(|(_, best, _)| ms > best) {
                s.sessions.longest = Some((start, ms, plays));
            }
            let min = ms / 60_000;
            let b = match min {
                0..=14 => 0,
                15..=29 => 1,
                30..=59 => 2,
                60..=119 => 3,
                120..=239 => 4,
                _ => 5,
            };
            s.sessions.histogram[b] += 1;
        }
    };

    for p in &ds.plays {
        match f.content {
            Content::All => {}
            Content::Music if p.kind == Kind::Track => {}
            Content::Podcasts if p.kind == Kind::Episode => {}
            Content::Audiobooks if p.kind == Kind::Audiobook => {}
            _ => continue,
        }
        if !f.include_private && p.has(flag::INCOGNITO) {
            continue;
        }
        let start = p.start();
        let local = clock.local(start);
        let day = local.div_euclid(86_400) as i32;
        if day < f.from_day {
            if let Some(it) = ds.items.get(p.item as usize) {
                s.item_before[p.item as usize] = true;
                if let Some(slot) = s.group_before.get_mut(it.group as usize) {
                    *slot = true;
                }
            }
            continue;
        }
        if day > f.to_day {
            continue;
        }
        let hour = (local.rem_euclid(86_400) / 3600) as usize;
        let (year, month, _) = civil_from_days(day);
        let month0 = (month - 1) as usize;
        let wd = weekday(day);
        let ext = p.has(flag::EXTENDED);
        let done = ext && Some(p.reason_end) == trackdone;
        let ms = p.ms as u64;

        s.first_day = s.first_day.min(day);
        s.last_day = s.last_day.max(day);
        s.total.add(p, day, done);
        match p.kind {
            Kind::Track => s.music.add(p, day, done),
            Kind::Episode => s.podcasts.add(p, day, done),
            Kind::Audiobook => s.audiobooks.add(p, day, done),
            Kind::Unknown => {}
        }
        if p.has(flag::VIDEO) {
            s.video.add(p, day, done);
        }
        if p.has(flag::OFFLINE) {
            s.offline.add(p, day, done);
        }
        if p.has(flag::INCOGNITO) {
            s.private.add(p, day, done);
        }
        if p.ms < PLAY_MS {
            s.under_30s += 1;
        }
        let d = day_ms.entry(day).or_default();
        d.0 += ms;
        d.1 += (p.ms >= PLAY_MS) as u32;

        s.hour_weekday[wd][hour] += ms;
        s.month_of_year[month0] += ms;

        let y = year_map.entry(year).or_insert_with(|| YearStats { year, ..Default::default() });
        y.all.add(p, day, done);
        y.hours[hour] += ms;
        match p.kind {
            Kind::Track => y.music_ms += ms,
            Kind::Episode => y.podcast_ms += ms,
            Kind::Audiobook => y.audiobook_ms += ms,
            Kind::Unknown => {}
        }
        if p.has(flag::OFFLINE) {
            y.offline_ms += ms;
        }
        if p.has(flag::INCOGNITO) {
            y.private_ms += ms;
        }
        let mi = year * 12 + month0 as i32;
        let m = month_map.entry(mi).or_insert_with(|| MonthStats { index: mi, ..Default::default() });
        m.all.add(p, day, done);

        if p.item != NONE {
            let it = p.item as usize;
            s.items[it].add(p, day, done);
            if p.ms >= PLAY_MS {
                let e = &mut item_day[it];
                if e.0 != day {
                    *e = (day, 0);
                }
                e.1 = e.1.saturating_add(1);
                if e.1 > s.item_best_day[it].0 {
                    s.item_best_day[it] = (e.1, day);
                }
            }
            *year_item.entry((year, p.item)).or_default() += ms;
            let g = ds.items[it].group;
            if g != NONE {
                s.groups[g as usize].add(p, day, done);
                s.group_years[g as usize] |= 1u64 << (year - 2006).clamp(0, 63);
                *s.year_group_ms.entry((year, g)).or_default() += ms;
                if p.kind == Kind::Track {
                    *hour_group.entry((hour as u8, g)).or_default() += ms;
                    *wd_group.entry((wd as u8, g)).or_default() += ms;
                    *month_group.entry((month0 as u8, g)).or_default() += ms;
                    if p.country != NONE16 {
                        *country_group.entry((p.country, g)).or_default() += ms;
                    }
                }
            }
        }
        if p.album != NONE {
            s.albums[p.album as usize].add(p, day, done);
            *year_album.entry((year, p.album)).or_default() += ms;
        }

        if ext {
            s.extended_records += 1;
            s.reason_start[p.reason_start as usize] += 1;
            s.reason_end[p.reason_end as usize] += 1;
            let slot = if p.has(flag::SHUFFLE) { &mut s.skip_shuffle_on } else { &mut s.skip_shuffle_off };
            slot.0 += 1;
            slot.1 += p.has(flag::SKIPPED) as u32;
            if p.platform != NONE16 {
                let pl = &ds.platforms[p.platform as usize];
                s.platforms[p.platform as usize].add(p, day, done);
                s.families[pl.family.index()].add(p, day, done);
                y.family_ms[pl.family.index()] += ms;
            }
            if p.country != NONE16 {
                let c = p.country as usize;
                s.countries[c].add(p, day, done);
                if country_last_day[c] != day {
                    country_last_day[c] = day;
                    s.country_days[c] += 1;
                }
                match s.trips.last_mut() {
                    Some(t) if t.country == p.country => {
                        t.to = day;
                        t.ms += ms;
                        t.records += 1;
                    }
                    _ => s.trips.push(Trip { country: p.country, from: day, to: day, ms, records: 1 }),
                }
            }
        }
        let b = match p.ms {
            0 => 0,
            1..=4_999 => 1,
            5_000..=29_999 => 2,
            30_000..=59_999 => 3,
            60_000..=119_999 => 4,
            120_000..=179_999 => 5,
            180_000..=239_999 => 6,
            240_000..=299_999 => 7,
            300_000..=599_999 => 8,
            _ => 9,
        };
        s.length_histogram[b] += 1;

        // Sessions: a gap of more than 30 minutes starts a new one.
        match &mut cur {
            Some(c) if start - c.1 <= SESSION_GAP_S => {
                c.1 = c.1.max(p.ts);
                c.2 += ms;
                c.3 += (p.ms >= PLAY_MS) as u32;
            }
            _ => {
                close(cur.take(), &mut s, &mut session_lengths);
                cur = Some((local, p.ts, ms, (p.ms >= PLAY_MS) as u32));
            }
        }
    }
    close(cur.take(), &mut s, &mut session_lengths);

    if s.total.records == 0 {
        s.empty = true;
        s.first_day = f.from_day;
        s.last_day = f.from_day;
        return s;
    }

    // Sessions summary.
    session_lengths.sort_unstable();
    s.sessions.count = session_lengths.len() as u32;
    if !session_lengths.is_empty() {
        s.sessions.median_ms = session_lengths[session_lengths.len() / 2];
        s.sessions.mean_ms = session_lengths.iter().sum::<u64>() / session_lengths.len() as u64;
    }

    // Dense days and streaks.
    let n = (s.last_day - s.first_day + 1) as usize;
    s.daily_ms = vec![0; n];
    s.daily_plays = vec![0; n];
    for (day, (ms, plays)) in &day_ms {
        let i = (day - s.first_day) as usize;
        s.daily_ms[i] = *ms;
        s.daily_plays[i] = *plays;
    }
    let (mut run, mut gap) = (0u32, 0u32);
    for (i, ms) in s.daily_ms.iter().enumerate() {
        let day = s.first_day + i as i32;
        if *ms > 0 {
            s.streaks.active_days += 1;
            run += 1;
            gap = 0;
            if run > s.streaks.longest.0 {
                s.streaks.longest = (run, day - run as i32 + 1);
            }
        } else {
            gap += 1;
            run = 0;
            if gap > s.streaks.longest_gap.0 {
                s.streaks.longest_gap = (gap, day - gap as i32 + 1);
            }
        }
    }
    s.streaks.current = run;

    // Distinct counts and first appearances.
    for (i, a) in s.items.iter().enumerate() {
        if a.records == 0 {
            continue;
        }
        let item = &ds.items[i];
        if item.kind == Kind::Track {
            s.distinct_items += 1;
        }
        if item.group != NONE {
            s.group_items[item.group as usize] += 1;
        }
    }
    for (g, a) in s.groups.iter().enumerate() {
        if a.records == 0 {
            continue;
        }
        match ds.groups[g].kind {
            Kind::Track => s.distinct_artists += 1,
            Kind::Episode => s.distinct_shows += 1,
            _ => {}
        }
        if s.group_before[g] {
            continue;
        }
        let (y, m, _) = civil_from_days(a.first);
        // The month's count is of artists and shows, unless the filter asks for
        // something else.
        if matches!(ds.groups[g].kind, Kind::Track | Kind::Episode) || f.content != Content::All {
            if let Some(mm) = month_map.get_mut(&(y * 12 + m as i32 - 1)) {
                mm.new_groups += 1;
            }
        }
        // A year's new artists are artists, unless the filter asks for
        // podcasts or audiobooks.
        if ds.groups[g].kind == Kind::Track || f.content != Content::All {
            if let Some(yy) = year_map.get_mut(&y) {
                yy.new_groups += 1;
            }
        }
    }
    s.distinct_albums = s.albums.iter().filter(|a| a.records > 0).count() as u32;

    // Tops per bucket.
    for ((y, g), ms) in &s.year_group_ms {
        if ds.groups[*g as usize].kind == Kind::Track || f.content != Content::All {
            if let Some(yy) = year_map.get_mut(y) {
                bump(&mut yy.top_group, *g, *ms);
            }
        }
    }
    for ((y, i), ms) in &year_item {
        if ds.items[*i as usize].kind == Kind::Track || f.content != Content::All {
            if let Some(yy) = year_map.get_mut(y) {
                bump(&mut yy.top_item, *i, *ms);
            }
        }
    }
    for ((y, a), ms) in &year_album {
        if let Some(yy) = year_map.get_mut(y) {
            bump(&mut yy.top_album, *a, *ms);
        }
    }
    for ((h, g), ms) in &hour_group {
        bump(&mut s.top_group_by_hour[*h as usize], *g, *ms);
    }
    for ((w, g), ms) in &wd_group {
        bump(&mut s.top_group_by_weekday[*w as usize], *g, *ms);
    }
    for ((m, g), ms) in &month_group {
        bump(&mut s.top_group_by_month[*m as usize], *g, *ms);
    }
    for ((c, g), ms) in &country_group {
        bump(&mut s.country_top_group[*c as usize], *g, *ms);
    }
    for (i, ms) in s.daily_ms.iter().enumerate() {
        if *ms > 0 {
            let (y, _, _) = civil_from_days(s.first_day + i as i32);
            if let Some(yy) = year_map.get_mut(&y) {
                yy.active_days += 1;
            }
        }
    }

    s.years = year_map.into_values().collect();
    s.years.sort_by_key(|y| y.year);
    // Months are dense from the first to the last, so charts show the gaps.
    let (y0, m0, _) = civil_from_days(s.first_day);
    let (y1, m1, _) = civil_from_days(s.last_day);
    for index in (y0 * 12 + m0 as i32 - 1)..=(y1 * 12 + m1 as i32 - 1) {
        s.months.push(month_map.remove(&index).unwrap_or(MonthStats { index, ..Default::default() }));
    }
    s
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Metric {
    Time,
    Plays,
}

/// Ids of the entries with any activity, best first.
pub fn ranked(aggs: &[Agg], by: Metric, keep: impl Fn(usize) -> bool) -> Vec<u32> {
    let mut ids: Vec<u32> = (0..aggs.len()).filter(|&i| aggs[i].records > 0 && keep(i)).map(|i| i as u32).collect();
    match by {
        Metric::Time => ids.sort_by(|a, b| aggs[*b as usize].ms.cmp(&aggs[*a as usize].ms).then(a.cmp(b))),
        Metric::Plays => ids.sort_by(|a, b| {
            let (x, y) = (&aggs[*a as usize], &aggs[*b as usize]);
            y.plays.cmp(&x.plays).then(y.ms.cmp(&x.ms)).then(a.cmp(b))
        }),
    }
    ids
}

// ---- Library and playlists -----------------------------------------------------------

#[derive(Clone, Debug, Default)]
pub struct PlaylistStats {
    pub tracks: u32,
    pub played: u32,
    pub ms: u64,
    pub plays: u32,
    pub artists: u32,
}

#[derive(Clone, Debug, Default)]
pub struct LibraryStats {
    pub playlists: Vec<PlaylistStats>,
    pub saved_tracks: u32,
    pub saved_played: u32,
    pub saved_ms: u64,
    /// Indices into `library.tracks` never found in the history.
    pub saved_never_played: Vec<u32>,
    /// Per saved track: lifetime (ms, plays).
    pub saved_track_stats: Vec<(u64, u32)>,

    /// Per playlist, per track in its order: lifetime (ms, plays, last day
    /// played in UTC, or `i32::MIN` for never).
    pub playlist_track_stats: Vec<Vec<(u64, u32, i32)>>,
    /// Tracks that are in two playlists or more: (artist, name, the
    /// playlists' indices), the most shared first.
    pub shared: Vec<(String, String, Vec<u32>)>,
    /// Pairs of playlists with tracks in common: (one, the other, how many),
    /// the most first.
    pub overlaps: Vec<(u32, u32, u32)>,
    /// Tracks added to playlists per month: the first month's index
    /// (year * 12 + month0) and one count per month from there, gaps included.
    pub added_first_month: i32,
    pub added_per_month: Vec<u32>,
    /// Artists by how many different tracks of theirs are in playlists:
    /// (name, tracks, playlists), the most first.
    pub playlist_artists: Vec<(String, u32, u32)>,
    /// Items (tracks) with 10 plays or more that are in no playlist and not
    /// saved, most played first, each with its lifetime (ms, plays).
    pub unsaved: Vec<(u32, u64, u32)>,
    /// Tracks added to and removed from playlists per month, from the
    /// playlists' change histories: the first month's index and one
    /// (added, removed) per month from there, gaps included.
    pub changes_first_month: i32,
    pub changes_per_month: Vec<(u32, u32)>,
    /// For each of `Dataset::segments`, the artist's index in the groups, or
    /// [`NONE`] when the history never names that artist.
    pub segment_groups: Vec<u32>,
}

/// A track shared by more playlists than this is left out of the pair counts:
/// it would add a pair for every two of them.
const MAX_SHARED_FOR_PAIRS: usize = 40;
/// Playlist overlaps are counted among this many playlists, the largest.
const MAX_PAIRED_PLAYLISTS: usize = 500;
const OVERLAPS_KEPT: usize = 50;
const UNSAVED_MIN_PLAYS: u32 = 10;

/// "2021-03-14" to its month index (year * 12 + month0), for a date as an
/// export writes it. `None` for anything else.
pub(crate) fn month_index(date: &str) -> Option<i32> {
    let b = date.as_bytes();
    if b.len() < 7 || b[4] != b'-' || !b[..4].iter().chain(&b[5..7]).all(u8::is_ascii_digit) {
        return None;
    }
    let (y, m) = (date[..4].parse::<i32>().ok()?, date[5..7].parse::<i32>().ok()?);
    ((2000..=2100).contains(&y) && (1..=12).contains(&m)).then(|| y * 12 + m - 1)
}

/// Matches saved and playlist tracks to the history by artist and track name.
pub fn library_stats(ds: &Dataset) -> LibraryStats {
    let mut per_item: Vec<(u64, u32)> = vec![(0, 0); ds.items.len()];
    let mut last_day: Vec<i32> = vec![i32::MIN; ds.items.len()];
    for p in &ds.plays {
        if p.item != NONE {
            let e = &mut per_item[p.item as usize];
            e.0 += p.ms as u64;
            e.1 += (p.ms >= PLAY_MS) as u32;
            if p.ms > 0 {
                last_day[p.item as usize] = last_day[p.item as usize].max(p.start().div_euclid(86_400) as i32);
            }
        }
    }
    let mut index: HashMap<(String, String), usize> = HashMap::new();
    for (i, it) in ds.items.iter().enumerate() {
        if it.kind == Kind::Track {
            index.insert((ds.group_name(it.group).to_lowercase(), it.name.to_lowercase()), i);
        }
    }
    let item_of = |artist: &str, name: &str| index.get(&(artist.to_lowercase(), name.to_lowercase())).copied();
    let find = |artist: &str, name: &str| item_of(artist, name).map(|i| per_item[i]);

    let mut out = LibraryStats::default();
    // Items that are in a playlist or saved.
    let mut kept = vec![false; ds.items.len()];
    // Each different track of the playlists, by lowercased (artist, name): how
    // it is written where it was first met, and the playlists it is in.
    let mut where_in: HashMap<(String, String), (usize, usize, Vec<u32>)> = HashMap::new();
    let mut added: HashMap<i32, u32> = HashMap::new();
    for (pi, pl) in ds.playlists.iter().enumerate() {
        let mut st = PlaylistStats { tracks: pl.tracks.len() as u32, ..Default::default() };
        let mut artists = std::collections::HashSet::new();
        let mut rows = Vec::with_capacity(pl.tracks.len());
        for (ti, t) in pl.tracks.iter().enumerate() {
            artists.insert(t.artist.as_str());
            let item = item_of(&t.artist, &t.name);
            if let Some(i) = item {
                let (ms, plays) = per_item[i];
                kept[i] = true;
                st.played += (ms > 0) as u32;
                st.ms += ms;
                st.plays = st.plays.saturating_add(plays);
            }
            rows.push(item.map(|i| (per_item[i].0, per_item[i].1, last_day[i])).unwrap_or((0, 0, i32::MIN)));
            let e = where_in.entry((t.artist.to_lowercase(), t.name.to_lowercase())).or_insert((pi, ti, Vec::new()));
            // The same track twice in one playlist is one playlist.
            if e.2.last() != Some(&(pi as u32)) {
                e.2.push(pi as u32);
            }
            if let Some(m) = month_index(&t.added) {
                *added.entry(m).or_default() += 1;
            }
        }
        st.artists = artists.len() as u32;
        out.playlists.push(st);
        out.playlist_track_stats.push(rows);
    }

    // Overlaps are looked for among the largest playlists only, which bounds
    // the pairs there can be whatever the export holds.
    let mut largest: Vec<usize> = (0..ds.playlists.len()).collect();
    largest.sort_by_key(|i| (std::cmp::Reverse(ds.playlists[*i].tracks.len()), *i));
    let mut paired = vec![false; ds.playlists.len()];
    for i in largest.into_iter().take(MAX_PAIRED_PLAYLISTS) {
        paired[i] = true;
    }
    let mut pairs: HashMap<(u32, u32), u32> = HashMap::new();
    let mut by_artist: HashMap<String, (usize, usize, u32, std::collections::BTreeSet<u32>)> = HashMap::new();
    for ((artist, _), (pi, ti, lists)) in &where_in {
        let e = by_artist.entry(artist.clone()).or_insert((*pi, *ti, 0, Default::default()));
        // The spelling shown is the one met first, whatever order the table gives.
        if (*pi, *ti) < (e.0, e.1) {
            (e.0, e.1) = (*pi, *ti);
        }
        e.2 += 1;
        e.3.extend(lists.iter().copied());
        let t = &ds.playlists[*pi].tracks[*ti];
        // Entries without a title are not one track that playlists share.
        if lists.len() < 2 || t.name.is_empty() {
            continue;
        }
        out.shared.push((t.artist.clone(), t.name.clone(), lists.clone()));
        let among: Vec<u32> = lists.iter().copied().filter(|l| paired[*l as usize]).collect();
        if among.len() <= MAX_SHARED_FOR_PAIRS {
            for (n, a) in among.iter().enumerate() {
                for b in &among[n + 1..] {
                    *pairs.entry((*a, *b)).or_default() += 1;
                }
            }
        }
    }
    out.shared.sort_by(|a, b| b.2.len().cmp(&a.2.len()).then_with(|| (&a.0, &a.1).cmp(&(&b.0, &b.1))));
    out.overlaps = pairs.into_iter().map(|((a, b), n)| (a, b, n)).collect();
    out.overlaps.sort_by(|a, b| b.2.cmp(&a.2).then((a.0, a.1).cmp(&(b.0, b.1))));
    out.overlaps.truncate(OVERLAPS_KEPT);
    out.playlist_artists = by_artist.into_values().filter(|e| !ds.playlists[e.0].tracks[e.1].artist.is_empty()).map(|e| (ds.playlists[e.0].tracks[e.1].artist.clone(), e.2, e.3.len() as u32)).collect();
    out.playlist_artists.sort_by(|a, b| b.1.cmp(&a.1).then(b.2.cmp(&a.2)).then_with(|| a.0.cmp(&b.0)));
    if let (Some(lo), Some(hi)) = (added.keys().min().copied(), added.keys().max().copied()) {
        out.added_first_month = lo;
        out.added_per_month = (lo..=hi).map(|m| added.get(&m).copied().unwrap_or(0)).collect();
    }

    let mut changed: HashMap<i32, (u32, u32)> = HashMap::new();
    for c in ds.playlists.iter().flat_map(|p| &p.changes) {
        let e = changed.entry(c.month).or_default();
        e.0 = e.0.saturating_add(c.added);
        e.1 = e.1.saturating_add(c.removed);
    }
    if let (Some(lo), Some(hi)) = (changed.keys().min().copied(), changed.keys().max().copied()) {
        out.changes_first_month = lo;
        out.changes_per_month = (lo..=hi).map(|m| changed.get(&m).copied().unwrap_or_default()).collect();
    }

    // By the name as written, and failing that whatever its capitals: of two
    // artists that differ only in those, the first one met.
    let mut exact: HashMap<&str, u32> = HashMap::new();
    let mut loose: HashMap<String, u32> = HashMap::new();
    for (i, g) in ds.groups.iter().enumerate().filter(|(_, g)| g.kind == Kind::Track) {
        exact.entry(g.name.as_str()).or_insert(i as u32);
        loose.entry(g.name.to_lowercase()).or_insert(i as u32);
    }
    out.segment_groups = ds.segments.iter().map(|(artist, _)| exact.get(artist.as_str()).or_else(|| loose.get(&artist.to_lowercase())).copied().unwrap_or(NONE)).collect();

    out.saved_tracks = ds.library.tracks.len() as u32;
    for t in &ds.library.tracks {
        if let Some(i) = item_of(&t.artist, &t.name) {
            kept[i] = true;
        }
    }
    out.unsaved = (0..ds.items.len()).filter(|i| ds.items[*i].kind == Kind::Track && !kept[*i] && per_item[*i].1 >= UNSAVED_MIN_PLAYS).map(|i| (i as u32, per_item[i].0, per_item[i].1)).collect();
    out.unsaved.sort_by(|a, b| b.2.cmp(&a.2).then(b.1.cmp(&a.1)).then(a.0.cmp(&b.0)));
    for (i, t) in ds.library.tracks.iter().enumerate() {
        let st = find(&t.artist, &t.name).unwrap_or((0, 0));
        out.saved_track_stats.push(st);
        if st.0 > 0 {
            out.saved_played += 1;
            out.saved_ms += st.0;
        } else {
            out.saved_never_played.push(i as u32);
        }
    }
    out
}

/// Families with any activity, largest first.
pub fn active_families(s: &Stats) -> Vec<Family> {
    let mut v: Vec<Family> = Family::ALL.iter().copied().filter(|f| s.families[f.index()].records > 0).collect();
    v.sort_by_key(|f| std::cmp::Reverse(s.families[f.index()].ms));
    v
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calendar_round_trip() {
        for day in [-1, 0, 59, 60, 11_016, 19_782, 20_819, 47_482] {
            let (y, m, d) = civil_from_days(day);
            assert_eq!(days_from_civil(y, m, d), day);
        }
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(weekday(0), 3); // Thursday
        assert_eq!(civil_from_days(days_from_civil(2024, 2, 29)), (2024, 2, 29));
    }

    #[test]
    fn local_clock_follows_daylight_saving() {
        let mut c = LocalClock::new(Tz::get("Europe/Lisbon").unwrap());
        // 2021-07-01 12:00 UTC is 13:00 in Lisbon; 2021-01-01 12:00 UTC is 12:00.
        assert_eq!(c.local(1_625_140_800) - 1_625_140_800, 3600);
        assert_eq!(c.local(1_609_502_400) - 1_609_502_400, 0);
    }
}

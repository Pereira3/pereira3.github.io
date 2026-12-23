//! More statistics, from a second pass over the filtered plays: what each
//! month and year were made of, how artists came and went, and the records.
//!
//! They sit apart from [`crate::stats`] because they need the first pass's
//! answers (when each track was first heard, which months exist). The
//! conventions are the same: a "play" is a stream of at least 30 seconds, and
//! days are local.
//!
//! The plays are read in the order they began, so this pass keeps no table
//! that grows with them: a day, a month or a year is settled when the next
//! one begins, and what is remembered is a few numbers per artist and track.

use crate::model::{flag, Dataset, Kind, NONE};
use crate::stats::{civil_from_days, keeps, weekday, Content, Filter, LocalClock, Stats, PLAY_MS};

/// The plays whose track and day are remembered: the 1st, the 100th...
pub const MILESTONES: [u32; 12] = [1, 100, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000];
/// How many artists, tracks and albums are kept for each year.
pub const TOP_PER_YEAR: usize = 5;
/// How many rows the record lists keep.
pub const TOP_RECORDS: usize = 50;
/// A track played this many times in a row is "on a loop".
pub const LOOP_PLAYS: u32 = 3;

/// The longest run of days in a row, and its first day.
#[derive(Clone, Copy, Debug, Default)]
pub struct DayRun {
    pub days: u32,
    pub from: i32,
}

/// The longest stretch without: the days in between, the last day before it
/// and the day it ended on.
#[derive(Clone, Copy, Debug, Default)]
pub struct Gap {
    pub days: u32,
    pub from: i32,
    pub to: i32,
}

#[derive(Default)]
pub struct Extras {
    /// One entry per month of [`Stats::months`]. Time on tracks in the very
    /// month they were first heard (ever, not only in the period).
    pub month_new_ms: Vec<u64>,
    /// Time on named tracks, what `month_new_ms` is a share of.
    pub month_named_ms: Vec<u64>,
    /// Different artists and tracks with a play in the month.
    pub month_artists: Vec<u32>,
    pub month_tracks: Vec<u32>,
    pub month_top_group: Vec<Option<(u32, u64)>>,
    pub month_top_item: Vec<Option<(u32, u64)>>,
    /// True when the rankings here take every kind of content, not music alone
    /// (the filter asks for podcasts or audiobooks).
    pub any_kind: bool,
    /// One entry per year of [`Stats::years`]: the top few, best first.
    pub year_top_groups: Vec<Vec<(u32, u64)>>,
    /// The time on the year's ten most listened artists, and on all of them.
    pub year_top10_ms: Vec<u64>,
    pub year_named_ms: Vec<u64>,
    pub year_top_items: Vec<Vec<(u32, u64)>>,
    pub year_top_albums: Vec<Vec<(u32, u64)>>,

    /// Indexed like [`Dataset::groups`]: days and months with listening, the
    /// longest run of days in a row, and the longest stretch away.
    pub group_days: Vec<u32>,
    pub group_months: Vec<u32>,
    pub group_run: Vec<DayRun>,
    pub group_gap: Vec<Gap>,
    /// Indexed like [`Dataset::items`]: the longest run of days in a row with a play.
    pub item_run: Vec<DayRun>,

    /// The first and the last named stream: (item, local seconds of its start).
    pub first: Option<(u32, i64)>,
    pub last: Option<(u32, i64)>,
    /// (which play, its day, its item or [`NONE`]).
    pub milestones: Vec<(u32, i32, u32)>,
    /// (item, milliseconds, day)
    pub longest_stream: Option<(u32, u32, i32)>,
    /// (how many, day)
    pub most_artists_day: (u32, i32),
    pub most_tracks_day: (u32, i32),
    /// The most time on one artist in one day: (group, day, ms), best first.
    pub artist_days: Vec<(u32, i32, u64)>,
    /// A track played again and again with nothing else in between:
    /// (item, plays in a row, day it began), longest first.
    pub loops: Vec<(u32, u32, i32)>,

    /// Extended-history records by hour and by weekday: [records, skips, on shuffle].
    pub hour_ext: [[u32; 3]; 24],
    pub weekday_ext: [[u32; 3]; 7],
    /// Time per hour of the day on each kind of device, indexed by
    /// [`Family::index`](crate::platform::Family::index).
    pub hour_family_ms: [[u64; 12]; 24],
}

fn bump(slot: &mut Option<(u32, u64)>, id: u32, ms: u64) {
    // Ties go to the lower id, so the answer doesn't depend on a map's order.
    if slot.is_none_or(|(best_id, best)| ms > best || (ms == best && id < best_id)) {
        *slot = Some((id, ms));
    }
}

/// Time by id for the day, month or year being read: a slot per id, and the
/// ids with something in them, so that emptying costs what was used.
struct Tally {
    ms: Vec<u64>,
    used: Vec<u32>,
}

impl Tally {
    fn new(len: usize) -> Self {
        Tally { ms: vec![0; len], used: Vec::new() }
    }
    fn add(&mut self, id: u32, ms: u64) {
        if let Some(slot) = self.ms.get_mut(id as usize).filter(|_| ms > 0) {
            if *slot == 0 {
                self.used.push(id);
            }
            *slot += ms;
        }
    }
    /// (id, time) of everything added since the last call; empties the tally.
    fn take(&mut self) -> Vec<(u32, u64)> {
        let out = self.used.iter().map(|id| (*id, self.ms[*id as usize])).collect();
        for id in self.used.drain(..) {
            self.ms[id as usize] = 0;
        }
        out
    }
}

/// For each id, the last day and month it had a play in, and its run of days.
struct Seen {
    day: Vec<i32>,
    month: Vec<i32>,
    run: Vec<u32>,
}

/// What a play adds for its artist or track, when it is the first of the day.
struct Mark {
    /// The days in a row, this one included.
    run: u32,
    /// The last day with a play before this one.
    before: Option<i32>,
    new_month: bool,
}

impl Seen {
    fn new(len: usize) -> Self {
        Seen { day: vec![i32::MIN; len], month: vec![i32::MIN; len], run: vec![0; len] }
    }
    /// A play on `day`; days never go back. `None` when the id already had one that day.
    fn mark(&mut self, id: u32, day: i32, month: i32) -> Option<Mark> {
        let i = id as usize;
        let last = *self.day.get(i)?;
        if last == day {
            return None;
        }
        self.run[i] = if last != i32::MIN && last == day - 1 { self.run[i] + 1 } else { 1 };
        let new_month = self.month[i] != month;
        (self.day[i], self.month[i]) = (day, month);
        Some(Mark { run: self.run[i], before: (last != i32::MIN).then_some(last), new_month })
    }
}

fn by_time(a: &(u32, u64), b: &(u32, u64)) -> std::cmp::Ordering {
    b.1.cmp(&a.1).then(a.0.cmp(&b.0))
}

/// The most time first, then the earlier day.
fn trim_artist_days(days: &mut Vec<(u32, i32, u64)>) {
    days.sort_unstable_by(|a, b| b.2.cmp(&a.2).then(a.1.cmp(&b.1)).then(a.0.cmp(&b.0)));
    days.truncate(TOP_RECORDS);
}

/// The most plays in a row first, then the earlier day.
fn trim_loops(loops: &mut Vec<(u32, u32, i32)>) {
    loops.sort_by(|a, b| b.1.cmp(&a.1).then(a.2.cmp(&b.2)).then(a.0.cmp(&b.0)));
    loops.truncate(TOP_RECORDS);
}

/// The tables of the day, the month and the year being read.
struct Open {
    day: i32,
    month: i32,
    year: i32,
    /// Different artists and tracks with a play today.
    artists: u32,
    tracks: u32,
    day_groups: Tally,
    month_groups: Tally,
    month_items: Tally,
    year_groups: Tally,
    year_items: Tally,
    year_albums: Tally,
}

impl Open {
    fn close_day(&mut self, x: &mut Extras) {
        // Later days only replace a record by beating it: ties go to the first.
        if self.artists > x.most_artists_day.0 {
            x.most_artists_day = (self.artists, self.day);
        }
        if self.tracks > x.most_tracks_day.0 {
            x.most_tracks_day = (self.tracks, self.day);
        }
        (self.artists, self.tracks) = (0, 0);
        let day = self.day;
        x.artist_days.extend(self.day_groups.take().into_iter().map(|(g, ms)| (g, day, ms)));
        if x.artist_days.len() > 8 * TOP_RECORDS {
            trim_artist_days(&mut x.artist_days);
        }
    }
    fn close_month(&mut self, x: &mut Extras, index: Option<usize>) {
        let (groups, items) = (self.month_groups.take(), self.month_items.take());
        let Some(i) = index else { return };
        for (g, ms) in groups {
            bump(&mut x.month_top_group[i], g, ms);
        }
        for (it, ms) in items {
            bump(&mut x.month_top_item[i], it, ms);
        }
    }
    fn close_year(&mut self, x: &mut Extras, index: Option<usize>) {
        let (mut groups, mut items, mut albums) = (self.year_groups.take(), self.year_items.take(), self.year_albums.take());
        let Some(i) = index else { return };
        for list in [&mut groups, &mut items, &mut albums] {
            list.sort_unstable_by(by_time);
        }
        x.year_named_ms[i] = groups.iter().map(|e| e.1).sum();
        x.year_top10_ms[i] = groups.iter().take(10).map(|e| e.1).sum();
        for list in [&mut groups, &mut items, &mut albums] {
            list.truncate(TOP_PER_YEAR);
        }
        (x.year_top_groups[i], x.year_top_items[i], x.year_top_albums[i]) = (groups, items, albums);
    }
}

pub fn compute(ds: &Dataset, f: &Filter, s: &Stats) -> Extras {
    let mut x = Extras {
        group_days: vec![0; ds.groups.len()],
        group_months: vec![0; ds.groups.len()],
        group_run: vec![DayRun::default(); ds.groups.len()],
        group_gap: vec![Gap::default(); ds.groups.len()],
        item_run: vec![DayRun::default(); ds.items.len()],
        any_kind: f.content != Content::All,
        ..Default::default()
    };
    if s.empty {
        return x;
    }
    let month0 = s.months.first().map(|m| m.index).unwrap_or(0);
    let months = s.months.len();
    x.month_new_ms = vec![0; months];
    x.month_named_ms = vec![0; months];
    x.month_artists = vec![0; months];
    x.month_tracks = vec![0; months];
    x.month_top_group = vec![None; months];
    x.month_top_item = vec![None; months];
    let month_of = |day: i32| {
        let (y, m, _) = civil_from_days(day);
        y * 12 + m as i32 - 1
    };
    // With every kind of content shown, the rankings are about music: a
    // three-hour podcast episode would top every month otherwise.
    let featured = |k: Kind| k == Kind::Track || f.content != Content::All;

    let years: Vec<i32> = s.years.iter().map(|y| y.year).collect();
    x.year_top10_ms = vec![0; years.len()];
    x.year_named_ms = vec![0; years.len()];
    x.year_top_groups = vec![Vec::new(); years.len()];
    x.year_top_items = vec![Vec::new(); years.len()];
    x.year_top_albums = vec![Vec::new(); years.len()];
    x.most_artists_day = (0, s.first_day);
    x.most_tracks_day = (0, s.first_day);
    let month_at = |month: i32| usize::try_from(month - month0).ok().filter(|i| *i < months);
    let year_at = |year: i32| years.binary_search(&year).ok();

    let mut clock = LocalClock::new(f.tz.clone());
    let mut open = Open {
        day: i32::MIN,
        month: i32::MIN,
        year: i32::MIN,
        artists: 0,
        tracks: 0,
        day_groups: Tally::new(ds.groups.len()),
        month_groups: Tally::new(ds.groups.len()),
        month_items: Tally::new(ds.items.len()),
        year_groups: Tally::new(ds.groups.len()),
        year_items: Tally::new(ds.items.len()),
        year_albums: Tally::new(ds.albums.len()),
    };
    let mut seen_groups = Seen::new(ds.groups.len());
    let mut seen_items = Seen::new(ds.items.len());
    let mut plays = 0u32;
    let mut next_milestone = 0usize;
    let mut on_loop: Option<(u32, u32, i32)> = None;
    let end_loop = |l: Option<(u32, u32, i32)>, loops: &mut Vec<(u32, u32, i32)>| {
        if let Some(l) = l.filter(|l| l.1 >= LOOP_PLAYS) {
            loops.push(l);
            if loops.len() > 8 * TOP_RECORDS {
                trim_loops(loops);
            }
        }
    };

    // Days come from when a stream began, and the plays are kept in the order
    // they ended: where the two differ (streams that overlap, or the times of
    // the account data, which have no seconds), they are read by their beginning.
    let by_start: Option<Vec<u32>> = (!ds.plays.windows(2).all(|w| w[0].start() <= w[1].start())).then(|| {
        let mut order: Vec<u32> = (0..ds.plays.len() as u32).collect();
        order.sort_by_key(|i| ds.plays[*i as usize].start());
        order
    });
    for n in 0..ds.plays.len() {
        let p = &ds.plays[by_start.as_ref().map_or(n, |o| o[n] as usize)];
        if !keeps(p, f) {
            continue;
        }
        let local = clock.local(p.start());
        let day = local.div_euclid(86_400) as i32;
        if day < f.from_day || day > f.to_day {
            continue;
        }
        let hour = (local.rem_euclid(86_400) / 3600) as usize;
        let month = month_of(day);
        let ms = p.ms as u64;
        let is_play = p.ms >= PLAY_MS;

        if p.has(flag::EXTENDED) {
            for slot in [&mut x.hour_ext[hour], &mut x.weekday_ext[weekday(day)]] {
                slot[0] += 1;
                slot[1] += p.has(flag::SKIPPED) as u32;
                slot[2] += p.has(flag::SHUFFLE) as u32;
            }
            if let Some(pl) = ds.platforms.get(p.platform as usize) {
                x.hour_family_ms[hour][pl.family.index()] += ms;
            }
        }
        if is_play {
            plays += 1;
            if MILESTONES.get(next_milestone) == Some(&plays) {
                x.milestones.push((plays, day, p.item));
                next_milestone += 1;
            }
        }

        let named = p.item != NONE && featured(p.kind);
        if !named {
            end_loop(on_loop.take(), &mut x.loops);
            continue;
        }
        let item = p.item;
        if x.first.is_none_or(|(_, at)| local < at) {
            x.first = Some((item, local));
        }
        if x.last.is_none_or(|(_, at)| local >= at) {
            x.last = Some((item, local));
        }
        if x.longest_stream.is_none_or(|(_, best, _)| p.ms > best) {
            x.longest_stream = Some((item, p.ms, day));
        }
        if !s.item_before[item as usize] && s.items[item as usize].first != i32::MAX && month_of(s.items[item as usize].first) == month {
            if let Some(slot) = x.month_new_ms.get_mut((month - month0) as usize) {
                *slot += ms;
            }
        }
        if let Some(slot) = x.month_named_ms.get_mut((month - month0) as usize) {
            *slot += ms;
        }

        // Read by their beginning, the plays' days never go back, but for
        // the hour repeated when clocks go back across midnight: those
        // streams count on the later day here.
        let today = day.max(open.day);
        if today != open.day {
            let this_month = if today == day { month } else { month_of(today) };
            let this_year = this_month.div_euclid(12);
            if open.day != i32::MIN {
                open.close_day(&mut x);
                if this_month != open.month {
                    open.close_month(&mut x, month_at(open.month));
                }
                if this_year != open.year {
                    open.close_year(&mut x, year_at(open.year));
                }
            }
            (open.day, open.month, open.year) = (today, this_month, this_year);
        }
        let at = month_at(open.month);

        open.month_items.add(item, ms);
        open.year_items.add(item, ms);
        if p.album != NONE {
            open.year_albums.add(p.album, ms);
        }
        let group = ds.items[item as usize].group;
        if group != NONE {
            open.day_groups.add(group, ms);
            open.month_groups.add(group, ms);
            open.year_groups.add(group, ms);
        }
        // Days, months, runs and absences count plays: a track skipped at
        // once is not a day spent with its artist.
        if is_play && group != NONE {
            if let Some(m) = seen_groups.mark(group, today, open.month) {
                let gi = group as usize;
                open.artists += 1;
                x.group_days[gi] += 1;
                if m.new_month {
                    x.group_months[gi] += 1;
                    if let Some(i) = at {
                        x.month_artists[i] += 1;
                    }
                }
                if m.run > x.group_run[gi].days {
                    x.group_run[gi] = DayRun { days: m.run, from: today - m.run as i32 + 1 };
                }
                if let Some(before) = m.before {
                    let away = (today - before - 1) as u32;
                    if away > x.group_gap[gi].days {
                        x.group_gap[gi] = Gap { days: away, from: before, to: today };
                    }
                }
            }
        }
        if is_play {
            if let Some(m) = seen_items.mark(item, today, open.month) {
                open.tracks += 1;
                if let Some(i) = at.filter(|_| m.new_month) {
                    x.month_tracks[i] += 1;
                }
                if m.run > x.item_run[item as usize].days {
                    x.item_run[item as usize] = DayRun { days: m.run, from: today - m.run as i32 + 1 };
                }
            }
        }
        if is_play {
            on_loop = match on_loop {
                Some((i, n, d)) if i == item => Some((i, n + 1, d)),
                other => {
                    end_loop(other, &mut x.loops);
                    Some((item, 1, day))
                }
            };
        } else if on_loop.is_some_and(|(i, _, _)| i != item) {
            // Something else was started and dropped: the loop was broken.
            end_loop(on_loop.take(), &mut x.loops);
        }
    }
    end_loop(on_loop.take(), &mut x.loops);
    trim_loops(&mut x.loops);

    if open.day != i32::MIN {
        open.close_day(&mut x);
        let (month, year) = (open.month, open.year);
        open.close_month(&mut x, month_at(month));
        open.close_year(&mut x, year_at(year));
    }
    trim_artist_days(&mut x.artist_days);
    x
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runs_and_absences_follow_the_days() {
        let mut s = Seen::new(2);
        let m = s.mark(0, 10, 1).unwrap();
        assert_eq!((m.run, m.before, m.new_month), (1, None, true));
        // A second play the same day adds nothing.
        assert!(s.mark(0, 10, 1).is_none());
        let m = s.mark(0, 11, 1).unwrap();
        assert_eq!((m.run, m.before, m.new_month), (2, Some(10), false));
        // A day missed: the run starts again, and the day before is known.
        let m = s.mark(0, 20, 2).unwrap();
        assert_eq!((m.run, m.before, m.new_month), (1, Some(11), true));
        // The other id is untouched, and an id out of range is ignored.
        assert_eq!(s.mark(1, 20, 2).unwrap().run, 1);
        assert!(s.mark(9, 20, 2).is_none());
    }

    #[test]
    fn a_tally_gives_what_was_added_and_empties() {
        let mut t = Tally::new(3);
        t.add(2, 5);
        t.add(0, 1);
        t.add(2, 5);
        t.add(1, 0);
        t.add(7, 9);
        assert_eq!(t.take(), vec![(2, 10), (0, 1)]);
        assert!(t.take().is_empty());
        t.add(2, 3);
        assert_eq!(t.take(), vec![(2, 3)]);
    }
}

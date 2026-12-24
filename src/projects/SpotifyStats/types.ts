// The data the Spotify Stats engine answers with, exactly as the Rust writes it
// (spotify-stats/crates/wasm/src/engine.rs and report.rs). Change both together.
//
// Conventions, everywhere:
// - Times are milliseconds (fields ending in Ms, or named ms).
// - Rates and shares are fractions from 0 to 1, never percentages.
// - Days are "YYYY-MM-DD" in the filter's time zone; months are "YYYY-MM".
// - A "play" is a stream of 30 seconds or more; "streams" counts every record.
// - Weekdays are numbered from Monday = 0 to Sunday = 6; hours from 0 to 23.
// - Arrays described as "one per year" line up with Report.years, and "one per month"
//   with Report.months.
// - Names (artists, tracks, playlists, files) come from the export and are untrusted
//   text: show them as text only, never as HTML.

// The views, in the order they're listed.
export type ViewId =
	| "overview"
	| "card"
	| "time"
	| "habits"
	| "artists"
	| "tracks"
	| "podcasts"
	| "timeline"
	| "discovery"
	| "records"
	| "mixes"
	| "skips"
	| "shuffle"
	| "devices"
	| "countries"
	| "offlinePrivate"
	| "library"
	| "data";

// Which export was opened: the extended streaming history, the account data, or both,
// in one zip or folder or in several opened together.
export type ExportKind = "extended" | "account" | "both";

// ---- What loading an export answers with ----------------------------------------

export type ViewInfo = {
	id: ViewId;
	// The view's title, such as "Tracks & albums".
	name: string;
	// True for the views that only the extended streaming history can fill.
	needsExtended: boolean;
	// False when this export can't fill the view at all (an extended-only view with no
	// extended history, or the library with no playlists or saved items).
	available: boolean;
};

// Counts over the whole export, before any filter.
export type SummaryCounts = {
	// Streams kept after removing duplicates.
	streams: number;
	// Records read from the extended history, and from the account data.
	extendedRecords: number;
	accountRecords: number;
	// Different tracks, artists, albums, podcast shows and audiobooks.
	tracks: number;
	artists: number;
	albums: number;
	shows: number;
	audiobooks: number;
	playlists: number;
	savedTracks: number;
	// Files of the export that were read, left unopened, or refused.
	filesRead: number;
	filesIgnored: number;
	filesRejected: number;
};

export type Summary = {
	kind: ExportKind;
	hasExtended: boolean;
	hasAccount: boolean;
	// True when the export has playlists or a saved library.
	hasLibrary: boolean;
	// The days of the first and the last stream, in UTC (a report gives them in the
	// visitor's time zone, as Report.range).
	firstDayUtc: string;
	lastDayUtc: string;
	counts: SummaryCounts;
	// All eighteen views, in order.
	views: ViewInfo[];
};

// ---- What a report is asked for --------------------------------------------------

export type Period = "all" | "last30" | "last365" | "year" | "custom";
export type Content = "all" | "music" | "podcasts" | "audiobooks";

// Every field is optional. Those down to includePrivate choose which streams count; changing only
// the others (searches, picks, views, limit) reuses the numbers already computed.
export type ReportFilter = {
	// An IANA name such as "Europe/Lisbon" (see localTimeZone in engine.ts). Decides
	// where days and hours begin. Default "UTC".
	timeZone?: string;
	// "all" (default), the last 30 or 365 days of the export, one calendar year (give
	// `year`), or "custom" (give `from` and `to`).
	period?: Period;
	// The year, when period is "year". Report.range.years lists the ones to offer.
	year?: number;
	// First and last day, inclusive, as "YYYY-MM-DD", when period is "custom". A
	// missing one means the export's first or last day.
	from?: string;
	to?: string;
	// Which kind of listening counts. Default "all".
	content?: Content;
	// Whether private-session streams count. Default true.
	includePrivate?: boolean;
	// The most rows in each ranked list: 1 to 1000, default 100.
	limit?: number;
	// Narrows the artist lists to names containing this text (any letter case).
	artistSearch?: string;
	// Narrows the track, album, forgotten and on-repeat lists to those whose title or
	// artist contains this text.
	trackSearch?: string;
	// An ArtistRow.id: fills Artists.selected with that artist's detail.
	artist?: number;
	// A PlaylistRow.index: fills Library.selected with that playlist's tracks.
	playlist?: number;
	// Only build these views (quicker, smaller). Default: every view.
	views?: ViewId[];
};

// ---- What a report answers with --------------------------------------------------

// A ranked list cut to the filter's limit.
export type List<Row> = {
	// How many rows there are before the cut.
	total: number;
	rows: Row[];
};

// A name with the time spent on it.
export type Named = { name: string; ms: number };

// The filter as the engine understood it.
export type FilterUsed = {
	// The time zone used: the one asked for, or "UTC" when that name isn't known.
	timeZone: string;
	// False when the name asked for wasn't recognised and UTC was used instead.
	timeZoneKnown: boolean;
	period: Period;
	// The year, when period is "year"; otherwise null.
	year: number | null;
	// The first and last day the period covers, inclusive, whatever the period.
	from: string;
	to: string;
	content: Content;
	includePrivate: boolean;
	limit: number;
};

export type Report = {
	filter: FilterUsed;
	// The whole export in this time zone, for the period choices.
	range: {
		// The days of the first and the last stream.
		from: string;
		to: string;
		// Every calendar year from the first to the last, oldest first.
		years: number[];
	};
	// True when nothing was played under this filter. Then only `library` and `data`
	// (which describe the whole export) can be present.
	empty: boolean;
	// Whether the export has the extended streaming history.
	hasExtended: boolean;
	// The years with listening under this filter, oldest first: the labels of every
	// "one per year" array.
	years: number[];
	// Every month from the first to the last with listening, as "YYYY-MM", gaps
	// included: the labels of every "one per month" array.
	months: string[];
	// Each view below is missing when it wasn't asked for (ReportFilter.views), when
	// the export can't fill it (Summary.views says which), or when `empty` is true.
	overview?: Overview;
	card?: Card;
	time?: Time;
	habits?: Habits;
	artists?: Artists;
	tracks?: Tracks;
	podcasts?: Podcasts;
	timeline?: Timeline;
	discovery?: Discovery;
	records?: Records;
	mixes?: Mixes;
	skips?: Skips;
	shuffle?: Shuffle;
	devices?: Devices;
	countries?: Countries;
	offlinePrivate?: OfflinePrivate;
	library?: Library;
	data?: Data;
};

// ---- Overview ----------------------------------------------------------------------

export type Overview = {
	// All the time listened.
	totalMs: number;
	// Streams of 30 seconds or more, and every stream.
	plays: number;
	streams: number;
	// Different tracks, artists, albums and podcast shows.
	tracks: number;
	artists: number;
	albums: number;
	shows: number;
	// Time on podcasts.
	podcastMs: number;
	// Days with any listening, out of the days from firstDay to lastDay.
	activeDays: number;
	calendarDays: number;
	// The first and the last day with listening under the filter.
	firstDay: string;
	lastDay: string;
	// Time listened, one per month.
	monthlyMs: number[];
	// One row per year, newest first.
	years: YearRow[];
};

export type YearRow = {
	year: number;
	ms: number;
	plays: number;
	// Days with any listening that year.
	activeDays: number;
	// Artists heard for the first time that year (shows or books instead when the
	// filter asks for podcasts or audiobooks).
	newArtists: number;
	// The most listened artist, track and album of the year, by time. Null when the
	// export has no such name for that year (albums need the extended history).
	topArtist: string | null;
	topTrack: { name: string; artist: string } | null;
	topAlbum: string | null;
};

// ---- Summary card ----

// An artist, a track or an album on the card. `artist` is whose a track or an album
// is; null for an artist.
export type CardRow = {
	name: string;
	artist: string | null;
	ms: number;
	plays: number;
};

// Everything the summary card can be made of; the view lets the visitor choose what is
// drawn. The lists are the ten with the most time, music only unless the filter asks
// for podcasts or audiobooks.
export type Card = {
	totalMs: number;
	plays: number;
	tracks: number;
	artists: number;
	albums: number;
	activeDays: number;
	firstDay: string;
	lastDay: string;
	// Artists not heard before the period.
	newArtists: number;
	// Days in a row.
	longestStreak: number;
	sessions: number;
	longestSessionMs: number;
	biggestDay: { day: string; ms: number };
	// 0 to 23, and 0 (Monday) to 6.
	peakHour: number;
	peakWeekday: number;
	// Null without the extended streaming history.
	skipRate: number | null;
	shuffleRate: number | null;
	topArtists: CardRow[];
	topTracks: CardRow[];
	topAlbums: CardRow[];
};

// ---- Make a playlist ----

// Which list a Mix is; views/Mixes.tsx has each one's title and what it holds.
export type MixKey =
	| "top"
	| "time"
	| "oneEach"
	| "forgotten"
	| "recent"
	| "early"
	| "neverSkipped"
	| "loops"
	| "streaks";

export type MixTrack = {
	name: string;
	artist: string;
	// The track's Spotify id (22 letters and digits), or null: the account data's
	// history has none.
	id: string | null;
	plays: number;
	ms: number;
};

export type Mixes = {
	// The lists with any track (at most 100 each), in a fixed order. Music only.
	mixes: { key: MixKey; tracks: MixTrack[] }[];
};

// ---- Listening time ------------------------------------------------------------------

export type Time = {
	// The day with the most listening.
	biggestDay: { day: string; ms: number };
	streaks: {
		// The longest run of days in a row with listening, and when it began.
		longest: Run;
		// The run of days in a row that ends on the last day.
		current: number;
		// The longest run of days with none (from is null when there was no gap).
		longestGap: Run;
	};
	// A session is a run of streams with no gap longer than 30 minutes.
	sessions: {
		count: number;
		// The typical (median) and the average length.
		medianMs: number;
		meanMs: number;
		// The longest one: when it began ("YYYY-MM-DD HH:MM", local time), the time
		// listened and its plays. Null when there are no sessions.
		longest: { start: string; ms: number; plays: number } | null;
		// How many sessions lasted under 15 min, 15 to 30, 30 to 60, 1 to 2 h, 2 to 4 h,
		// and over 4 h.
		histogram: number[];
	};
	// Every day from `first` on, with no gaps: the time listened and the plays. The
	// calendar and the by-day chart are drawn from this.
	daily: { first: string; ms: number[]; plays: number[] };
	// The same time grouped by week: each week's Monday, and its time.
	weekly: { weeks: string[]; ms: number[] };
	// Time listened, one per month and one per year.
	monthlyMs: number[];
	yearlyMs: number[];
	// The 50 days with the most listening, biggest first.
	biggestDays: {
		day: string;
		// Monday = 0.
		weekday: number;
		ms: number;
		plays: number;
	}[];
};

export type Run = {
	// Length in days.
	days: number;
	// Its first day, or null when there's no such run.
	from: string | null;
};

// ---- Habits --------------------------------------------------------------------------

export type Habits = {
	// All the time listened (what the shares below are out of).
	totalMs: number;
	// Time by weekday and hour: 7 rows (Monday first) of 24 hours.
	hourWeekday: number[][];
	// Time by hour of the day (24), by weekday (7) and by month of the year (12,
	// January first). The seasons are sums of monthOfYear.
	byHour: number[];
	byWeekday: number[];
	monthOfYear: number[];
	// The hour (0 to 23) and the weekday (Monday = 0) with the most listening.
	peakHour: number;
	peakWeekday: number;
	// Time between 00 and 06, 06 and 12, 12 and 18, 18 and 24.
	parts: {
		night: number;
		morning: number;
		afternoon: number;
		evening: number;
	};
	// How many Monday-to-Friday days and how many weekend days the period has, to
	// average the time per day of each kind.
	weekdayDays: number;
	weekendDays: number;
	// Time by hour (24) for each year, one row per year.
	yearHours: number[][];
	// The most listened artist (music only) at each hour (24), on each weekday (7) and
	// in each month of the year (12). Null where there was no music.
	topArtistByHour: (Named | null)[];
	topArtistByWeekday: (Named | null)[];
	topArtistByMonth: (Named | null)[];
};

// ---- Artists -------------------------------------------------------------------------

export type ArtistRow = {
	// Identifies the artist within this export: pass it as ReportFilter.artist.
	id: number;
	name: string;
	ms: number;
	plays: number;
	// Different tracks of theirs played.
	tracks: number;
	// In how many calendar years they were played.
	years: number;
	// First and last day played.
	first: string | null;
	last: string | null;
	// Share of their streams that were skipped; null without the extended history.
	skipRate: number | null;
};

export type TrackRow = {
	name: string;
	artist: string;
	ms: number;
	plays: number;
	first: string | null;
	last: string | null;
	// Shares of its streams that were skipped, and that played to the end. Null
	// without the extended history.
	skipRate: number | null;
	doneRate: number | null;
};

export type Artists = {
	// How many artists (music only), and all the time on music.
	count: number;
	musicMs: number;
	// The most listened artist, and the share of music time that the top 1, 10 and
	// 100 artists make up.
	topName: string | null;
	topShare: number;
	top10Share: number;
	top100Share: number;
	// How many artists, from the top, make up half of the music time.
	halfCount: number;
	// Artists played in every year that has music.
	everyYear: number;
	// Artists with a single track played.
	oneTrack: number;
	// The artists ranked by time and by plays, narrowed by ReportFilter.artistSearch.
	byTime: List<ArtistRow>;
	byPlays: List<ArtistRow>;
	// The artist picked with ReportFilter.artist: time per year (one per year) and
	// their tracks by time. Null when none is picked, or it has no plays here.
	selected: {
		id: number;
		name: string;
		yearlyMs: number[];
		tracks: List<TrackRow>;
	} | null;
	// The top 8 artists by time, each with time per year (one per year).
	acrossYears: { name: string; yearlyMs: number[] }[];
	// Artists and shows heard for the first time, one per month (only what the filter
	// asks for, when it asks for one kind).
	newPerMonth: number[];
};

// ---- Tracks & albums -----------------------------------------------------------------

export type AlbumRow = {
	name: string;
	artist: string;
	ms: number;
	plays: number;
	first: string | null;
	last: string | null;
};

// The most plays of one track in a single day.
export type RepeatRow = {
	name: string;
	artist: string;
	plays: number;
	day: string;
};

export type Tracks = {
	// Different tracks and albums.
	tracks: number;
	albums: number;
	// The track with the most plays. Null when there's no music.
	mostPlayed: { name: string; artist: string; plays: number } | null;
	// The track played the most times in one day. Null when nothing reached 30 s.
	mostInOneDay: RepeatRow | null;
	// Tracks streamed exactly once, and their share of all tracks.
	heardOnce: number;
	heardOnceShare: number;
	// Average plays per track.
	playsPerTrack: number;
	// The lists below are narrowed by ReportFilter.trackSearch.
	// Tracks ranked by time and by plays.
	byTime: List<TrackRow>;
	byPlays: List<TrackRow>;
	// False when the export has no album names (account data only): the album lists
	// are then empty.
	hasAlbums: boolean;
	albumsByTime: List<AlbumRow>;
	albumsByPlays: List<AlbumRow>;
	// Forgotten favourites: played at least 15 times, then not once in the last year
	// of the period. Most played first.
	forgotten: List<TrackRow>;
	// On repeat: tracks played 3 or more times in one day, most first.
	onRepeat: List<RepeatRow>;
};

// ---- Podcasts & more -----------------------------------------------------------------

// A podcast show or an audiobook.
export type GroupRow = {
	name: string;
	ms: number;
	plays: number;
	// Different episodes or chapters played.
	items: number;
	first: string | null;
	last: string | null;
};

// An episode or a chapter.
export type ItemRow = {
	name: string;
	// Its show or audiobook.
	group: string;
	ms: number;
	plays: number;
	last: string | null;
};

export type Podcasts = {
	// All the time listened, and the time on music and on podcasts.
	totalMs: number;
	musicMs: number;
	podcastMs: number;
	// Different shows, and episode plays.
	showsCount: number;
	episodePlays: number;
	// Share of episode streams played to the end; null without the extended history.
	episodesDoneRate: number | null;
	audiobookMs: number;
	audiobookStreams: number;
	// Video (of any kind of content).
	videoMs: number;
	videoStreams: number;
	// Time on each kind, one per year.
	yearly: { musicMs: number[]; podcastMs: number[]; audiobookMs: number[] };
	// Ranked by time. The audiobook lists are empty when there are none.
	shows: List<GroupRow>;
	episodes: List<ItemRow>;
	audiobooks: List<GroupRow>;
	chapters: List<ItemRow>;
};

// ---- Month by month, Discovery & loyalty, Records -----------------------------------------
// In these three, "artist" and "track" mean music while the filter shows every kind of
// content, so that a long podcast episode doesn't top every list. When the filter asks
// for podcasts or audiobooks, shows and episodes (or titles and chapters) take their
// place.

// A track or an album with its artist and the time on it.
export type TitleMs = { name: string; artist: string; ms: number };

export type MonthRow = {
	month: string;
	ms: number;
	plays: number;
	// Different artists and tracks that month.
	artists: number;
	tracks: number;
	// The most listened ones, by time. Null when nothing that month has a name.
	topArtist: Named | null;
	topTrack: TitleMs | null;
};

// How many months something was the most listened of. `artist` is "" for an artist.
export type Reign = { name: string; artist: string; months: number };

export type Timeline = {
	// The months with listening, newest first.
	months: MonthRow[];
	// One per year, newest first: the five most listened artists, tracks and albums
	// (albums need the extended history; the list is empty without it).
	years: {
		year: number;
		ms: number;
		artists: Named[];
		tracks: TitleMs[];
		albums: TitleMs[];
	}[];
	// The ten artists and tracks that topped the most months.
	artistReigns: Reign[];
	trackReigns: Reign[];
};

export type Discovery = {
	// Time on tracks in the very month they were first heard, and its share of the
	// time on named tracks. "First heard" looks at the whole history, not only the
	// period: the export's first month counts whole, since everything in it is new.
	newMs: number;
	newShare: number;
	// The same share, one per month: of that month's time on named tracks.
	monthlyNewShare: number[];
	// Different artists and tracks, one per month.
	monthlyArtists: number[];
	monthlyTracks: number[];
	// Share of the year's time that its ten most listened artists make up, one per year.
	yearlyTop10Share: number[];
	// One per year, newest first: how many artists were first heard that year, and the
	// five of them listened to the most since (ms is over the whole period).
	finds: { year: number; count: number; artists: Named[] }[];
	// Played 20 times or more, then not at all in the last year of the period. Most
	// listened first.
	dropped: List<{
		name: string;
		ms: number;
		plays: number;
		first: string | null;
		last: string | null;
	}>;
	// Artists who came back after 180 days or more away: the longest absence of each
	// (`from` is the last day before it, `to` the day they returned). Longest first.
	comebacks: List<{
		name: string;
		days: number;
		from: string;
		to: string;
		ms: number;
	}>;
	// Artists by the number of different months (and days) they were listened in.
	loyal: List<{
		name: string;
		months: number;
		days: number;
		ms: number;
		first: string | null;
		last: string | null;
	}>;
	// Artists played 5 times or more on a single day and never again.
	oneDay: List<{ name: string; day: string; plays: number; ms: number }>;
	// The groups Spotify sorts the listener into, artist by artist (Marquee.json in
	// the account data), from the most engaged to the least. Empty when the export
	// doesn't have that file.
	segments: Segment[];
};

export type Segment = {
	// As Spotify writes it: "Super Listeners", "Light listeners", …
	name: string;
	// Artists Spotify puts the listener in this segment for, how many of them were
	// played in the period, and for how long.
	artists: number;
	heard: number;
	ms: number;
	// Its artists, the most listened in the period first. `last` is null for one
	// with no stream in the period.
	rows: List<{
		name: string;
		ms: number;
		plays: number;
		last: string | null;
	}>;
};

// A stream and when it started ("YYYY-MM-DD HH:MM", local time).
export type Moment = { name: string; artist: string; at: string };

// The longest run of days in a row with a play. `artist` is "" for an artist.
export type StreakRow = {
	name: string;
	artist: string;
	days: number;
	from: string;
};

export type Records = {
	// The first and the last stream with a title. Null when none has one.
	first: Moment | null;
	last: Moment | null;
	// The 1st, 100th, 500th, 1,000th… play: its day and its track (name is "" when
	// that stream has no title). Only the ones reached.
	milestones: { n: number; day: string; name: string; artist: string }[];
	// The longest single stream.
	longestStream: {
		name: string;
		artist: string;
		ms: number;
		day: string;
	} | null;
	// The week (its Monday), the month ("YYYY-MM") and the year with the most time.
	biggestWeek: { when: string; ms: number };
	biggestMonth: { when: string; ms: number };
	biggestYear: { when: string; ms: number };
	// The days with the most plays, the most different artists and different tracks.
	mostPlaysDay: { day: string; count: number };
	mostArtistsDay: { day: string; count: number };
	mostTracksDay: { day: string; count: number };
	// The 50 biggest days spent on one artist.
	artistDays: { name: string; day: string; ms: number }[];
	// A track played 3 times or more in a row with nothing else in between: the 50
	// longest runs.
	loops: { name: string; artist: string; plays: number; day: string }[];
	// Runs of 3 days or more, longest first.
	artistStreaks: List<StreakRow>;
	trackStreaks: List<StreakRow>;
};

// ---- Skips & control (extended history only) --------------------------------------------

// Why streams started or ended.
export type Reason = {
	// Spotify's own word, such as "fwdbtn".
	reason: string;
	// The same in plain words ("forward button"); Spotify's word when it's a new one.
	label: string;
	count: number;
};

export type Skips = {
	// Streams from the extended history: what the rates below are out of.
	streams: number;
	skips: number;
	skipRate: number;
	// Streams played to the end.
	done: number;
	doneRate: number;
	// Streams shorter than 30 seconds, and their share of every stream.
	under30s: number;
	under30sRate: number;
	// Times a stream started with the back button.
	backButton: number;
	// Average length of a stream.
	averageMs: number;
	// Skip rate, one per month.
	monthlySkipRate: number[];
	// Skip rate by hour of the day (24) and by weekday (7, Monday first).
	hourlySkipRate: number[];
	weekdaySkipRate: number[];
	// The ten most common ways streams started and ended, most common first.
	starts: Reason[];
	ends: Reason[];
	// Streams by length: 0 s, under 5 s, 5 to 30 s, 30 to 60 s, 1 to 2 min, 2 to 3,
	// 3 to 4, 4 to 5, 5 to 10, over 10 min.
	lengthHistogram: number[];
	// Tracks skipped 3 times or more, most skipped first.
	mostSkipped: List<{
		name: string;
		artist: string;
		skips: number;
		streams: number;
		rate: number;
	}>;
	// Never skipped in 20 plays or more, most played first.
	neverSkipped: List<{
		name: string;
		artist: string;
		plays: number;
		ms: number;
	}>;
	// Artists with 100 streams or more, highest skip rate first.
	artists: List<{
		name: string;
		rate: number;
		skips: number;
		streams: number;
		ms: number;
	}>;
};

// ---- Shuffle (extended history only) ---------------------------------------------------

// Streams, and how many of them were skipped.
export type SkipSplit = { streams: number; skips: number; rate: number };

export type Shuffle = {
	// Streams from the extended history, those on shuffle, and their share.
	streams: number;
	shuffled: number;
	rate: number;
	// Skips with shuffle on, and with it off.
	on: SkipSplit;
	off: SkipSplit;
	// Share of streams on shuffle, one per month and one per year.
	monthlyRate: number[];
	yearlyRate: number[];
	// The same by hour of the day (24).
	hourlyRate: number[];
	// The same per kind of device, most listened device first.
	byDevice: { name: string; rate: number }[];
};

// ---- Devices (extended history only) ---------------------------------------------------

export type Devices = {
	// All the time listened (what each device's share is out of).
	totalMs: number;
	// Kinds of device ("Windows", "Android", "TV"), most listened first.
	families: {
		name: string;
		ms: number;
		streams: number;
		skipRate: number;
		shuffleRate: number;
		first: string | null;
		last: string | null;
		// Time on it, one per year.
		yearlyMs: number[];
		// Time on it in each hour of the day (24).
		hourlyMs: number[];
	}[];
	// Every device Spotify recorded, most listened first.
	platforms: List<{
		// A short description, such as "Android · acme Phone-1".
		label: string;
		// Its kind: one of the names in `families`.
		family: string;
		ms: number;
		streams: number;
		first: string | null;
		last: string | null;
	}>;
};

// ---- Countries (extended history only) -------------------------------------------------

export type Countries = {
	// How many countries.
	count: number;
	// The one with the most listening. Null when no stream has a country.
	top: Named | null;
	// Times the country changed from one stream to the next.
	moves: number;
	// Every country, most listened first.
	rows: {
		// The two-letter code Spotify stored, and "Portugal (PT)" (or the code alone
		// when it isn't a known one).
		code: string;
		name: string;
		ms: number;
		streams: number;
		// Days with listening there.
		days: number;
		first: string | null;
		last: string | null;
		// The most listened artist there (music only).
		topArtist: string | null;
	}[];
	// Stays: runs of streams in the same country, newest first.
	stays: List<{
		from: string;
		to: string;
		days: number;
		code: string;
		name: string;
		ms: number;
		streams: number;
	}>;
};

// ---- Offline & private (extended history only) -----------------------------------------

// Some of the listening: its time, its streams, and its first and last day (null
// when there's none).
export type Span = {
	ms: number;
	streams: number;
	first: string | null;
	last: string | null;
};

export type OfflinePrivate = {
	// All the time listened (what the shares are out of).
	totalMs: number;
	offline: Span;
	// Private sessions. Empty when the filter leaves them out.
	private: Span;
	// Time offline and in private sessions, one per year.
	yearlyOfflineMs: number[];
	yearlyPrivateMs: number[];
};

// ---- Library & playlists ---------------------------------------------------------------
// About the whole export: the period and content of the filter don't change it.

export type PlaylistRow = {
	// Its place in the list: pass it as ReportFilter.playlist.
	index: number;
	name: string;
	// Tracks in it, and how many of them appear in the history.
	tracks: number;
	played: number;
	// Different artists in it.
	artists: number;
	// Time and plays of its tracks, over the whole history.
	ms: number;
	plays: number;
	// The date Spotify gives, as written in the export.
	lastModified: string;
	followers: number;
	// Tracks added to it and taken out of it over time, from its change history
	// (0 and 0 without one). Episodes and local files aren't counted.
	added: number;
	removed: number;
};

export type Library = {
	// Playlists, and the tracks in all of them together.
	playlistCount: number;
	playlistTracks: number;
	// Saved tracks: how many, how many appear in the history, how many never do, and
	// the time listened to them.
	savedTracks: number;
	savedPlayed: number;
	savedNeverPlayed: number;
	savedMs: number;
	savedAlbums: number;
	followedArtists: number;
	savedShows: number;
	// Tracks and artists the visitor hid.
	hiddenTracks: number;
	hiddenArtists: number;
	// The playlists, by name.
	playlists: List<PlaylistRow>;
	// The playlist picked with ReportFilter.playlist, with its tracks in order (`added`
	// is the date as written in the export). Null when none is picked.
	selected: {
		index: number;
		name: string;
		// What the visitor wrote about it; "" when nothing.
		description: string;
		// Tracks of it that were never played.
		neverPlayed: number;
		// The artists with the most tracks in it (at most ten), and the tracks added
		// per year, oldest first (`name` is the year; empty without dates).
		artists: { name: string; tracks: number }[];
		addedYears: { name: string; tracks: number }[];
		// ms, plays and last (the last day played, in UTC) are over the whole history.
		tracks: List<{
			name: string;
			artist: string;
			album: string;
			added: string;
			ms: number;
			plays: number;
			last: string | null;
		}>;
	} | null;
	// Saved tracks, most listened first. ms is 0 for the ones never played.
	saved: List<{
		name: string;
		artist: string;
		album: string;
		ms: number;
		plays: number;
	}>;
	// Tracks that are in two playlists or more, the most shared first. `names` has the
	// first five of those playlists.
	shared: List<{
		name: string;
		artist: string;
		playlists: number;
		names: string[];
	}>;
	// The 50 pairs of playlists with the most tracks in common. `share` is out of the
	// smaller playlist's tracks.
	overlaps: { a: string; b: string; shared: number; share: number }[];
	// Tracks added to playlists per month, from the first month with a date to the
	// last, gaps included. Both empty when the export gives no dates.
	added: { months: string[]; tracks: number[] };
	// Tracks added to and taken out of playlists per month, from the playlists' change
	// histories, gaps included. All empty when the export has no history.
	changes: { months: string[]; added: number[]; removed: number[] };
	// Whether any playlist, listed in `playlists` or not, has a follower.
	hasFollowers: boolean;
	// Artists by how many different tracks of theirs are in playlists.
	playlistArtists: List<{ name: string; tracks: number; playlists: number }>;
	// Tracks played 10 times or more that are in no playlist and not saved, most
	// played first.
	unsaved: List<{ name: string; artist: string; ms: number; plays: number }>;
};

// ---- Your data -------------------------------------------------------------------------
// What was read from the zips and folders opened. About the whole export.

export type FileRow = {
	// The file's name with its folder, shortened.
	name: string;
	// Its size unpacked, and the records taken from it.
	bytes: number;
	records: number;
	// Read, left unopened (not a file the app uses), or refused.
	status: "read" | "ignored" | "rejected";
	// What it was read as, why it isn't used, or why it was refused.
	detail: string;
};

export type Data = {
	kind: ExportKind;
	// Streams kept.
	streams: number;
	// Records read from the extended history and from the account data.
	extendedRecords: number;
	accountRecords: number;
	filesRead: number;
	filesIgnored: number;
	filesRejected: number;
	// Entries in the zips (folders included) plus the files in the folders.
	entriesTotal: number;
	// Identical records removed.
	duplicatesRemoved: number;
	// Account-data streams dropped because the extended history covers their dates.
	overlapDropped: number;
	// Records that couldn't be read.
	badRecords: number;
	// Streams left out because the most the engine keeps (5,000,000) was reached.
	overLimit: number;
	// Playlists left out because another export opened with this one has the same
	// playlist, changed more recently.
	playlistsMerged: number;
	// Library files and listener-group files read beyond the first of each, when
	// several exports were opened together: the last one read is the one shown.
	librariesReplaced: number;
	segmentsReplaced: number;
	// Streams of zero length (kept; they add no time).
	zeroMs: number;
	// Streams with no title (kept in the totals only).
	noContent: number;
	// Every file in the export: the ones left out first, then the ones read, each in
	// the order the engine met them (a zip's own order; a folder's files by path).
	files: FileRow[];
};

// ---- Messages between the page and the worker ------------------------------------------
// Used by engine.ts and engineWorker.ts only; the screens call engine.ts.

// One file of an unpacked export: where it sits inside what the visitor picked
// ("my_spotify_data/Spotify Account Data/Playlist1.json") and the browser's handle to
// it. A File is a handle, not the contents: nothing is read until someone asks.
export type ExportFile = { path: string; file: File };

// What is opened as one export: zips, and the files of unpacked folders. Spotify sends
// the account data and the extended streaming history apart, so there may be several.
export type ExportSources = { zips: File[]; files: ExportFile[] };

export type EngineRequest =
	// Handles only. The worker reads each zip, and of the files only the ones the
	// engine asks for.
	| ({ id: number; type: "load" } & ExportSources)
	| { id: number; type: "report"; filter: ReportFilter };

export type EngineReply =
	// `result` is a Summary for "load", a Report for "report".
	| { id: number; ok: true; result: unknown }
	// `error` can be shown to the visitor. `fatal` means the engine crashed and its
	// worker must be replaced.
	| { id: number; ok: false; error: string; fatal: boolean };

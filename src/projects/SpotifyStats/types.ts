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
	| "time"
	| "habits"
	| "artists"
	| "tracks"
	| "podcasts"
	| "skips"
	| "shuffle"
	| "devices"
	| "countries"
	| "offlinePrivate"
	| "library"
	| "data";

// Which export was opened: the extended streaming history, the account data, or both
// in one zip or folder.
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
	// When the first and the last stream started, in Unix seconds.
	firstStart: number;
	lastStart: number;
	counts: SummaryCounts;
	// All thirteen views, in order.
	views: ViewInfo[];
};

// ---- What a report is asked for --------------------------------------------------

export type Period = "all" | "last30" | "last365" | "year" | "custom";
export type Content = "all" | "music" | "podcasts" | "audiobooks";

// Every field is optional. The first five choose which streams count; changing only
// the others (searches, picks, views, limit) reuses the numbers already computed.
export type ReportFilter = {
	// An IANA name such as "Europe/Lisbon" (see localTimeZone in engine.ts). Decides
	// where days and hours begin. Default "UTC".
	timeZone?: string;
	// "all" (default), the last 30 or 365 days of the export, one calendar year (give
	// `year`), or "custom" (give `from` and `to`).
	period?: Period;
	// The year, when period is "year". Report.range.years lists the ones with data.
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
	time?: Time;
	habits?: Habits;
	artists?: Artists;
	tracks?: Tracks;
	podcasts?: Podcasts;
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
	// Artists and shows heard for the first time that year.
	newArtists: number;
	// The most listened artist, track and album of the year, by time. Null when the
	// export has no such name for that year (albums need the extended history).
	topArtist: string | null;
	topTrack: { name: string; artist: string } | null;
	topAlbum: string | null;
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
	// Artists and shows heard for the first time, one per month.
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
	}[];
	// Every device Spotify recorded, most listened first.
	platforms: List<{
		// A short description, such as "Android phone (Phone-1)".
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
		tracks: List<{
			name: string;
			artist: string;
			album: string;
			added: string;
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
};

// ---- Your data -------------------------------------------------------------------------
// What was read from the zip or folder. About the whole export.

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
	// Entries in the zip (folders included), or files in the folder.
	entriesTotal: number;
	// Identical records removed.
	duplicatesRemoved: number;
	// Account-data streams dropped because the extended history covers their dates.
	overlapDropped: number;
	// Records that couldn't be read.
	badRecords: number;
	// Streams of zero length (kept; they add no time).
	zeroMs: number;
	// Streams with no title (kept in the totals only).
	noContent: number;
	// Every file in the export: the ones left out first, then the ones read, each in
	// the zip's order (a folder's files are ordered by path).
	files: FileRow[];
};

// ---- Messages between the page and the worker ------------------------------------------
// Used by engine.ts and engineWorker.ts only; the screens call engine.ts.

// One file of an unpacked export: where it sits inside what the visitor picked
// ("my_spotify_data/Spotify Account Data/Playlist1.json") and the browser's handle to
// it. A File is a handle, not the contents: nothing is read until someone asks.
export type ExportFile = { path: string; file: File };

export type EngineRequest =
	// `bytes` is the zip, transferred (not copied) to the worker.
	| { id: number; type: "load"; bytes: ArrayBuffer }
	// An unpacked export. The worker reads only the files the engine asks for.
	| { id: number; type: "loadFolder"; files: ExportFile[] }
	| { id: number; type: "report"; filter: ReportFilter };

export type EngineReply =
	// `result` is a Summary for "load" and "loadFolder", a Report for "report".
	| { id: number; ok: true; result: unknown }
	// `error` can be shown to the visitor. `fatal` means the engine crashed and its
	// worker must be replaced.
	| { id: number; ok: false; error: string; fatal: boolean };

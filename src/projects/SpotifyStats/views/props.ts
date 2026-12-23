// What every view component is given. All seventeen follow this one convention:
//
//   export function ArtistsView({ data, report, summary, query, setQuery, loading }:
//       ViewProps<"artists">) { … }
//
// - `data` is the view's own part of the report (report.artists for "artists"), always
//   present: the shell shows its own message instead of the view when the report has
//   nothing for it (an empty period, or an export that can't fill it).
// - `report` has what's shared: `years` and `months` (the labels of every "one per
//   year" and "one per month" array), `filter` (the period and content in use),
//   `range` and `hasExtended`.
// - `summary` describes the whole export, before any filter.
// - `query` holds the parts of the filter a view may change: its searches, the artist
//   or playlist picked, and the lists' limit. `setQuery({ artistSearch: "abba" })`
//   changes some of them and asks the engine for a new report; until it arrives the
//   view keeps the old `data` and `loading` is true. SearchBox already waits for the
//   typing to pause before calling back.
// - Anything else a view lets the visitor choose (rank by time or plays, a chart's
//   grouping) is the view's own useState. A view starts afresh each time it's opened.
//
// Views draw with the building blocks in ../widgets and write values with ../format.
// Every name in `data` comes from the export: pass it to those as plain text, and
// never into HTML, a link or a style.
import type {
	Report,
	ReportFilter,
	Summary,
	ViewId,
} from "@/projects/SpotifyStats/types";

export type ViewQuery = Pick<
	ReportFilter,
	"artistSearch" | "trackSearch" | "artist" | "playlist" | "limit"
>;

export type ViewProps<Id extends ViewId = ViewId> = {
	data: NonNullable<Report[Id]>;
	report: Report;
	summary: Summary;
	query: ViewQuery;
	setQuery: (changes: Partial<ViewQuery>) => void;
	loading: boolean;
};

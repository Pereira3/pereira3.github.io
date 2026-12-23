import { useState } from "react";
import { NONE, count, date, num, pct } from "@/projects/SpotifyStats/format";
import type { AlbumRow, TrackRow } from "@/projects/SpotifyStats/types";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	DataTable,
	Note,
	RankedList,
	SearchBox,
	Section,
	Segmented,
	StatCards,
} from "@/projects/SpotifyStats/widgets";
import type { Column } from "@/projects/SpotifyStats/widgets";

type Tab = "tracks" | "albums" | "forgotten" | "repeat";
type Rank = "time" | "plays";

const TABS: { id: Tab; label: string }[] = [
	{ id: "tracks", label: "Tracks" },
	{ id: "albums", label: "Albums" },
	{ id: "forgotten", label: "Forgotten favourites" },
	{ id: "repeat", label: "On repeat" },
];

const RANKS: { id: Rank; label: string }[] = [
	{ id: "time", label: "Time" },
	{ id: "plays", label: "Plays" },
];

const TITLES: Record<Tab, string> = {
	tracks: "Tracks",
	albums: "Albums",
	forgotten: "Forgotten favourites",
	repeat: "On repeat",
};

const NOTES: Partial<Record<Tab, string>> = {
	forgotten:
		"Tracks you played at least 15 times and then not once in the last year of this period.",
	repeat: "The most times you played one track in a single day (3 or more).",
};

// Two tracks can share a title, so the artist and the place are part of the key.
const nameKey = (row: { name: string; artist: string }, index: number) =>
	`${index} ${row.name} ${row.artist}`;

// Tracks & albums: the headline numbers, then one list at a time (tracks, albums,
// forgotten favourites or tracks played on repeat), all narrowed by one search.
export function TracksView({
	data,
	report,
	query,
	setQuery,
}: ViewProps<"tracks">) {
	const [tab, setTab] = useState<Tab>("tracks");
	const [rank, setRank] = useState<Rank>("time");
	const searching = Boolean(query.trackSearch);
	const nothing = searching
		? "Nothing matches that search."
		: "Nothing to list in this period.";

	const tracks = rank === "time" ? data.byTime : data.byPlays;
	const albums = rank === "time" ? data.albumsByTime : data.albumsByPlays;
	const shownTotal = {
		tracks: tracks.total,
		albums: albums.total,
		forgotten: data.forgotten.total,
		repeat: data.onRepeat.total,
	}[tab];

	const dates: Column<TrackRow | AlbumRow>[] = [
		{ header: "First", cell: (row) => date(row.first) },
		{ header: "Last", cell: (row) => date(row.last) },
	];
	// Skipped and finished are only marked in the extended history.
	const rates: Column<TrackRow>[] = report.hasExtended
		? [
				{
					header: "Skipped",
					cell: (row) =>
						row.skipRate === null ? NONE : pct(row.skipRate),
					align: "end",
				},
				{
					header: "Finished",
					cell: (row) =>
						row.doneRate === null ? NONE : pct(row.doneRate),
					align: "end",
				},
			]
		: [];

	return (
		<>
			<StatCards
				items={[
					{ label: "Different tracks", value: num(data.tracks) },
					// Album names only come with the extended history.
					...(data.hasAlbums
						? [
								{
									label: "Different albums",
									value: num(data.albums),
								},
							]
						: []),
					...(data.mostPlayed
						? [
								{
									label: "Most played",
									value: data.mostPlayed.name,
									detail: `${data.mostPlayed.artist} · ${count(data.mostPlayed.plays, "play")}`,
								},
							]
						: []),
					...(data.mostInOneDay
						? [
								{
									label: "Most in one day",
									value: data.mostInOneDay.name,
									detail: `${data.mostInOneDay.artist} · ${count(data.mostInOneDay.plays, "play")} on ${date(data.mostInOneDay.day)}`,
								},
							]
						: []),
					{
						label: "Heard only once",
						value: num(data.heardOnce),
						detail: `${pct(data.heardOnceShare)} of all tracks`,
					},
					{
						label: "Plays per track",
						value: data.playsPerTrack.toFixed(1),
						detail: "on average",
					},
				]}
			/>

			<Section
				title={TITLES[tab]}
				note={NOTES[tab]}
				controls={
					<>
						<Segmented
							label="List"
							options={TABS}
							value={tab}
							onChange={setTab}
						/>
						{(tab === "tracks" || tab === "albums") && (
							<Segmented
								label="Rank by"
								options={RANKS}
								value={rank}
								onChange={setRank}
							/>
						)}
						<SearchBox
							label="Search titles and artists"
							value={query.trackSearch ?? ""}
							onChange={(text) =>
								setQuery({ trackSearch: text || undefined })
							}
						/>
						<ListLimit
							query={query}
							setQuery={setQuery}
							totals={[shownTotal]}
						/>
					</>
				}
			>
				{tab === "tracks" && (
					<RankedList
						// A fresh table for each order, so "Show more" starts over.
						key={rank}
						label={`Tracks by ${rank}`}
						rows={tracks.rows}
						total={tracks.total}
						by={rank}
						nameTitle="Track"
						sub={(row) => row.artist}
						rowKey={nameKey}
						extra={[...dates, ...rates]}
						empty={nothing}
					/>
				)}

				{tab === "albums" &&
					(data.hasAlbums ? (
						<RankedList
							key={rank}
							label={`Albums by ${rank}`}
							rows={albums.rows}
							total={albums.total}
							by={rank}
							nameTitle="Album"
							sub={(row) => row.artist}
							rowKey={nameKey}
							extra={dates}
							empty={nothing}
						/>
					) : (
						<Note>
							Album names are only in the extended streaming
							history, which this export doesn&apos;t have.
						</Note>
					))}

				{tab === "forgotten" && (
					<RankedList
						label="Forgotten favourites, most played first"
						rows={data.forgotten.rows}
						total={data.forgotten.total}
						by="plays"
						nameTitle="Track"
						sub={(row) => row.artist}
						rowKey={nameKey}
						extra={[
							{ header: "First", cell: (row) => date(row.first) },
							{
								header: "Last played",
								cell: (row) => date(row.last),
							},
						]}
						empty={
							searching
								? nothing
								: "No forgotten favourites: nothing played 15 times or more went unplayed for the last year."
						}
					/>
				)}

				{tab === "repeat" && (
					<DataTable
						label="Tracks played the most times in one day"
						rows={data.onRepeat.rows}
						total={data.onRepeat.total}
						rowKey={nameKey}
						rank
						bar={(row) => row.plays}
						columns={[
							{
								header: "Track",
								cell: (row) => row.name,
								sub: (row) => row.artist,
							},
							{
								header: "Plays that day",
								cell: (row) => num(row.plays),
								align: "end",
							},
							{ header: "Date", cell: (row) => date(row.day) },
						]}
						empty={
							searching
								? nothing
								: "No track was played 3 times or more in one day."
						}
					/>
				)}
			</Section>
		</>
	);
}

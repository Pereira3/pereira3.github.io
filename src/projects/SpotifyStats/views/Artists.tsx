import { useState } from "react";
import {
	NONE,
	count,
	date,
	hours,
	month,
	num,
	pct,
	share,
} from "@/projects/SpotifyStats/format";
import type { ArtistRow, TrackRow } from "@/projects/SpotifyStats/types";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import { useShowPicked } from "@/projects/SpotifyStats/views/useShowPicked";
import {
	BarChart,
	Note,
	RankedList,
	SearchBox,
	Section,
	Segmented,
	StatCards,
} from "@/projects/SpotifyStats/widgets";
import type { Column } from "@/projects/SpotifyStats/widgets";

type Rank = "time" | "plays";

const RANKS: { id: Rank; label: string }[] = [
	{ id: "time", label: "Time" },
	{ id: "plays", label: "Plays" },
];

// Artists: how concentrated the listening is, every artist ranked (with a search),
// one picked artist year by year with their tracks, the top artists across the years,
// and how many new ones each month brought.
export function ArtistsView({
	data,
	report,
	query,
	setQuery,
	loading,
}: ViewProps<"artists">) {
	// What the chart of first hearings counts, which follows what is shown.
	const newNames = {
		all: "Artists and shows",
		music: "Artists",
		podcasts: "Shows",
		audiobooks: "Audiobooks",
	}[report.filter.content];
	const [rank, setRank] = useState<Rank>("time");
	const list = rank === "time" ? data.byTime : data.byPlays;
	const years = report.years.map(String);
	const { selected } = data;
	const searching = Boolean(query.artistSearch);
	const [detailRef, expectDetail] = useShowPicked<HTMLElement>(selected?.id);

	const artistColumns: Column<ArtistRow>[] = [
		{ header: "Tracks", cell: (row) => num(row.tracks), align: "end" },
		{ header: "Years", cell: (row) => num(row.years), align: "end" },
		{ header: "First", cell: (row) => date(row.first) },
		{ header: "Last", cell: (row) => date(row.last) },
		// Skips are only marked in the extended history.
		...(report.hasExtended
			? [
					{
						header: "Skipped",
						cell: (row: ArtistRow) =>
							row.skipRate === null ? NONE : pct(row.skipRate),
						align: "end" as const,
					},
				]
			: []),
	];

	const trackColumns: Column<TrackRow>[] = [
		{ header: "First", cell: (row) => date(row.first) },
		{ header: "Last", cell: (row) => date(row.last) },
		...(report.hasExtended
			? [
					{
						header: "Skipped",
						cell: (row: TrackRow) =>
							row.skipRate === null ? NONE : pct(row.skipRate),
						align: "end" as const,
					},
				]
			: []),
	];

	return (
		<>
			<StatCards
				items={[
					{
						label: "Artists",
						value: num(data.count),
						detail: `${hours(data.musicMs)} of music`,
					},
					{
						label: "Top artist's share",
						value: pct(data.topShare),
						detail: data.topName ?? undefined,
					},
					{
						label: "Top 10 share",
						value: pct(data.top10Share),
						detail: "of music time",
					},
					{
						label: "Top 100 share",
						value: pct(data.top100Share),
						detail: "of music time",
					},
					{
						label: "Half your time",
						value: count(data.halfCount, "artist"),
						detail:
							data.halfCount === 1
								? "makes up 50% of music time"
								: "make up 50% of music time",
					},
					{
						label: "Heard every year",
						value: num(data.everyYear),
						detail: "artists present in each year",
					},
					{
						label: "One-track artists",
						value: num(data.oneTrack),
						detail: `${share(data.oneTrack, data.count)} of all artists`,
					},
				]}
			/>

			<Section
				title="All artists"
				note="Choose an artist's name to see them year by year, with their tracks. Choose it again to close that."
				controls={
					<>
						<Segmented
							label="Rank by"
							options={RANKS}
							value={rank}
							onChange={setRank}
						/>
						<SearchBox
							label="Search artists"
							value={query.artistSearch ?? ""}
							onChange={(text) =>
								setQuery({ artistSearch: text || undefined })
							}
						/>
						<ListLimit
							query={query}
							setQuery={setQuery}
							totals={[list.total]}
						/>
					</>
				}
			>
				<RankedList
					// A fresh table for each order, so "Show more" starts over.
					key={rank}
					label={`Artists by ${rank}`}
					rows={list.rows}
					total={list.total}
					by={rank}
					nameTitle="Artist"
					rowKey={(row) => row.id}
					extra={artistColumns}
					onPick={(row) => {
						const closing = query.artist === row.id;
						expectDetail(!closing);
						setQuery({ artist: closing ? undefined : row.id });
					}}
					picked={(row) => row.id === query.artist}
					empty={
						searching
							? "No artist's name contains that text."
							: "No music in this period."
					}
				/>
			</Section>

			{selected ? (
				<>
					<Section ref={detailRef} title={`${selected.name} by year`}>
						<BarChart
							label={`Hours of ${selected.name} per year`}
							labels={years}
							values={selected.yearlyMs}
							unit="duration"
							labelTitle="Year"
							height={200}
						/>
					</Section>
					<Section title={`Tracks by ${selected.name}`}>
						<RankedList
							// Each artist's list starts at its own first page.
							key={selected.id}
							label={`Tracks by ${selected.name}, by time`}
							rows={selected.tracks.rows}
							total={selected.tracks.total}
							nameTitle="Track"
							rowKey={(row, index) => `${index} ${row.name}`}
							pageSize={10}
							extra={trackColumns}
							empty="No tracks of theirs in this period."
						/>
					</Section>
				</>
			) : (
				// An artist stays picked when the period changes, and may have nothing
				// in the new one.
				query.artist !== undefined &&
				!loading && (
					<Note>
						The artist you chose has no plays in this period.
					</Note>
				)
			)}

			{years.length > 1 && data.acrossYears.length > 0 && (
				<Section
					title="Top artists across the years"
					note="The eight most listened artists, and the time on each in every year."
				>
					<BarChart
						label="Hours of the top artists per year"
						labels={years}
						series={data.acrossYears.map((artist) => ({
							name: artist.name,
							values: artist.yearlyMs,
						}))}
						unit="duration"
						labelTitle="Year"
						height={280}
					/>
				</Section>
			)}

			<Section title={`${newNames} heard for the first time, per month`}>
				<BarChart
					label={`New ${newNames.toLowerCase()} per month`}
					labels={report.months.map(month)}
					values={data.newPerMonth}
					unit="count"
					labelTitle="Month"
					valueTitle="New"
				/>
			</Section>
		</>
	);
}

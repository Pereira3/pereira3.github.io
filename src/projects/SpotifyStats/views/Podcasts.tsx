import {
	NONE,
	count,
	date,
	hours,
	num,
	pct,
	share,
} from "@/projects/SpotifyStats/format";
import type { GroupRow, ItemRow } from "@/projects/SpotifyStats/types";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	RankedList,
	Section,
	ShareBar,
	StatCards,
} from "@/projects/SpotifyStats/widgets";
import type { Column } from "@/projects/SpotifyStats/widgets";

// The extra columns of a list of shows or audiobooks: `items` names what they hold.
function groupColumns(items: string): Column<GroupRow>[] {
	return [
		{ header: items, cell: (row) => num(row.items), align: "end" },
		{ header: "First", cell: (row) => date(row.first) },
		{ header: "Last", cell: (row) => date(row.last) },
	];
}

const itemColumns: Column<ItemRow>[] = [
	{ header: "Last", cell: (row) => date(row.last) },
];

// Two shows can have an episode of the same name, so the place is part of the key.
const itemKey = (row: ItemRow, index: number) =>
	`${index} ${row.name} ${row.group}`;

// Podcasts & more: how the time splits between music, podcasts and audiobooks, now
// and year by year, then the shows and episodes, and the audiobooks and chapters when
// there are any.
export function PodcastsView({
	data,
	report,
	query,
	setQuery,
}: ViewProps<"podcasts">) {
	const hasBooks =
		data.audiobooks.rows.length > 0 ||
		data.chapters.rows.length > 0 ||
		data.audiobookMs > 0;

	return (
		<>
			<StatCards
				items={[
					{
						label: "Podcast time",
						value: hours(data.podcastMs),
						detail: `${share(data.podcastMs, data.totalMs)} of all listening`,
					},
					{
						label: "Shows",
						value: num(data.showsCount),
						detail: count(data.episodePlays, "episode play"),
					},
					{
						label: "Episodes finished",
						// Only the extended history says how a stream ended.
						value:
							data.episodesDoneRate === null
								? NONE
								: pct(data.episodesDoneRate),
						detail:
							data.episodesDoneRate === null
								? "needs the extended history"
								: "played to the end",
					},
					{
						label: "Audiobook time",
						value: hours(data.audiobookMs),
						detail: count(data.audiobookStreams, "stream"),
					},
					{
						label: "Video",
						value: hours(data.videoMs),
						detail: count(data.videoStreams, "video stream"),
					},
					{
						label: "Music time",
						value: hours(data.musicMs),
						detail: `${share(data.musicMs, data.totalMs)} of all listening`,
					},
				]}
			/>

			<Section title="What you listen to">
				<ShareBar
					label="Listening time by kind"
					// Always the same three in the same order, so each keeps its color.
					parts={[
						{ name: "Music", value: data.musicMs },
						{ name: "Podcasts", value: data.podcastMs },
						{ name: "Audiobooks", value: data.audiobookMs },
					]}
					format={hours}
				/>
			</Section>

			<Section title="Music, podcasts and audiobooks by year">
				<BarChart
					label="Hours of music, podcasts and audiobooks per year"
					labels={report.years.map(String)}
					series={[
						{ name: "Music", values: data.yearly.musicMs },
						{ name: "Podcasts", values: data.yearly.podcastMs },
						{ name: "Audiobooks", values: data.yearly.audiobookMs },
					]}
					unit="duration"
					labelTitle="Year"
					height={240}
				/>
			</Section>

			<Section
				title="Shows"
				controls={
					<ListLimit
						query={query}
						setQuery={setQuery}
						totals={[
							data.shows.total,
							data.episodes.total,
							data.audiobooks.total,
							data.chapters.total,
						]}
					/>
				}
			>
				<RankedList
					label="Podcast shows by time"
					rows={data.shows.rows}
					total={data.shows.total}
					nameTitle="Show"
					rowKey={(row, index) => `${index} ${row.name}`}
					pageSize={10}
					extra={groupColumns("Episodes")}
					empty="No podcasts in this period."
				/>
			</Section>

			{data.episodes.rows.length > 0 && (
				<Section title="Episodes">
					<RankedList
						label="Podcast episodes by time"
						rows={data.episodes.rows}
						total={data.episodes.total}
						nameTitle="Episode"
						sub={(row) => row.group}
						rowKey={itemKey}
						pageSize={10}
						extra={itemColumns}
					/>
				</Section>
			)}

			{hasBooks && (
				<>
					<Section title="Audiobooks">
						<RankedList
							label="Audiobooks by time"
							rows={data.audiobooks.rows}
							total={data.audiobooks.total}
							nameTitle="Audiobook"
							rowKey={(row, index) => `${index} ${row.name}`}
							pageSize={10}
							extra={groupColumns("Chapters")}
							empty="No audiobook titles to list."
						/>
					</Section>
					{data.chapters.rows.length > 0 && (
						<Section title="Chapters">
							<RankedList
								label="Audiobook chapters by time"
								rows={data.chapters.rows}
								total={data.chapters.total}
								nameTitle="Chapter"
								sub={(row) => row.group}
								rowKey={itemKey}
								pageSize={10}
								extra={itemColumns}
							/>
						</Section>
					)}
				</>
			)}
		</>
	);
}

import { count, dur, month, num } from "@/projects/SpotifyStats/format";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	Columns,
	DataTable,
	Note,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";
import type { Reign } from "@/projects/SpotifyStats/types";

// The middle value of a list of numbers: what a typical month looks like.
function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function Reigns({
	label,
	rows,
	title,
}: {
	label: string;
	rows: Reign[];
	title: string;
}) {
	return (
		<DataTable
			label={label}
			rows={rows}
			rowKey={(row, index) => `${index} ${row.name}`}
			rank
			bar={(row) => row.months}
			pageSize={0}
			columns={[
				{
					header: title,
					cell: (row) => row.name,
					sub: (row) => row.artist,
				},
				{
					header: "Months at the top",
					cell: (row) => num(row.months),
					align: "end",
				},
			]}
			empty="Nothing in this period has a name."
		/>
	);
}

// Month by month: what each month was made of (its time, its variety and its most
// listened artist and track), who topped the most months, and the top five of every
// year.
export function TimelineView({ data, report }: ViewProps<"timeline">) {
	const artist = data.artistReigns[0];
	const track = data.trackReigns[0];
	// One row per year and place: a year's five artists, tracks and albums side by side.
	const places = data.years.flatMap((year) =>
		[0, 1, 2, 3, 4]
			.filter(
				(place) =>
					year.artists[place] ??
					year.tracks[place] ??
					year.albums[place],
			)
			.map((place) => ({ year: year.year, place })),
	);
	const byYear = new Map(data.years.map((year) => [year.year, year]));
	const hasAlbums = data.years.some((year) => year.albums.length > 0);

	return (
		<>
			<StatCards
				items={[
					{
						label: "Months with listening",
						value: num(data.months.length),
					},
					{
						label: "Most months at the top",
						value: artist?.name ?? "–",
						detail: artist
							? `the top artist of ${count(artist.months, "month")}`
							: undefined,
					},
					{
						label: "Track with most months at the top",
						value: track?.name ?? "–",
						detail: track
							? `${track.artist}, ${count(track.months, "month")}`
							: undefined,
					},
					{
						label: "Artists in a typical month",
						value: num(
							median(data.months.map((row) => row.artists)),
						),
						detail: `${num(median(data.months.map((row) => row.tracks)))} different tracks`,
					},
				]}
			/>

			<Section
				title="Every month"
				note="Newest first. The top artist and track are the ones with the most time that month."
			>
				<DataTable
					label="Every month: its time, its variety and its top artist and track"
					rows={data.months}
					rowKey={(row) => row.month}
					bar={(row) => row.ms}
					pageSize={12}
					columns={[
						{ header: "Month", cell: (row) => month(row.month) },
						{
							header: "Time",
							cell: (row) => dur(row.ms),
							align: "end",
						},
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Artists",
							cell: (row) => num(row.artists),
							align: "end",
						},
						{
							header: "Tracks",
							cell: (row) => num(row.tracks),
							align: "end",
						},
						{
							header: "Top artist",
							cell: (row) => row.topArtist?.name ?? "–",
							sub: (row) =>
								row.topArtist && dur(row.topArtist.ms),
						},
						{
							header: "Top track",
							cell: (row) => row.topTrack?.name ?? "–",
							sub: (row) => row.topTrack?.artist,
						},
					]}
				/>
			</Section>

			<Columns>
				<Section
					title="Artists that topped the most months"
					note="How many months each was your most listened artist."
				>
					<Reigns
						label="Artists by the number of months they were the most listened"
						rows={data.artistReigns}
						title="Artist"
					/>
				</Section>
				<Section
					title="Tracks that topped the most months"
					note="How many months each was your most listened track."
				>
					<Reigns
						label="Tracks by the number of months they were the most listened"
						rows={data.trackReigns}
						title="Track"
					/>
				</Section>
			</Columns>

			<Section
				title="The top five of each year"
				note="By time listened, newest year first."
			>
				<DataTable
					label="The five most listened artists, tracks and albums of each year"
					rows={places}
					rowKey={(row) => `${row.year} ${row.place}`}
					pageSize={10}
					columns={[
						{
							header: "Year",
							cell: (row) => String(row.year),
						},
						{
							header: "#",
							cell: (row) => String(row.place + 1),
							align: "end",
						},
						{
							header: "Artist",
							cell: (row) =>
								byYear.get(row.year)?.artists[row.place]
									?.name ?? "–",
							sub: (row) => {
								const found = byYear.get(row.year)?.artists[
									row.place
								];
								return found && dur(found.ms);
							},
						},
						{
							header: "Track",
							cell: (row) =>
								byYear.get(row.year)?.tracks[row.place]?.name ??
								"–",
							sub: (row) =>
								byYear.get(row.year)?.tracks[row.place]?.artist,
						},
						...(hasAlbums
							? [
									{
										header: "Album",
										cell: (row: (typeof places)[number]) =>
											byYear.get(row.year)?.albums[
												row.place
											]?.name ?? "–",
										sub: (row: (typeof places)[number]) =>
											byYear.get(row.year)?.albums[
												row.place
											]?.artist,
									},
								]
							: []),
					]}
				/>
				{!report.hasExtended && (
					<Note>
						Album names come with the extended streaming history
						only.
					</Note>
				)}
			</Section>
		</>
	);
}

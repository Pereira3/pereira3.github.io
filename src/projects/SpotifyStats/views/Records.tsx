import {
	count,
	date,
	dateTime,
	dur,
	hours,
	month,
	num,
} from "@/projects/SpotifyStats/format";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	Columns,
	DataTable,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";
import type { Moment, StreakRow } from "@/projects/SpotifyStats/types";

// "1st play", "1,000th play": the milestones are 1 and round numbers.
function nth(n: number): string {
	return `${num(n)}${n === 1 ? "st" : "th"}`;
}

function moment(label: string, stream: Moment | null) {
	return {
		label,
		value: stream?.name ?? "–",
		detail: stream ? `${stream.artist}, ${dateTime(stream.at)}` : undefined,
	};
}

function Streaks({
	label,
	rows,
	total,
	title,
	empty,
}: {
	label: string;
	rows: StreakRow[];
	total: number;
	title: string;
	empty: string;
}) {
	return (
		<DataTable
			label={label}
			rows={rows}
			total={total}
			rowKey={(row, index) => `${index} ${row.name}`}
			rank
			bar={(row) => row.days}
			pageSize={10}
			columns={[
				{
					header: title,
					cell: (row) => row.name,
					sub: (row) => row.artist,
				},
				{
					header: "Days in a row",
					cell: (row) => num(row.days),
					align: "end",
				},
				{ header: "From", cell: (row) => date(row.from) },
			]}
			empty={empty}
		/>
	);
}

// Records: the first and latest stream, the round-numbered plays, the biggest week,
// month and year, the most varied days, days spent on one artist, tracks played on a
// loop, and the longest runs of days with the same artist or track.
export function RecordsView({ data, query, setQuery }: ViewProps<"records">) {
	const longest = data.longestStream;
	return (
		<>
			<StatCards
				items={[
					moment("First stream", data.first),
					moment("Latest stream", data.last),
					{
						label: "Longest single stream",
						value: longest ? dur(longest.ms) : "–",
						detail: longest
							? `${longest.name}, ${date(longest.day)}`
							: undefined,
					},
					{
						label: "Biggest week",
						value: hours(data.biggestWeek.ms),
						detail: `the week of ${date(data.biggestWeek.when)}`,
					},
					{
						label: "Biggest month",
						value: hours(data.biggestMonth.ms),
						detail: month(data.biggestMonth.when),
					},
					{
						label: "Biggest year",
						value: hours(data.biggestYear.ms),
						detail: data.biggestYear.when,
					},
					{
						label: "Most plays in a day",
						value: num(data.mostPlaysDay.count),
						detail: date(data.mostPlaysDay.day),
					},
					{
						label: "Most artists in a day",
						value: num(data.mostArtistsDay.count),
						detail: date(data.mostArtistsDay.day),
					},
					{
						label: "Most tracks in a day",
						value: num(data.mostTracksDay.count),
						detail: date(data.mostTracksDay.day),
					},
				]}
			/>

			<Section
				title="Milestones"
				note="The track that was your 1st, 100th, 1,000th… play, counting streams of 30 seconds or more."
			>
				<DataTable
					label="The plays that reached a round number"
					rows={data.milestones}
					rowKey={(row) => row.n}
					pageSize={0}
					columns={[
						{ header: "Play", cell: (row) => nth(row.n) },
						{ header: "Day", cell: (row) => date(row.day) },
						{
							header: "Track",
							cell: (row) => row.name || "–",
							sub: (row) => row.artist,
						},
					]}
					empty="No stream reached 30 seconds in this period."
				/>
			</Section>

			<Columns>
				<Section
					title="Days spent on one artist"
					note="The most time on a single artist in one day."
				>
					<DataTable
						label="The biggest days with one artist"
						rows={data.artistDays}
						rowKey={(row, index) => `${index} ${row.name}`}
						rank
						bar={(row) => row.ms}
						pageSize={10}
						columns={[
							{ header: "Artist", cell: (row) => row.name },
							{ header: "Day", cell: (row) => date(row.day) },
							{
								header: "Time",
								cell: (row) => dur(row.ms),
								align: "end",
							},
						]}
						empty="Nothing in this period has an artist."
					/>
				</Section>
				<Section
					title="On a loop"
					note="A track played 3 times or more in a row, with nothing else in between."
				>
					<DataTable
						label="Tracks played again and again in a row"
						rows={data.loops}
						rowKey={(row, index) => `${index} ${row.name}`}
						rank
						bar={(row) => row.plays}
						pageSize={10}
						columns={[
							{
								header: "Track",
								cell: (row) => row.name,
								sub: (row) => row.artist,
							},
							{
								header: "In a row",
								cell: (row) => count(row.plays, "play"),
								align: "end",
							},
							{ header: "Day", cell: (row) => date(row.day) },
						]}
						empty="No track was played 3 times in a row."
					/>
				</Section>
			</Columns>

			<Columns>
				<Section
					title="Longest runs with an artist"
					note="Days in a row with at least one stream of theirs."
					// One choice for both lists, shown when either is cut.
					controls={
						<ListLimit
							query={query}
							setQuery={setQuery}
							totals={[
								data.artistStreaks.total,
								data.trackStreaks.total,
							]}
						/>
					}
				>
					<Streaks
						label="Artists by their longest run of days in a row"
						rows={data.artistStreaks.rows}
						total={data.artistStreaks.total}
						title="Artist"
						empty="No artist was played 3 days in a row."
					/>
				</Section>
				<Section
					title="Longest runs with a track"
					note="Days in a row with at least one play of it."
				>
					<Streaks
						label="Tracks by their longest run of days in a row"
						rows={data.trackStreaks.rows}
						total={data.trackStreaks.total}
						title="Track"
						empty="No track was played 3 days in a row."
					/>
				</Section>
			</Columns>
		</>
	);
}

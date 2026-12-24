import {
	count,
	date,
	dur,
	hours,
	month,
	num,
	pct,
} from "@/projects/SpotifyStats/format";
import { useState } from "react";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	Columns,
	DataTable,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// Discovery & loyalty: how much of the listening was new, how varied each month was,
// what every year brought, which artists stayed, left, came back or lasted a day, and
// the listener Spotify takes the visitor for, artist by artist.
export function DiscoveryView({
	data,
	report,
	query,
	setQuery,
}: ViewProps<"discovery">) {
	const months = report.months.map(month);
	const loyal = data.loyal.rows[0];
	const back = data.comebacks.rows[0];
	// The segment whose artists are listed: the first one until another is chosen, and
	// again when the chosen one is gone (another export).
	const [segmentName, setSegmentName] = useState<string>();
	const segment =
		data.segments.find((row) => row.name === segmentName) ??
		data.segments[0];

	return (
		<>
			<StatCards
				items={[
					{
						label: "Listening that was new",
						value: pct(data.newShare),
						detail: `${hours(data.newMs)} on tracks in the month you first heard them`,
					},
					{
						label: "Most loyal to",
						value: loyal?.name ?? "–",
						detail: loyal
							? `listened in ${count(loyal.months, "month")}`
							: undefined,
					},
					{
						label: "Artists you dropped",
						value: num(data.dropped.total),
						detail: "20 plays or more, none in the last year",
					},
					{
						label: "Longest comeback",
						value: back ? count(back.days, "day") : "–",
						detail: back ? `away from ${back.name}` : undefined,
					},
				]}
			/>

			<Section
				title="Share of listening that was new, per month"
				note="Time on tracks in the very month you first heard them, out of that month's time on tracks. What you heard before the period shown is not new in it; the first month of your history is always all new."
			>
				<BarChart
					label="Share of each month's listening that was on new tracks"
					labels={months}
					values={data.monthlyNewShare}
					unit="percent"
					labelTitle="Month"
					valueTitle="New"
				/>
			</Section>

			<Columns>
				<Section title="Different artists per month">
					<BarChart
						label="Different artists per month"
						labels={months}
						values={data.monthlyArtists}
						unit="count"
						labelTitle="Month"
						valueTitle="Artists"
						height={200}
					/>
				</Section>
				<Section title="Different tracks per month">
					<BarChart
						label="Different tracks per month"
						labels={months}
						values={data.monthlyTracks}
						unit="count"
						labelTitle="Month"
						valueTitle="Tracks"
						height={200}
					/>
				</Section>
			</Columns>

			<Section
				title="How much your top ten take, per year"
				note="The share of each year's listening that went to its ten most listened artists. Lower means more variety."
			>
				<BarChart
					label="Share of each year's listening on its ten most listened artists"
					labels={report.years.map(String)}
					values={data.yearlyTop10Share}
					unit="percent"
					labelTitle="Year"
					valueTitle="Top ten"
					height={200}
				/>
			</Section>

			<Section
				title="What each year brought"
				note="Artists first heard that year, and the five of them you listened to the most in the period shown."
			>
				<DataTable
					label="Artists first heard in each year"
					rows={data.finds}
					rowKey={(row) => row.year}
					bar={(row) => row.count}
					pageSize={0}
					columns={[
						{ header: "Year", cell: (row) => String(row.year) },
						{
							header: "New artists",
							cell: (row) => num(row.count),
							align: "end",
						},
						{
							header: "The ones that stayed",
							cell: (row) =>
								row.artists
									.map((found) => found.name)
									.join(", ") || "–",
						},
					]}
				/>
			</Section>

			<Section
				title="Artists you dropped"
				note="Played 20 times or more, then not once in the last year of the period. Most listened first."
				// One choice for every list below (these four and each listener
				// group's artists), shown when any is cut.
				controls={
					<ListLimit
						query={query}
						setQuery={setQuery}
						totals={[
							data.dropped.total,
							data.comebacks.total,
							data.loyal.total,
							data.oneDay.total,
							...data.segments.map((row) => row.rows.total),
						]}
					/>
				}
			>
				<DataTable
					label="Artists played a lot and then not at all in the last year"
					rows={data.dropped.rows}
					total={data.dropped.total}
					rowKey={(row) => row.name}
					rank
					bar={(row) => row.ms}
					pageSize={10}
					columns={[
						{ header: "Artist", cell: (row) => row.name },
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Time",
							cell: (row) => dur(row.ms),
							align: "end",
						},
						{
							header: "First played",
							cell: (row) => date(row.first),
						},
						{
							header: "Last played",
							cell: (row) => date(row.last),
						},
					]}
					empty="No artist was dropped in this period."
				/>
			</Section>

			<Section
				title="Comebacks"
				note="Artists you returned to after 180 days or more without them: the longest absence of each."
			>
				<DataTable
					label="Artists returned to after a long time away"
					rows={data.comebacks.rows}
					total={data.comebacks.total}
					rowKey={(row) => row.name}
					rank
					bar={(row) => row.days}
					pageSize={10}
					columns={[
						{ header: "Artist", cell: (row) => row.name },
						{
							header: "Days away",
							cell: (row) => num(row.days),
							align: "end",
						},
						{ header: "Last heard", cell: (row) => date(row.from) },
						{ header: "Came back", cell: (row) => date(row.to) },
						{
							header: "Time in all",
							cell: (row) => dur(row.ms),
							align: "end",
						},
					]}
					empty="No artist came back after 180 days away."
				/>
			</Section>

			<Section
				title="The ones you keep coming back to"
				note="Artists by the number of different months you listened to them."
			>
				<DataTable
					label="Artists by the number of months with listening"
					rows={data.loyal.rows}
					total={data.loyal.total}
					rowKey={(row) => row.name}
					rank
					bar={(row) => row.months}
					pageSize={10}
					columns={[
						{ header: "Artist", cell: (row) => row.name },
						{
							header: "Months",
							cell: (row) => num(row.months),
							align: "end",
						},
						{
							header: "Days",
							cell: (row) => num(row.days),
							align: "end",
						},
						{
							header: "Time",
							cell: (row) => dur(row.ms),
							align: "end",
						},
						{
							header: "First played",
							cell: (row) => date(row.first),
						},
						{
							header: "Last played",
							cell: (row) => date(row.last),
						},
					]}
					empty="No artist was listened to in more than one month."
				/>
			</Section>

			<Section
				title="One-day artists"
				note="Played 5 times or more on a single day, and never again."
			>
				<DataTable
					label="Artists played several times on one day and never again"
					rows={data.oneDay.rows}
					total={data.oneDay.total}
					rowKey={(row) => row.name}
					rank
					bar={(row) => row.plays}
					pageSize={10}
					columns={[
						{ header: "Artist", cell: (row) => row.name },
						{ header: "Day", cell: (row) => date(row.day) },
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Time",
							cell: (row) => dur(row.ms),
							align: "end",
						},
					]}
					empty="No artist was played that much on one day only."
				/>
			</Section>

			{segment && (
				<Section
					title="The listener Spotify takes you for"
					note="Spotify's own grouping of you, artist by artist, from your account data. The time beside each is what you played in the period chosen above. Choose a group's name to see its artists."
				>
					<Columns>
						<DataTable
							label="Spotify's listener groups, with your listening in the period"
							rows={data.segments}
							rowKey={(row) => row.name}
							bar={(row) => row.artists}
							pageSize={0}
							columns={[
								{ header: "Group", cell: (row) => row.name },
								{
									header: "Artists",
									cell: (row) => num(row.artists),
									align: "end",
								},
								{
									header: "Played",
									cell: (row) => num(row.heard),
									align: "end",
								},
								{
									header: "Time",
									cell: (row) => dur(row.ms),
									align: "end",
								},
							]}
							onPick={(row) => setSegmentName(row.name)}
							picked={(row) => row.name === segment.name}
						/>
						<DataTable
							// Each group's list starts at its own first page.
							key={segment.name}
							label={`Artists Spotify counts you among the ${segment.name} of, by your listening in the period`}
							rows={segment.rows.rows}
							total={segment.rows.total}
							rowKey={(row) => row.name}
							rank
							bar={(row) => row.ms}
							pageSize={10}
							columns={[
								{ header: "Artist", cell: (row) => row.name },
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
									header: "Last played",
									cell: (row) => date(row.last),
								},
							]}
						/>
					</Columns>
				</Section>
			)}
		</>
	);
}

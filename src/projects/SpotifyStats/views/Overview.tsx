import {
	NONE,
	count,
	date,
	dur,
	hours,
	month,
	num,
	share,
} from "@/projects/SpotifyStats/format";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	DataTable,
	Section,
	ShareBar,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

const DAY_MS = 86_400_000;

// Overview: the headline totals, the hours of each month and each year at a glance.
export function OverviewView({ data, report }: ViewProps<"overview">) {
	// What a year's columns hold follows what is shown.
	const heads = {
		all: ["New artists", "Top artist", "Top track"],
		music: ["New artists", "Top artist", "Top track"],
		podcasts: ["New shows", "Top show", "Top episode"],
		audiobooks: ["New audiobooks", "Top audiobook", "Top chapter"],
	}[report.filter.content];
	const activeDays = Math.max(data.activeDays, 1);
	const calendarDays = Math.max(data.calendarDays, 1);
	const musicMs = Math.max(data.totalMs - data.podcastMs, 0);

	return (
		<>
			<StatCards
				items={[
					{
						label: "Listening time",
						value: hours(data.totalMs),
						detail: `${(data.totalMs / DAY_MS).toFixed(1)} days of sound`,
					},
					{
						label: "Plays (30 s or more)",
						value: num(data.plays),
						detail: `${count(data.streams, "stream")} in total`,
					},
					{ label: "Different tracks", value: num(data.tracks) },
					{ label: "Different artists", value: num(data.artists) },
					// Album names only come with the extended history.
					...(data.albums > 0
						? [
								{
									label: "Different albums",
									value: num(data.albums),
								},
							]
						: []),
					{
						label: "Podcast shows",
						value: num(data.shows),
						detail: hours(data.podcastMs),
					},
					{
						label: "Days with listening",
						value: num(data.activeDays),
						detail: `of ${num(data.calendarDays)} (${share(data.activeDays, data.calendarDays)})`,
					},
					{
						label: "Per listening day",
						value: dur(data.totalMs / activeDays),
						detail: `${dur(data.totalMs / calendarDays)} per calendar day`,
					},
					{ label: "First play", value: date(data.firstDay) },
					{ label: "Last play", value: date(data.lastDay) },
				]}
			/>

			<Section title="Hours per month">
				<BarChart
					label="Hours per month"
					labels={report.months.map(month)}
					values={data.monthlyMs}
					unit="duration"
					labelTitle="Month"
				/>
			</Section>

			{data.podcastMs > 0 && (
				<Section title="Music and podcasts">
					<ShareBar
						label="Listening time by kind"
						parts={[
							{ name: "Music and other", value: musicMs },
							{ name: "Podcasts", value: data.podcastMs },
						]}
						format={hours}
					/>
				</Section>
			)}

			<Section title="Year by year">
				<DataTable
					label="Year by year"
					rows={data.years}
					rowKey={(row) => row.year}
					pageSize={0}
					bar={(row) => row.ms}
					columns={[
						{ header: "Year", cell: (row) => String(row.year) },
						{
							header: "Time",
							cell: (row) => hours(row.ms),
							align: "end",
						},
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Days",
							cell: (row) => num(row.activeDays),
							align: "end",
						},
						{
							header: heads[0],
							cell: (row) => num(row.newArtists),
							align: "end",
						},
						{
							header: heads[1],
							cell: (row) => row.topArtist ?? NONE,
						},
						{
							header: heads[2],
							cell: (row) => row.topTrack?.name ?? NONE,
							sub: (row) => row.topTrack?.artist,
						},
						...(report.hasExtended
							? [
									{
										header: "Top album",
										cell: (
											row: (typeof data.years)[number],
										) => row.topAlbum ?? NONE,
									},
								]
							: []),
					]}
				/>
			</Section>
		</>
	);
}

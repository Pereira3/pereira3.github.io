import { useState } from "react";
import {
	WEEKDAYS_LONG,
	addDays,
	count,
	date,
	dateTime,
	dur,
	month,
	num,
} from "@/projects/SpotifyStats/format";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	CalendarHeatmap,
	DataTable,
	Section,
	Segmented,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

type Grouping = "day" | "week" | "month" | "year";

const GROUPINGS: { id: Grouping; label: string }[] = [
	{ id: "day", label: "Day" },
	{ id: "week", label: "Week" },
	{ id: "month", label: "Month" },
	{ id: "year", label: "Year" },
];

// The session lengths the engine counts, in its order (Time.sessions.histogram).
const SESSION_LENGTHS = [
	"< 15 min",
	"15–30 min",
	"30–60 min",
	"1–2 h",
	"2–4 h",
	"> 4 h",
];

// Listening time: the biggest day, streaks and sessions, the hours over time by day,
// week, month or year, a calendar of every day, and the days with the most listening.
export function TimeView({ data, report }: ViewProps<"time">) {
	const [grouping, setGrouping] = useState<Grouping>("month");
	const { streaks, sessions, daily } = data;

	const series = {
		day: {
			title: "Day",
			labels: daily.ms.map((_, index) =>
				date(addDays(daily.first, index)),
			),
			values: daily.ms,
		},
		week: {
			title: "Week starting",
			labels: data.weekly.weeks.map(date),
			values: data.weekly.ms,
		},
		month: {
			title: "Month",
			labels: report.months.map(month),
			values: data.monthlyMs,
		},
		year: {
			title: "Year",
			labels: report.years.map(String),
			values: data.yearlyMs,
		},
	}[grouping];

	return (
		<>
			<StatCards
				items={[
					{
						label: "Biggest day",
						value: dur(data.biggestDay.ms),
						detail: date(data.biggestDay.day),
					},
					{
						label: "Longest streak",
						value: count(streaks.longest.days, "day"),
						detail: streaks.longest.from
							? `from ${date(streaks.longest.from)}`
							: undefined,
					},
					{
						label: "Streak at the end",
						value: count(streaks.current, "day"),
						detail: "days in a row up to the last day",
					},
					{
						label: "Longest silence",
						value: count(streaks.longestGap.days, "day"),
						detail: streaks.longestGap.from
							? `from ${date(streaks.longestGap.from)}`
							: undefined,
					},
					{
						label: "Sessions",
						value: num(sessions.count),
						detail: "a gap over 30 min starts a new one",
					},
					{
						label: "Typical session",
						value: dur(sessions.medianMs),
						detail: `average ${dur(sessions.meanMs)}`,
					},
					...(sessions.longest
						? [
								{
									label: "Longest session",
									value: dur(sessions.longest.ms),
									detail: `${dateTime(sessions.longest.start)} · ${count(sessions.longest.plays, "play")}`,
								},
							]
						: []),
				]}
			/>

			<Section
				title="Hours over time"
				controls={
					<Segmented
						label="Group by"
						options={GROUPINGS}
						value={grouping}
						onChange={setGrouping}
					/>
				}
			>
				<BarChart
					label={`Hours by ${grouping}`}
					labels={series.labels}
					values={series.values}
					unit="duration"
					labelTitle={series.title}
					height={260}
				/>
			</Section>

			<Section
				title="Calendar"
				note="Each square is a day; darker means more listening."
			>
				<CalendarHeatmap
					label="Listening by day"
					first={daily.first}
					values={daily.ms}
					format={dur}
				/>
			</Section>

			<Section
				title="Sessions by length"
				note="A session is a run of streams with no gap longer than 30 minutes."
			>
				<BarChart
					label="Sessions by length"
					labels={SESSION_LENGTHS}
					values={sessions.histogram}
					unit="count"
					labelTitle="Length"
					valueTitle="Sessions"
					height={200}
				/>
			</Section>

			<Section title="Biggest days">
				<DataTable
					label="The days with the most listening"
					rows={data.biggestDays}
					rowKey={(row) => row.day}
					rank
					pageSize={10}
					bar={(row) => row.ms}
					columns={[
						{
							header: "Date",
							cell: (row) => date(row.day),
							sub: (row) => WEEKDAYS_LONG[row.weekday],
						},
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
				/>
			</Section>
		</>
	);
}

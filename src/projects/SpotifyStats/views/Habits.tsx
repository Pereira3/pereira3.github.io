import { useState } from "react";
import {
	HOURS,
	MONTHS,
	MONTHS_LONG,
	WEEKDAYS,
	WEEKDAYS_LONG,
	hourSpan,
	hours,
	pct,
	share,
} from "@/projects/SpotifyStats/format";
import type { Named } from "@/projects/SpotifyStats/types";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	Check,
	Columns,
	DataTable,
	Heatmap,
	Section,
	ShareBar,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// The months of each season north of the equator (0 = January), winter first. South of
// it the same months are the opposite season.
const SEASONS = [
	{ north: "Winter", south: "Summer", months: [11, 0, 1] },
	{ north: "Spring", south: "Autumn", months: [2, 3, 4] },
	{ north: "Summer", south: "Winter", months: [5, 6, 7] },
	{ north: "Autumn", south: "Spring", months: [8, 9, 10] },
];

// A "favourite artist by moment" table: the moment's name and its top artist.
function Favourites({
	label,
	moment,
	names,
	top,
}: {
	label: string;
	moment: string;
	names: string[];
	top: (Named | null)[];
}) {
	return (
		<DataTable
			label={label}
			rows={names.map((name, index) => ({ name, top: top[index] }))}
			pageSize={0}
			columns={[
				{ header: moment, cell: (row) => row.name },
				{
					header: "Artist",
					cell: (row) => row.top?.name ?? "–",
					sub: (row) => row.top && hours(row.top.ms),
				},
			]}
		/>
	);
}

// Habits: when the listening happens. By hour and weekday, by month and season, how the
// hours moved over the years, and the favourite artist of each moment.
export function HabitsView({ data, report }: ViewProps<"habits">) {
	const [southern, setSouthern] = useState(false);

	const weekendMs = data.byWeekday[5] + data.byWeekday[6];
	const weekdayMs = data.totalMs - weekendMs;
	const { parts } = data;

	// Each year's hours as shares of that year, so a quiet year compares with a busy one.
	const yearShares = data.yearHours.map((row) => {
		const whole = row.reduce((sum, ms) => sum + ms, 0);
		return row.map((ms) => (whole > 0 ? ms / whole : 0));
	});

	return (
		<>
			<StatCards
				items={[
					{
						label: "Peak hour",
						value: hourSpan(data.peakHour),
						detail: hours(data.byHour[data.peakHour]),
					},
					{
						label: "Peak weekday",
						value: WEEKDAYS_LONG[data.peakWeekday],
						detail: hours(data.byWeekday[data.peakWeekday]),
					},
					{
						label: "Morning (06–12)",
						value: share(parts.morning, data.totalMs),
						detail: hours(parts.morning),
					},
					{
						label: "Afternoon (12–18)",
						value: share(parts.afternoon, data.totalMs),
						detail: hours(parts.afternoon),
					},
					{
						label: "Evening (18–24)",
						value: share(parts.evening, data.totalMs),
						detail: hours(parts.evening),
					},
					{
						label: "Night (00–06)",
						value: share(parts.night, data.totalMs),
						detail: hours(parts.night),
					},
					{
						label: "Average weekday",
						value: hours(weekdayMs / Math.max(data.weekdayDays, 1)),
						detail: "Monday to Friday",
					},
					{
						label: "Average weekend day",
						value: hours(weekendMs / Math.max(data.weekendDays, 1)),
						detail: "Saturday and Sunday",
					},
				]}
			/>

			<Section title="Weekday and hour">
				<Heatmap
					label="Listening by weekday and hour"
					rows={WEEKDAYS}
					rowTitle="Weekday"
					cols={HOURS}
					values={data.hourWeekday}
					format={hours}
					tip={(row, column, value) => [
						`${WEEKDAYS_LONG[row]}, ${hourSpan(column)}`,
						hours(value),
					]}
				/>
			</Section>

			<Section title="Hour of the day">
				<BarChart
					label="Listening by hour of the day"
					labels={HOURS}
					values={data.byHour}
					unit="duration"
					labelTitle="Hour"
					height={200}
				/>
			</Section>

			<Section title="Part of the day">
				<ShareBar
					label="Listening by part of the day"
					parts={[
						{ name: "Morning (06–12)", value: parts.morning },
						{ name: "Afternoon (12–18)", value: parts.afternoon },
						{ name: "Evening (18–24)", value: parts.evening },
						{ name: "Night (00–06)", value: parts.night },
					]}
					format={hours}
				/>
			</Section>

			{report.years.length > 1 && (
				<Section
					title="How the hours moved over the years"
					note="Each row is a year; a square is that hour's share of the year's listening."
				>
					<Heatmap
						label="Share of each year's listening by hour"
						rows={report.years.map(String)}
						rowTitle="Year"
						cols={HOURS}
						values={yearShares}
						format={pct}
						tip={(row, column, value) => [
							`${report.years[row]}, ${hourSpan(column)}`,
							`${pct(value)} of that year`,
						]}
						cellHeight={18}
					/>
				</Section>
			)}

			<Columns>
				<Section title="Day of the week">
					<BarChart
						label="Listening by day of the week"
						labels={WEEKDAYS}
						values={data.byWeekday}
						unit="duration"
						labelTitle="Weekday"
						height={200}
					/>
				</Section>
				<Section title="Month of the year">
					<BarChart
						label="Listening by month of the year"
						labels={MONTHS}
						values={data.monthOfYear}
						unit="duration"
						labelTitle="Month"
						height={200}
					/>
				</Section>
			</Columns>

			<Section
				title="Seasons"
				controls={
					<Check
						label="Southern hemisphere"
						checked={southern}
						onChange={setSouthern}
					/>
				}
			>
				<ShareBar
					label="Listening by season"
					// Always winter, spring, summer, autumn, so each season keeps its color.
					parts={["Winter", "Spring", "Summer", "Autumn"].map(
						(name) => {
							const season = SEASONS.find(
								(candidate) =>
									(southern
										? candidate.south
										: candidate.north) === name,
							)!;
							return {
								name: `${name} (${season.months.map((index) => MONTHS[index]).join(", ")})`,
								value: season.months.reduce(
									(sum, index) =>
										sum + data.monthOfYear[index],
									0,
								),
							};
						},
					)}
					format={hours}
				/>
			</Section>

			<Section
				title="Favourite artist by moment"
				note="The most listened artist (music only) at each hour, on each weekday and in each month."
			>
				<Columns>
					<Favourites
						label="Favourite artist by hour"
						moment="Hour"
						names={HOURS.map((hour) => `${hour}:00`)}
						top={data.topArtistByHour}
					/>
					<Favourites
						label="Favourite artist by weekday"
						moment="Day"
						names={WEEKDAYS_LONG}
						top={data.topArtistByWeekday}
					/>
					<Favourites
						label="Favourite artist by month"
						moment="Month"
						names={MONTHS_LONG}
						top={data.topArtistByMonth}
					/>
				</Columns>
			</Section>
		</>
	);
}

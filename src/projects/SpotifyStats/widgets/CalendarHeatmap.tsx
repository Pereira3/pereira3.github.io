import { useId, useState } from "react";
import {
	MONTHS,
	MONTHS_LONG,
	WEEKDAYS,
	WEEKDAYS_LONG,
	addDays,
	date,
	dayNumber,
	num,
	weekdayOf,
} from "@/projects/SpotifyStats/format";
import { Heatmap } from "@/projects/SpotifyStats/widgets/Heatmap";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type CalendarHeatmapProps = {
	// Names the chart for screen readers and its table, e.g. "Listening by day".
	label: string;
	// The first day, as "YYYY-MM-DD", and one value for it and for every day after,
	// with no gaps (Time.daily is exactly this).
	first: string;
	values: number[];
	// How a day's value, and a month's total, is written.
	format: (value: number) => string;
	// The title of the table's value column. Default "Time".
	valueTitle?: string;
};

// One year of days as a calendar, a column per week and a row per weekday, each day
// shaded by its value. A list above picks the year, starting on the latest.
export function CalendarHeatmap({
	label,
	first,
	values,
	format,
	valueTitle = "Time",
}: CalendarHeatmapProps) {
	const id = useId();
	const firstYear = Number(first.slice(0, 4));
	const lastYear = Number(
		addDays(first, Math.max(values.length - 1, 0)).slice(0, 4),
	);
	const years = Array.from(
		{ length: lastYear - firstYear + 1 },
		(_, index) => firstYear + index,
	);
	const [picked, setPicked] = useState<number | null>(null);
	// A year picked under another period may not exist under this one.
	const year = picked !== null && years.includes(picked) ? picked : lastYear;

	const start = `${year}-01-01`;
	const startNumber = dayNumber(start);
	const firstNumber = dayNumber(first);
	const days = dayNumber(`${year + 1}-01-01`) - startNumber;
	// The year's first week is only as full as the weekday it starts on.
	const offset = weekdayOf(start);
	const weeks = Math.ceil((days + offset) / 7);
	const grid: (number | null)[][] = WEEKDAYS.map(() =>
		Array.from({ length: weeks }, () => null),
	);
	const monthAt: string[] = Array.from({ length: weeks }, () => "");
	// Each month's total and its days with anything, for the table.
	const monthTotals = MONTHS.map(() => ({ total: 0, active: 0 }));
	for (let day = 0; day < days; day++) {
		const column = Math.floor((day + offset) / 7);
		// Days before the export's first or after its last have nothing: 0.
		const value = values[startNumber + day - firstNumber] ?? 0;
		grid[(day + offset) % 7][column] = value;
		const text = addDays(start, day);
		const month = Number(text.slice(5, 7)) - 1;
		if (text.endsWith("-01")) monthAt[column] = MONTHS[month];
		monthTotals[month].total += value;
		if (value > 0) monthTotals[month].active++;
	}

	const dayAt = (row: number, column: number) =>
		addDays(start, column * 7 + row - offset);

	return (
		<div className={styles.calendar}>
			{years.length > 1 && (
				<p className={styles.inlineField}>
					<label htmlFor={id}>Year</label>
					<select
						id={id}
						className={styles.select}
						value={year}
						onChange={(event) =>
							setPicked(Number(event.target.value))
						}
					>
						{years.map((option) => (
							<option key={option} value={option}>
								{option}
							</option>
						))}
					</select>
				</p>
			)}
			<Heatmap
				label={`${label}, ${year}`}
				rows={WEEKDAYS}
				cols={monthAt}
				values={grid}
				format={format}
				tip={(row, column, value) => [
					`${WEEKDAYS_LONG[row]}, ${date(dayAt(row, column))}`,
					format(value),
				]}
				colLabelEvery={1}
				minCellSize={11}
				cellHeight={13}
				table={{
					head: ["Month", valueTitle, "Days with any"],
					rows: MONTHS_LONG.map((name, month) => [
						`${name} ${year}`,
						format(monthTotals[month].total),
						num(monthTotals[month].active),
					]),
				}}
			/>
		</div>
	);
}

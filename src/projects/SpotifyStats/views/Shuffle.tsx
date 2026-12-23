import { count, HOURS, month, num, pct } from "@/projects/SpotifyStats/format";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	Columns,
	DataTable,
	Note,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// Shuffle: how much of the listening was on shuffle, whether shuffle changes how often
// tracks are skipped, and how its use moved over time and between devices.
export function ShuffleView({ data, report }: ViewProps<"shuffle">) {
	const modes = [
		{ name: "Shuffle on", ...data.on },
		{ name: "Shuffle off", ...data.off },
	];

	return (
		<>
			<StatCards
				items={[
					{
						label: "On shuffle",
						value: pct(data.rate),
						detail: `${num(data.shuffled)} of ${count(data.streams, "stream")}`,
					},
					{
						label: "Skipped with shuffle on",
						value: pct(data.on.rate),
						detail: `${count(data.on.skips, "skip")} in ${count(data.on.streams, "stream")}`,
					},
					{
						label: "Skipped with shuffle off",
						value: pct(data.off.rate),
						detail: `${count(data.off.skips, "skip")} in ${count(data.off.streams, "stream")}`,
					},
				]}
			/>

			<Section
				title="Skips with and without shuffle"
				note="The bar is the share of each kind's streams that were skipped."
			>
				<DataTable
					label="Skips with shuffle on and off"
					rows={modes}
					rowKey={(row) => row.name}
					bar={(row) => row.rate}
					pageSize={0}
					columns={[
						{ header: "Mode", cell: (row) => row.name },
						{
							header: "Streams",
							cell: (row) => num(row.streams),
							align: "end",
						},
						{
							header: "Skips",
							cell: (row) => num(row.skips),
							align: "end",
						},
						{
							header: "Skip rate",
							cell: (row) => pct(row.rate),
							align: "end",
						},
					]}
				/>
			</Section>

			<Section title="Share of streams on shuffle, per month">
				<BarChart
					label="Share of streams on shuffle, per month"
					labels={report.months.map(month)}
					values={data.monthlyRate}
					unit="percent"
					labelTitle="Month"
					valueTitle="On shuffle"
				/>
			</Section>

			<Section
				title="Shuffle by hour of the day"
				note="The share of the streams that started in each hour that were on shuffle."
			>
				<BarChart
					label="Share of streams on shuffle, per hour of the day"
					labels={HOURS}
					values={data.hourlyRate}
					unit="percent"
					labelTitle="Hour"
					valueTitle="On shuffle"
					height={200}
				/>
			</Section>

			<Columns>
				<Section title="Shuffle by year">
					<BarChart
						label="Share of streams on shuffle, per year"
						labels={report.years.map(String)}
						values={data.yearlyRate}
						unit="percent"
						labelTitle="Year"
						valueTitle="On shuffle"
						height={200}
					/>
				</Section>
				<Section
					title="Shuffle by device"
					note="Kinds of device, most listened first."
				>
					{data.byDevice.length > 0 ? (
						<BarChart
							label="Share of streams on shuffle, per kind of device"
							labels={data.byDevice.map((device) => device.name)}
							values={data.byDevice.map((device) => device.rate)}
							unit="percent"
							labelTitle="Device"
							valueTitle="On shuffle"
							height={200}
						/>
					) : (
						<Note>The export names no device for this period.</Note>
					)}
				</Section>
			</Columns>
		</>
	);
}

import {
	date,
	dur,
	hours,
	HOURS,
	num,
	pct,
	share,
} from "@/projects/SpotifyStats/format";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	DataTable,
	Note,
	Section,
	ShareBar,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// The charts have 8 colors, so with more kinds of device than that the smallest ones
// are added up into one last part.
const MOST_PARTS = 8;

// Devices: which kinds of device the listening happened on, how that moved over the
// years, how each kind is used, and every single device Spotify recorded.
export function DevicesView({
	data,
	report,
	query,
	setQuery,
}: ViewProps<"devices">) {
	const { families } = data;
	if (families.length === 0)
		return <Note>The export names no device for this period.</Note>;

	// Most listened first, as the engine sends them. The smallest are added up under a
	// name no kind of device has ("Other" is one of the engine's own kinds).
	const kept =
		families.length > MOST_PARTS
			? families.slice(0, MOST_PARTS - 1)
			: families;
	const rest = families.slice(kept.length);
	const series = kept.map((family) => ({
		name: family.name,
		ms: family.ms,
		values: family.yearlyMs,
		hourly: family.hourlyMs,
	}));
	if (rest.length > 0)
		series.push({
			name: "All the rest",
			ms: rest.reduce((sum, family) => sum + family.ms, 0),
			hourly: HOURS.map((_, index) =>
				rest.reduce(
					(sum, family) => sum + (family.hourlyMs[index] ?? 0),
					0,
				),
			),
			values: report.years.map((_, index) =>
				rest.reduce(
					(sum, family) => sum + (family.yearlyMs[index] ?? 0),
					0,
				),
			),
		});

	// Streams from the account data name no device. The cards' shares are out of all
	// the listening, the bar's only out of what has a device: say so, or the two
	// sets of percentages look like they disagree.
	const noDeviceMs =
		data.totalMs - families.reduce((sum, family) => sum + family.ms, 0);

	return (
		<>
			<StatCards
				items={kept.map((family) => ({
					label: family.name,
					value: hours(family.ms),
					detail: `${share(family.ms, data.totalMs)} · since ${date(family.first)}`,
				}))}
			/>

			<Section title="Share of listening by kind of device">
				<ShareBar
					label="Listening by kind of device"
					parts={series.map((part) => ({
						name: part.name,
						value: part.ms,
					}))}
					format={hours}
				/>
				{noDeviceMs >= 60_000 && (
					<Note>
						Another {hours(noDeviceMs)} has no device recorded and
						is left out of this bar; the shares in the cards above
						are out of all your listening.
					</Note>
				)}
			</Section>

			<Section title="Devices over the years">
				<BarChart
					label="Listening per year by kind of device"
					labels={report.years.map(String)}
					series={series.map(({ name, values }) => ({
						name,
						values,
					}))}
					unit="duration"
					labelTitle="Year"
					height={260}
				/>
			</Section>

			<Section
				title="Devices through the day"
				note="Time listened in each hour of the day, by kind of device."
			>
				<BarChart
					label="Listening per hour of the day by kind of device"
					labels={HOURS}
					series={series.map(({ name, hourly }) => ({
						name,
						values: hourly,
					}))}
					unit="duration"
					labelTitle="Hour"
					height={260}
				/>
			</Section>

			<Section
				title="Habits per kind of device"
				note="How much each kind is skipped and shuffled on, and when it was first and last used."
			>
				<DataTable
					label="Habits per kind of device"
					rows={families}
					rowKey={(row) => row.name}
					bar={(row) => row.ms}
					pageSize={0}
					columns={[
						{ header: "Device", cell: (row) => row.name },
						{
							header: "Time",
							cell: (row) => dur(row.ms),
							align: "end",
						},
						{
							header: "Streams",
							cell: (row) => num(row.streams),
							align: "end",
						},
						{
							header: "Skipped",
							cell: (row) => pct(row.skipRate),
							align: "end",
						},
						{
							header: "Shuffle",
							cell: (row) => pct(row.shuffleRate),
							align: "end",
						},
						{ header: "First", cell: (row) => date(row.first) },
						{ header: "Last", cell: (row) => date(row.last) },
					]}
				/>
			</Section>

			<Section
				title="Every device Spotify recorded"
				note="Each device as the export describes it, most listened first."
				controls={
					<ListLimit
						query={query}
						setQuery={setQuery}
						totals={[data.platforms.total]}
					/>
				}
			>
				<DataTable
					label="Every device Spotify recorded"
					rows={data.platforms.rows}
					total={data.platforms.total}
					rank
					bar={(row) => row.ms}
					empty="The export names no device for this period."
					columns={[
						{
							header: "Device",
							cell: (row) => row.label,
							sub: (row) => row.family,
						},
						{
							header: "Time",
							cell: (row) => dur(row.ms),
							align: "end",
						},
						{
							header: "Streams",
							cell: (row) => num(row.streams),
							align: "end",
						},
						{ header: "First", cell: (row) => date(row.first) },
						{ header: "Last", cell: (row) => date(row.last) },
					]}
				/>
			</Section>
		</>
	);
}

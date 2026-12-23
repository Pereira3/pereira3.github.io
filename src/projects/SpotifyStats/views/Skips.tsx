import {
	count,
	dur,
	HOURS,
	month,
	num,
	pct,
	share,
	WEEKDAYS,
} from "@/projects/SpotifyStats/format";
import type { Reason } from "@/projects/SpotifyStats/types";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	Columns,
	DataTable,
	RankedList,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// The lengths Skips.lengthHistogram counts streams in, in its order.
const LENGTHS = [
	"0 s",
	"< 5 s",
	"5–30 s",
	"30–60 s",
	"1–2 min",
	"2–3 min",
	"3–4 min",
	"4–5 min",
	"5–10 min",
	"> 10 min",
];

// The ways streams started or ended, most common first, each with its share of the ones
// listed. Spotify's own word goes under the plain one, as it's what the export says.
function Reasons({ label, reasons }: { label: string; reasons: Reason[] }) {
	const listed = reasons.reduce((sum, reason) => sum + reason.count, 0);
	return (
		<DataTable
			label={label}
			rows={reasons}
			rowKey={(row) => row.reason}
			bar={(row) => row.count}
			pageSize={0}
			empty="The export gives no reasons for this period."
			columns={[
				{
					header: "Reason",
					cell: (row) => row.label,
					sub: (row) =>
						row.label === row.reason ? null : row.reason,
				},
				{
					header: "Streams",
					cell: (row) => num(row.count),
					align: "end",
				},
				{
					header: "Share",
					cell: (row) => share(row.count, listed),
					align: "end",
				},
			]}
		/>
	);
}

// Skips & control: how often streams are skipped or played through, how they start and
// end, how long they last, and the tracks and artists skipped most and least.
export function SkipsView({
	data,
	report,
	query,
	setQuery,
}: ViewProps<"skips">) {
	return (
		<>
			<StatCards
				items={[
					{
						label: "Skipped",
						value: pct(data.skipRate),
						detail: `${num(data.skips)} of ${count(data.streams, "stream")}`,
					},
					{
						label: "Played to the end",
						value: pct(data.doneRate),
						detail: count(data.done, "stream"),
					},
					{
						label: "Under 30 seconds",
						value: num(data.under30s),
						detail: `${pct(data.under30sRate)} of every stream`,
					},
					{
						label: "Back button",
						value: num(data.backButton),
						detail: "times you went back",
					},
					{ label: "Average stream", value: dur(data.averageMs) },
				]}
			/>

			<Section
				title="Skip rate per month"
				note="The share of each month's streams that were skipped."
			>
				<BarChart
					label="Skip rate per month"
					labels={report.months.map(month)}
					values={data.monthlySkipRate}
					unit="percent"
					labelTitle="Month"
					valueTitle="Skipped"
				/>
			</Section>

			<Columns>
				<Section
					title="Skip rate by hour of the day"
					note="The share of the streams that started in each hour that were skipped."
				>
					<BarChart
						label="Skip rate per hour of the day"
						labels={HOURS}
						values={data.hourlySkipRate}
						unit="percent"
						labelTitle="Hour"
						valueTitle="Skipped"
						height={200}
					/>
				</Section>
				<Section title="Skip rate by day of the week">
					<BarChart
						label="Skip rate per day of the week"
						labels={WEEKDAYS}
						values={data.weekdaySkipRate}
						unit="percent"
						labelTitle="Day"
						valueTitle="Skipped"
						height={200}
					/>
				</Section>
			</Columns>

			<Columns>
				<Section title="How streams start">
					<Reasons
						label="The most common ways streams started"
						reasons={data.starts}
					/>
				</Section>
				<Section title="How streams end">
					<Reasons
						label="The most common ways streams ended"
						reasons={data.ends}
					/>
				</Section>
			</Columns>

			<Section title="How long streams last">
				<BarChart
					label="Streams by length"
					labels={LENGTHS}
					values={data.lengthHistogram}
					unit="count"
					labelTitle="Length"
					valueTitle="Streams"
					height={200}
				/>
			</Section>

			<Columns>
				<Section
					title="Most skipped tracks"
					note="Tracks skipped 3 times or more."
					// One choice for the three lists below, shown when any is cut.
					controls={
						<ListLimit
							query={query}
							setQuery={setQuery}
							totals={[
								data.mostSkipped.total,
								data.neverSkipped.total,
								data.artists.total,
							]}
						/>
					}
				>
					<DataTable
						label="Most skipped tracks"
						rows={data.mostSkipped.rows}
						total={data.mostSkipped.total}
						rank
						bar={(row) => row.skips}
						empty="No track was skipped 3 times in this period."
						columns={[
							{
								header: "Track",
								cell: (row) => row.name,
								sub: (row) => row.artist,
							},
							{
								header: "Skips",
								cell: (row) => num(row.skips),
								align: "end",
							},
							{
								header: "Streams",
								cell: (row) => num(row.streams),
								align: "end",
							},
							{
								header: "Rate",
								cell: (row) => pct(row.rate),
								align: "end",
							},
						]}
					/>
				</Section>
				<Section
					title="Never skipped"
					note="Tracks played 20 times or more without a single skip."
				>
					<RankedList
						label="Tracks never skipped, by plays"
						rows={data.neverSkipped.rows}
						total={data.neverSkipped.total}
						by="plays"
						nameTitle="Track"
						sub={(row) => row.artist}
						empty="No track reached 20 plays without a skip in this period."
					/>
				</Section>
			</Columns>

			<Section
				title="Artists you skip most"
				note="Artists with 100 streams or more, highest skip rate first."
			>
				<DataTable
					label="Artists by skip rate"
					rows={data.artists.rows}
					total={data.artists.total}
					rank
					bar={(row) => row.rate}
					empty="No artist has 100 streams in this period."
					columns={[
						{ header: "Artist", cell: (row) => row.name },
						{
							header: "Skip rate",
							cell: (row) => pct(row.rate),
							align: "end",
						},
						{
							header: "Skips",
							cell: (row) => num(row.skips),
							align: "end",
						},
						{
							header: "Streams",
							cell: (row) => num(row.streams),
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

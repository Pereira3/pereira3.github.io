import {
	NONE,
	count,
	date,
	dur,
	hours,
	num,
} from "@/projects/SpotifyStats/format";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	DataTable,
	Note,
	Section,
	ShareBar,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// The share bar has 8 colors, so with more countries than that the smallest ones are
// added up into one last part.
const MOST_PARTS = 8;

// Countries: where the listening happened, by the country code Spotify stored with each
// stream, and the stays in each country in order.
export function CountriesView({
	data,
	query,
	setQuery,
}: ViewProps<"countries">) {
	const { rows } = data;
	const kept =
		rows.length > MOST_PARTS ? rows.slice(0, MOST_PARTS - 1) : rows;
	const rest = rows.slice(kept.length);
	const parts = kept.map((row) => ({ name: row.name, value: row.ms }));
	if (rest.length > 0)
		parts.push({
			name: `Other (${count(rest.length, "country", "countries")})`,
			value: rest.reduce((sum, row) => sum + row.ms, 0),
		});

	return (
		<>
			<Note>
				The country is the two-letter code Spotify stored with each
				stream. IP addresses are not read.
			</Note>

			<StatCards
				items={[
					{ label: "Countries", value: num(data.count) },
					{
						label: "Most listened in",
						value: data.top?.name ?? NONE,
						detail: data.top ? hours(data.top.ms) : undefined,
					},
					{
						label: "Moves between countries",
						value: num(data.moves),
						detail: "from one stream to the next",
					},
				]}
			/>

			{rows.length === 0 ? (
				<Note>No stream in this period has a country.</Note>
			) : (
				<>
					{/* With a single country the bar would say nothing the table doesn't. */}
					{rows.length > 1 && (
						<Section title="Share of listening by country">
							<ShareBar
								label="Listening by country"
								parts={parts}
								format={hours}
							/>
						</Section>
					)}

					<Section title="Where you listened">
						<DataTable
							label="Listening by country"
							rows={rows}
							rowKey={(row) => row.code}
							rank
							bar={(row) => row.ms}
							columns={[
								{ header: "Country", cell: (row) => row.name },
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
									header: "Days",
									cell: (row) => num(row.days),
									align: "end",
								},
								{
									header: "First",
									cell: (row) => date(row.first),
								},
								{
									header: "Last",
									cell: (row) => date(row.last),
								},
								{
									header: "Top artist there",
									cell: (row) => row.topArtist ?? NONE,
								},
							]}
						/>
					</Section>
				</>
			)}

			<Section
				title="Stays"
				note="Runs of streams in the same country, newest first."
				controls={
					<ListLimit
						query={query}
						setQuery={setQuery}
						totals={[data.stays.total]}
					/>
				}
			>
				<DataTable
					label="Stays in each country, newest first"
					rows={data.stays.rows}
					total={data.stays.total}
					empty="No stays to list for this period."
					columns={[
						{
							header: "Country",
							cell: (row) => row.name,
							sub: (row) =>
								row.from === row.to
									? date(row.from)
									: `${date(row.from)} – ${date(row.to)}`,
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
							header: "Streams",
							cell: (row) => num(row.streams),
							align: "end",
						},
					]}
				/>
			</Section>
		</>
	);
}

import { date, hours, num, share } from "@/projects/SpotifyStats/format";
import type { Span } from "@/projects/SpotifyStats/types";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	BarChart,
	Columns,
	Note,
	Section,
	ShareBar,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// When some of the listening happened: "4 Mar 2021 to 9 Jun 2022", or nothing when
// there was none.
function when(span: Span): string | undefined {
	if (span.streams === 0 || !span.first || !span.last) return undefined;
	return span.first === span.last
		? date(span.first)
		: `${date(span.first)} to ${date(span.last)}`;
}

// Offline & private: how much was listened to without a connection and in private
// sessions, and how both moved over the years.
export function OfflinePrivateView({
	data,
	report,
}: ViewProps<"offlinePrivate">) {
	const { offline, private: hidden } = data;
	const years = report.years.map(String);
	const privateLeftOut = !report.filter.includePrivate;

	return (
		<>
			<StatCards
				items={[
					{
						label: "Offline time",
						value: hours(offline.ms),
						detail: `${share(offline.ms, data.totalMs)} of all listening`,
					},
					{
						label: "Offline streams",
						value: num(offline.streams),
						detail: when(offline),
					},
					{
						label: "Private-session time",
						value: hours(hidden.ms),
						detail: `${share(hidden.ms, data.totalMs)} of all listening`,
					},
					{
						label: "Private-session streams",
						value: num(hidden.streams),
						detail: when(hidden),
					},
				]}
			/>

			<Note>
				{privateLeftOut
					? "Private sessions are left out by the filter above, so they count as nothing here. Tick “Include private sessions” to see them."
					: "Private sessions are only singled out here. Untick “Include private sessions” above to leave them out of every view."}
			</Note>

			<Columns>
				<Section title="Online and offline">
					<ShareBar
						label="Listening online and offline"
						parts={[
							{
								name: "Online",
								value: Math.max(data.totalMs - offline.ms, 0),
							},
							{ name: "Offline", value: offline.ms },
						]}
						format={hours}
					/>
				</Section>
				<Section title="Open and private sessions">
					<ShareBar
						label="Listening in open and private sessions"
						parts={[
							{
								name: "Open",
								value: Math.max(data.totalMs - hidden.ms, 0),
							},
							{ name: "Private", value: hidden.ms },
						]}
						format={hours}
					/>
				</Section>
			</Columns>

			<Columns>
				<Section title="Offline time by year">
					{offline.streams > 0 ? (
						<BarChart
							label="Offline listening per year"
							labels={years}
							values={data.yearlyOfflineMs}
							unit="duration"
							labelTitle="Year"
						/>
					) : (
						<Note>Nothing was played offline in this period.</Note>
					)}
				</Section>
				<Section title="Private-session time by year">
					{hidden.streams > 0 ? (
						<BarChart
							label="Private-session listening per year"
							labels={years}
							values={data.yearlyPrivateMs}
							unit="duration"
							labelTitle="Year"
						/>
					) : (
						<Note>
							{privateLeftOut
								? "Private sessions are left out by the filter."
								: "Nothing was played in a private session in this period."}
						</Note>
					)}
				</Section>
			</Columns>
		</>
	);
}

import {
	count,
	date,
	dur,
	hours,
	month,
	num,
	pct,
} from "@/projects/SpotifyStats/format";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { PlaylistRow } from "@/projects/SpotifyStats/types";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import { useShowPicked } from "@/projects/SpotifyStats/views/useShowPicked";
import {
	BarChart,
	Columns,
	DataTable,
	Note,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// Library & playlists: what was saved and how much of it was ever played, the
// playlists (choose one to see its tracks and what you play of it), how the playlists
// grew and overlap, the saved tracks by listening, and what you play without saving.
export function LibraryView({
	data,
	query,
	setQuery,
	loading,
}: ViewProps<"library">) {
	const { selected } = data;
	// Columns that only some exports can fill.
	const hasChanges = data.changes.months.length > 0;
	const { hasFollowers } = data;
	const [detailRef, expectDetail] = useShowPicked<HTMLElement>(
		selected?.index,
	);

	return (
		<>
			<Note>
				These numbers cover your whole history, not only the period and
				content chosen above.
			</Note>

			<StatCards
				items={[
					{
						label: "Playlists",
						value: num(data.playlistCount),
						detail: `${count(data.playlistTracks, "track")} in them`,
					},
					{
						label: "Saved tracks",
						value: num(data.savedTracks),
						detail: `${num(data.savedPlayed)} found in your history`,
					},
					{
						label: "Saved, never played",
						value: num(data.savedNeverPlayed),
						detail: "not in the history of this export",
					},
					{
						label: "Time on saved tracks",
						value: hours(data.savedMs),
					},
					{ label: "Saved albums", value: num(data.savedAlbums) },
					{
						label: "Followed artists",
						value: num(data.followedArtists),
					},
					{ label: "Saved shows", value: num(data.savedShows) },
					{
						label: "Hidden",
						value: num(data.hiddenTracks + data.hiddenArtists),
						detail: `${count(data.hiddenTracks, "track")}, ${count(data.hiddenArtists, "artist")}`,
					},
				]}
			/>

			<Section
				title="Playlists"
				note={
					data.playlists.rows.length > 0
						? "Choose a playlist's name to see its tracks. Choose it again to close them."
						: undefined
				}
				controls={
					<ListLimit
						query={query}
						setQuery={setQuery}
						totals={[
							data.playlists.total,
							data.saved.total,
							selected?.tracks.total ?? 0,
							data.shared.total,
							data.playlistArtists.total,
							data.unsaved.total,
						]}
					/>
				}
			>
				<DataTable
					label="Playlists"
					rows={data.playlists.rows}
					total={data.playlists.total}
					rowKey={(row) => row.index}
					bar={(row) => row.ms}
					columns={[
						{ header: "Playlist", cell: (row) => row.name },
						{
							header: "Tracks",
							cell: (row) => num(row.tracks),
							align: "end",
						},
						{
							header: "Played",
							cell: (row) => num(row.played),
							align: "end",
						},
						{
							header: "Artists",
							cell: (row) => num(row.artists),
							align: "end",
						},
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Time listened",
							cell: (row) => dur(row.ms),
							align: "end",
						},
						...(hasChanges
							? [
									{
										header: "Added",
										cell: (row: PlaylistRow) =>
											num(row.added),
										align: "end" as const,
									},
									{
										header: "Removed",
										cell: (row: PlaylistRow) =>
											num(row.removed),
										align: "end" as const,
									},
								]
							: []),
						...(hasFollowers
							? [
									{
										header: "Followers",
										cell: (row: PlaylistRow) =>
											num(row.followers),
										align: "end" as const,
									},
								]
							: []),
						{
							// As Spotify wrote it; shown as a date when it is one.
							header: "Last changed",
							cell: (row) => date(row.lastModified),
						},
					]}
					onPick={(row) => {
						const closing = query.playlist === row.index;
						expectDetail(!closing);
						setQuery({ playlist: closing ? undefined : row.index });
					}}
					picked={(row) => row.index === query.playlist}
					empty="This export has no playlists."
				/>
			</Section>

			{selected ? (
				<>
					<Section
						ref={detailRef}
						title={`Tracks in “${selected.name}”`}
						note={
							[
								// The visitor's own words about it, as plain text.
								selected.description &&
									`“${selected.description}”`,
								selected.tracks.total > 0 &&
									`${count(selected.neverPlayed, "track")} of ${num(selected.tracks.total)} never played. Plays and time are over your whole history.`,
							]
								.filter(Boolean)
								.join(" ") || undefined
						}
					>
						<DataTable
							// Each playlist's list starts at its own first page.
							key={selected.index}
							label={`Tracks in the playlist ${selected.name}, in its order`}
							rows={selected.tracks.rows}
							total={selected.tracks.total}
							rowKey={(row, index) => `${index} ${row.name}`}
							rank
							bar={(row) => row.ms}
							columns={[
								{
									header: "Track",
									cell: (row) => row.name,
									sub: (row) => row.artist,
								},
								{ header: "Album", cell: (row) => row.album },
								{
									header: "Added",
									cell: (row) => date(row.added),
								},
								{
									header: "Plays",
									cell: (row) => num(row.plays),
									align: "end",
								},
								{
									header: "Time listened",
									cell: (row) =>
										row.ms > 0 ? dur(row.ms) : "never",
									align: "end",
								},
								{
									header: "Last played",
									cell: (row) => date(row.last),
								},
							]}
							empty="This playlist has no tracks."
						/>
					</Section>
					{selected.tracks.total > 0 && (
						<Columns>
							<Section title={`Artists in “${selected.name}”`}>
								<DataTable
									key={selected.index}
									label={`The artists with the most tracks in the playlist ${selected.name}`}
									rows={selected.artists}
									rowKey={(row) => row.name}
									rank
									bar={(row) => row.tracks}
									pageSize={0}
									columns={[
										{
											header: "Artist",
											cell: (row) => row.name,
										},
										{
											header: "Tracks",
											cell: (row) => num(row.tracks),
											align: "end",
										},
									]}
									empty="Its tracks name no artist."
								/>
							</Section>
							<Section title="When its tracks were added">
								{selected.addedYears.length > 0 ? (
									<BarChart
										label={`Tracks added to the playlist ${selected.name}, per year`}
										labels={selected.addedYears.map(
											(year) => year.name,
										)}
										values={selected.addedYears.map(
											(year) => year.tracks,
										)}
										unit="count"
										labelTitle="Year"
										valueTitle="Tracks added"
										height={200}
									/>
								) : (
									<Note>
										The export doesn&apos;t say when they
										were added.
									</Note>
								)}
							</Section>
						</Columns>
					)}
				</>
			) : (
				query.playlist !== undefined &&
				!loading && (
					<Note>That playlist isn&apos;t in this export.</Note>
				)
			)}

			{hasChanges ? (
				<Section
					title="Tracks added and removed, per month"
					note="Every playlist together, from the playlists' change histories: every track ever added, and the ones taken out again."
				>
					<BarChart
						label="Tracks added to and removed from playlists per month"
						labels={data.changes.months.map(month)}
						series={[
							{ name: "Added", values: data.changes.added },
							{ name: "Removed", values: data.changes.removed },
						]}
						unit="count"
						labelTitle="Month"
					/>
				</Section>
			) : (
				// Without a change history: the tracks still in the playlists, by the
				// date each was added.
				data.added.months.length > 0 && (
					<Section
						title="Tracks added to playlists, per month"
						note="Every playlist together, by the date each track was added."
					>
						<BarChart
							label="Tracks added to playlists per month"
							labels={data.added.months.map(month)}
							values={data.added.tracks}
							unit="count"
							labelTitle="Month"
							valueTitle="Tracks added"
						/>
					</Section>
				)
			)}

			{data.playlistCount > 1 && (
				<Columns>
					<Section
						title="Tracks in several playlists"
						note="The same track (by artist and title) in two playlists or more."
					>
						<DataTable
							label="Tracks that are in more than one playlist"
							rows={data.shared.rows}
							total={data.shared.total}
							rowKey={(row, index) => `${index} ${row.name}`}
							rank
							bar={(row) => row.playlists}
							pageSize={10}
							columns={[
								{
									header: "Track",
									cell: (row) => row.name,
									sub: (row) => row.artist,
								},
								{
									header: "Playlists",
									cell: (row) => num(row.playlists),
									align: "end",
								},
								{
									header: "In",
									cell: (row) =>
										row.names.join(", ") +
										(row.playlists > row.names.length
											? "…"
											: ""),
								},
							]}
							empty="No track is in two of your playlists."
						/>
					</Section>
					<Section
						title="Playlists that overlap"
						note="Pairs with the most tracks in common, among your 500 largest playlists. The share is of the smaller playlist."
					>
						<DataTable
							label="Pairs of playlists by the tracks they share"
							rows={data.overlaps}
							rowKey={(row, index) => `${index} ${row.a}`}
							rank
							bar={(row) => row.shared}
							pageSize={10}
							columns={[
								{
									header: "Playlists",
									cell: (row) => row.a,
									sub: (row) => row.b,
								},
								{
									header: "Shared",
									cell: (row) => count(row.shared, "track"),
									align: "end",
								},
								{
									header: "Share",
									cell: (row) => pct(row.share),
									align: "end",
								},
							]}
							empty="No two playlists share a track."
						/>
					</Section>
				</Columns>
			)}

			{data.playlistCount > 0 && (
				<Section
					title="Artists in your playlists"
					note="By how many different tracks of theirs are in your playlists."
				>
					<DataTable
						label="Artists by the number of their tracks in playlists"
						rows={data.playlistArtists.rows}
						total={data.playlistArtists.total}
						rowKey={(row) => row.name}
						rank
						bar={(row) => row.tracks}
						pageSize={10}
						columns={[
							{ header: "Artist", cell: (row) => row.name },
							{
								header: "Tracks",
								cell: (row) => num(row.tracks),
								align: "end",
							},
							{
								header: "Playlists",
								cell: (row) => num(row.playlists),
								align: "end",
							},
						]}
						empty="The playlists' tracks name no artist."
					/>
				</Section>
			)}

			<Section
				title="Saved tracks"
				note="Most listened first, over your whole history."
			>
				<DataTable
					label="Saved tracks, most listened first"
					rows={data.saved.rows}
					total={data.saved.total}
					rowKey={(row, index) => `${index} ${row.name}`}
					rank
					bar={(row) => row.ms}
					columns={[
						{
							header: "Track",
							cell: (row) => row.name,
							sub: (row) => row.artist,
						},
						{ header: "Album", cell: (row) => row.album },
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Time listened",
							cell: (row) => (row.ms > 0 ? dur(row.ms) : "never"),
							align: "end",
						},
					]}
					empty="This export has no saved tracks."
				/>
			</Section>

			<Section
				title="Played a lot, never kept"
				note="Tracks with 10 plays or more that are in none of your playlists and not among your saved tracks."
			>
				<DataTable
					label="Most played tracks that are in no playlist and not saved"
					rows={data.unsaved.rows}
					total={data.unsaved.total}
					rowKey={(row, index) => `${index} ${row.name}`}
					rank
					bar={(row) => row.plays}
					pageSize={10}
					columns={[
						{
							header: "Track",
							cell: (row) => row.name,
							sub: (row) => row.artist,
						},
						{
							header: "Plays",
							cell: (row) => num(row.plays),
							align: "end",
						},
						{
							header: "Time listened",
							cell: (row) => dur(row.ms),
							align: "end",
						},
					]}
					empty="Every track you play that much is in a playlist or saved."
				/>
			</Section>
		</>
	);
}

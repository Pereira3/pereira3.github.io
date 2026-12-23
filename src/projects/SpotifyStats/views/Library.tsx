import { count, date, dur, hours, num } from "@/projects/SpotifyStats/format";
import { ListLimit } from "@/projects/SpotifyStats/views/ListLimit";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import { useShowPicked } from "@/projects/SpotifyStats/views/useShowPicked";
import {
	DataTable,
	Note,
	Section,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

// Library & playlists: what was saved and how much of it was ever played, the
// playlists (choose one to see its tracks), and the saved tracks by listening.
export function LibraryView({
	data,
	query,
	setQuery,
	loading,
}: ViewProps<"library">) {
	const { selected } = data;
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
				<Section ref={detailRef} title={`Tracks in “${selected.name}”`}>
					<DataTable
						// Each playlist's list starts at its own first page.
						key={selected.index}
						label={`Tracks in the playlist ${selected.name}, in its order`}
						rows={selected.tracks.rows}
						total={selected.tracks.total}
						rowKey={(row, index) => `${index} ${row.name}`}
						rank
						columns={[
							{
								header: "Track",
								cell: (row) => row.name,
								sub: (row) => row.artist,
							},
							{ header: "Album", cell: (row) => row.album },
							{ header: "Added", cell: (row) => date(row.added) },
						]}
						empty="This playlist has no tracks."
					/>
				</Section>
			) : (
				query.playlist !== undefined &&
				!loading && (
					<Note>That playlist isn&apos;t in this export.</Note>
				)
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
		</>
	);
}

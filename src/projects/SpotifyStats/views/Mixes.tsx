import { useState } from "react";
import { csv, download } from "@/projects/SpotifyStats/download";
import { count, dur, num } from "@/projects/SpotifyStats/format";
import type { MixKey, MixTrack } from "@/projects/SpotifyStats/types";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	DataTable,
	Note,
	Section,
	Segmented,
} from "@/projects/SpotifyStats/widgets";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

// Each list the engine can send: its title, what it holds, and its file's name.
const LISTS: Record<MixKey, { title: string; note: string; file: string }> = {
	top: {
		title: "Most played",
		note: "The tracks you played the most in the period shown.",
		file: "most-played",
	},
	time: {
		title: "Most time",
		note: "The tracks you spent the most time on.",
		file: "most-time",
	},
	oneEach: {
		title: "One per artist",
		note: "Your most played track of each artist, with no artist twice.",
		file: "one-per-artist",
	},
	forgotten: {
		title: "Forgotten favourites",
		note: "Played 15 times or more, then not once in the last year of the period.",
		file: "forgotten-favourites",
	},
	recent: {
		title: "New favourites",
		note: "First heard in the last 90 days of the period and played 3 times or more.",
		file: "new-favourites",
	},
	early: {
		title: "Where it started",
		note: "The tracks from the first 90 days of the period that you played the most.",
		file: "where-it-started",
	},
	neverSkipped: {
		title: "Never skipped",
		note: "Played 20 times or more without a single skip.",
		file: "never-skipped",
	},
	loops: {
		title: "On a loop",
		note: "Tracks you played 3 times or more in a row, the longest loop first.",
		file: "on-a-loop",
	},
	streaks: {
		title: "Day after day",
		note: "Tracks you played on 3 days in a row or more, the longest run first.",
		file: "day-after-day",
	},
};

const SIZES = [
	{ id: "25", label: "25" },
	{ id: "50", label: "50" },
	{ id: "100", label: "100" },
] as const;

// The engine sends an id only when it is 22 letters and digits; checked here again
// because it becomes part of a file and of what is copied.
const TRACK_ID = /^[0-9A-Za-z]{22}$/;

function uri(track: MixTrack): string {
	return track.id && TRACK_ID.test(track.id)
		? `spotify:track:${track.id}`
		: "";
}

// `list` is the engine's own list and `tracks` the part of it shown: what a button
// says is about both, and goes when either changes.
function Actions({
	file,
	list,
	tracks,
}: {
	file: string;
	list: MixTrack[];
	tracks: MixTrack[];
}) {
	const [said, setSaid] = useState<{
		text: string;
		list: MixTrack[];
		size: number;
	} | null>(null);
	const current =
		said && said.list === list && said.size === tracks.length
			? said.text
			: "";
	// Doing the same thing twice says so, so that it is seen and announced again.
	const say = (text: string) =>
		setSaid({
			text: current === text ? `${text} again` : text,
			list,
			size: tracks.length,
		});
	const links = tracks.map(uri).filter(Boolean);

	const save = () => {
		download(
			`spotify-stats-${file}.csv`,
			csv(
				["Track name", "Artist name", "Spotify URI", "Plays"],
				tracks.map((track) => [
					track.name,
					track.artist,
					uri(track),
					track.plays,
				]),
			),
		);
		say("Saved");
	};
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(links.join("\n"));
			say(`Copied ${count(links.length, "link")}`);
		} catch {
			say("Your browser didn't allow copying");
		}
	};

	return (
		<div className={styles.actions}>
			<span className={styles.actionSaid} role="status">
				{current}
			</span>
			{links.length > 0 && (
				<button
					type="button"
					className={styles.action}
					onClick={() => void copy()}
				>
					Copy Spotify links
				</button>
			)}
			<button type="button" className={styles.action} onClick={save}>
				Download CSV
			</button>
		</div>
	);
}

// Make a playlist: lists of tracks worth one, from the period and content shown. Each
// can be saved as a CSV file or copied as Spotify links; the page itself never talks to
// Spotify.
export function MixesView({ data }: ViewProps<"mixes">) {
	const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("50");
	if (data.mixes.length === 0)
		return (
			<Note>There is no music in this period to make a list from.</Note>
		);

	const hasLinks = data.mixes.some((mix) => mix.tracks.some(uri));
	return (
		<>
			<Note>
				Ready-made lists from your listening. This page never connects
				to Spotify, so it can&apos;t create the playlist for you.
				{hasLinks
					? " Copy a list's Spotify links, then open a playlist in Spotify's desktop app and paste (Ctrl+V or ⌘V): the tracks are added. The CSV file is for tools that import playlists, or for a spreadsheet."
					: " The CSV file is for tools that import playlists, or for a spreadsheet. Spotify links come with the extended streaming history only."}{" "}
				Change the period or the content above to make them about a
				year, a month or any dates.
			</Note>
			<Segmented
				label="Tracks per list"
				options={SIZES}
				value={size}
				onChange={setSize}
			/>
			{data.mixes.map((mix) => {
				const list = LISTS[mix.key];
				// A list this page doesn't know (a newer engine) is left out.
				if (!list) return null;
				const tracks = mix.tracks.slice(0, Number(size));
				return (
					<Section
						key={mix.key}
						title={`${list.title} (${num(tracks.length)})`}
						note={list.note}
						controls={
							<Actions
								file={list.file}
								list={mix.tracks}
								tracks={tracks}
							/>
						}
					>
						<DataTable
							// A new size starts the list at its first page.
							key={size}
							label={`${list.title}: the tracks of this list`}
							rows={tracks}
							rowKey={(row, index) => `${index} ${row.name}`}
							rank
							bar={(row) => row.plays}
							pageSize={5}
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
									header: "Time",
									cell: (row) => dur(row.ms),
									align: "end",
								},
							]}
						/>
					</Section>
				);
			})}
		</>
	);
}

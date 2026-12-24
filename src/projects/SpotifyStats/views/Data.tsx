import { useState } from "react";
import { bytes, num } from "@/projects/SpotifyStats/format";
import type { ExportKind, FileRow } from "@/projects/SpotifyStats/types";
import styles from "@/projects/SpotifyStats/views/Data.module.css";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import {
	DataTable,
	Section,
	Segmented,
	StatCards,
} from "@/projects/SpotifyStats/widgets";

const KINDS: Record<ExportKind, string> = {
	both: "Extended history + account data",
	extended: "Extended streaming history",
	account: "Account data (about one year)",
};

type Shown = "all" | FileRow["status"];

const STATUS: Record<FileRow["status"], string> = {
	read: "Read",
	ignored: "Ignored",
	rejected: "Rejected",
};

const COUNTED = [
	"Time adds up every millisecond played, including skipped tracks.",
	"A play is a stream of 30 seconds or more, the same rule Spotify uses.",
	"Days and hours follow your device's time zone and the moment a stream started (its end time minus the time played).",
	"A track is identified by artist and title, so a single and its album version count as one.",
	"A session is a run of streams with no gap longer than 30 minutes.",
	"A skip is what Spotify marked as skipped; when that mark is missing, a stream ended with the forward button.",
];

const READ = [
	"Read: time, duration, track, artist, album, podcast and audiobook names, each track's Spotify id (for the links in Make a playlist), country code, device type, start and end reason, shuffle, skip, offline and private-session flags; playlists (with their description, follower count and how many tracks were added and removed each month) and saved library; the listener group Spotify puts you in for each artist.",
	"Skipped while reading and never kept: IP address, user name, user agent, the Spotify addresses of episodes, audiobooks and playlists, offline timestamp, who changed a playlist and which tracks each change touched.",
	"Never opened: every file marked “ignored” below.",
	"Nothing was uploaded or saved: your export is only in this page's memory, and is gone when you close it or leave.",
];

// Your data: what was read from the export and what was left out, how the numbers are
// counted, and every file with what happened to it.
export function DataView({ data }: ViewProps<"data">) {
	const [shown, setShown] = useState<Shown>("all");
	const files =
		shown === "all"
			? data.files
			: data.files.filter((file) => file.status === shown);

	return (
		<>
			<StatCards
				items={[
					{ label: "Kind of export", value: KINDS[data.kind] },
					{
						label: "Streams kept",
						value: num(data.streams),
						detail: `read: ${num(data.extendedRecords)} extended, ${num(data.accountRecords)} account`,
					},
					{
						label: "Files read",
						value: num(data.filesRead),
						detail: `${num(data.filesIgnored)} ignored, ${num(data.filesRejected)} rejected · ${num(data.entriesTotal)} entries in the export`,
					},
					{
						label: "Duplicates removed",
						value: num(data.duplicatesRemoved),
						detail: "identical records",
					},
					{
						label: "Overlap dropped",
						value: num(data.overlapDropped),
						detail: "account streams also in the extended history",
					},
					{
						label: "Unreadable records",
						value: num(data.badRecords),
					},
					// Only when two exports with the same playlists were opened together.
					...(data.playlistsMerged > 0
						? [
								{
									label: "Playlists found twice",
									value: num(data.playlistsMerged),
									detail: "kept once, as last changed",
								},
							]
						: []),
					...(data.librariesReplaced > 0
						? [
								{
									label: "Library files found",
									value: num(data.librariesReplaced + 1),
									detail: "only the last one read is shown",
								},
							]
						: []),
					...(data.segmentsReplaced > 0
						? [
								{
									label: "Listener group files found",
									value: num(data.segmentsReplaced + 1),
									detail: "only the last one read is shown",
								},
							]
						: []),
					// Only an export far larger than any real one reaches this.
					...(data.overLimit > 0
						? [
								{
									label: "Streams left out",
									value: num(data.overLimit),
									detail: "past the 5,000,000 this page keeps",
								},
							]
						: []),
					{
						label: "Zero-length streams",
						value: num(data.zeroMs),
						detail: "kept, add no time",
					},
					{
						label: "Streams with no title",
						value: num(data.noContent),
						detail: "kept in the totals only",
					},
				]}
			/>

			<Section title="How the numbers are counted">
				<ul className={styles.points}>
					{COUNTED.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			</Section>

			<Section title="What was read from your export">
				<ul className={styles.points}>
					{READ.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			</Section>

			<Section
				title="Files in the export"
				controls={
					<Segmented
						label="Show"
						options={[
							{ id: "all", label: "All" },
							{ id: "read", label: STATUS.read },
							{ id: "ignored", label: STATUS.ignored },
							{ id: "rejected", label: STATUS.rejected },
						]}
						value={shown}
						onChange={setShown}
					/>
				}
			>
				<DataTable
					// A fresh table for each choice, so "Show more" starts over.
					key={shown}
					label="Files in the export"
					rows={files}
					columns={[
						{ header: "File", cell: (row) => row.name },
						{
							header: "Size",
							cell: (row) => bytes(row.bytes),
							align: "end",
						},
						{
							header: "Records",
							cell: (row) =>
								row.records > 0 ? num(row.records) : "",
							align: "end",
						},
						{
							header: "What happened",
							cell: (row) => STATUS[row.status],
							sub: (row) => row.detail,
						},
					]}
					empty={
						shown === "all"
							? "The export has no files."
							: "No files of that kind."
					}
				/>
			</Section>
		</>
	);
}

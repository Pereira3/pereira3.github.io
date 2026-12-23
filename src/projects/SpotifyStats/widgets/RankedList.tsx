import { dur, num } from "@/projects/SpotifyStats/format";
import { DataTable } from "@/projects/SpotifyStats/widgets/DataTable";
import type { Column } from "@/projects/SpotifyStats/widgets/DataTable";

// What every top list has: a name, the time on it and its plays. ArtistRow, TrackRow,
// AlbumRow and GroupRow all fit as they are.
export type RankedRow = { name: string; ms: number; plays: number };

type RankedListProps<Row extends RankedRow> = {
	// What the list ranks, read out as the table's caption, e.g. "Top artists by time".
	label: string;
	// Already in order, best first (the engine sorts them).
	rows: Row[];
	// List.total: how many there are before the engine's cut.
	total?: number;
	// Which figure the bars show: the time (default) or the plays. Match it to the
	// order the rows came in.
	by?: "time" | "plays";
	// The title of the name column. Default "Name".
	nameTitle?: string;
	// A smaller line under the name, such as a track's artist.
	sub?: (row: Row) => string | null | undefined;
	// More columns after Plays and Time.
	extra?: Column<Row>[];
	rowKey?: (row: Row, index: number) => string | number;
	pageSize?: number;
	// Makes each name a button that picks its row (see DataTable).
	onPick?: (row: Row) => void;
	picked?: (row: Row) => boolean;
	empty?: string;
};

// A top list: rank, name, plays and time, with a bar under each name showing how it
// compares with the first. The usual shape of DataTable, ready to use.
export function RankedList<Row extends RankedRow>({
	label,
	rows,
	total,
	by = "time",
	nameTitle = "Name",
	sub,
	extra = [],
	rowKey,
	pageSize,
	onPick,
	picked,
	empty,
}: RankedListProps<Row>) {
	return (
		<DataTable
			label={label}
			rows={rows}
			total={total}
			rank
			bar={(row) => (by === "plays" ? row.plays : row.ms)}
			columns={[
				{ header: nameTitle, cell: (row) => row.name, sub },
				{
					header: "Plays",
					cell: (row) => num(row.plays),
					align: "end",
				},
				{ header: "Time", cell: (row) => dur(row.ms), align: "end" },
				...extra,
			]}
			rowKey={rowKey}
			pageSize={pageSize}
			onPick={onPick}
			picked={picked}
			empty={empty}
		/>
	);
}

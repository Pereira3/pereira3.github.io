import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import { ChartTip } from "@/projects/SpotifyStats/widgets/ChartTip";
import type { Tip } from "@/projects/SpotifyStats/widgets/ChartTip";
import { TableView } from "@/projects/SpotifyStats/widgets/TableView";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type HeatmapProps = {
	// Names the chart for screen readers and its table.
	label: string;
	// The row and column titles, e.g. the weekdays and the hours. A column title can be
	// "" to leave that column unlabelled.
	rows: string[];
	cols: string[];
	// What the rows are ("Weekday"): the title of the table's first column, which
	// would otherwise be a header with no name. Default "Row".
	rowTitle?: string;
	// values[row][column]. Null leaves the cell blank (a day outside the year).
	values: (number | null)[][];
	// How a value is written in the pointer's box and the table.
	format: (value: number) => string;
	// The pointer's box for one cell: its title, then its lines. Default: "Mon 08" and
	// the value.
	tip?: (row: number, column: number, value: number) => string[];
	// Shows only every nth column title, when they'd crowd. Default: every third when
	// there are more than 12 columns.
	colLabelEvery?: number;
	// The narrowest a cell may get, in pixels. When the cells don't fit, the chart
	// scrolls sideways instead of squeezing them. Default: none, they squeeze.
	minCellSize?: number;
	// A cell's height in pixels. Default 22.
	cellHeight?: number;
	// A table to offer instead of the usual rows-by-columns one, when another shape
	// reads better.
	table?: { head: string[]; rows: string[][] };
};

// A grid of cells shaded by value, from the palest (nothing) to the strongest (the
// most): the hour-by-weekday chart, and what the calendar is drawn with. Pointing at
// a cell shows its figure, and "Show as table" lists them all.
export function Heatmap({
	label,
	rows,
	cols,
	rowTitle = "Row",
	values,
	format,
	tip: tipLines,
	colLabelEvery = cols.length > 12 ? 3 : 1,
	minCellSize,
	cellHeight = 22,
	table,
}: HeatmapProps) {
	const frame = useRef<HTMLDivElement>(null);
	const [tip, setTip] = useState<Tip | null>(null);

	const max = Math.max(0, ...values.flat().map((value) => value ?? 0));
	// A cell with anything at all is told apart from an empty one.
	const level = (value: number) =>
		value > 0 && max > 0 ? 0.14 + 0.86 * (value / max) : 0;

	function point(event: PointerEvent<HTMLDivElement>) {
		const cell = (event.target as HTMLElement).closest<HTMLElement>(
			"[data-cell]",
		);
		const box = frame.current?.getBoundingClientRect();
		if (!cell || !box) return setTip(null);
		const [row, column] = cell.dataset.cell!.split(",").map(Number);
		const value = values[row]?.[column];
		if (value === null || value === undefined) return setTip(null);
		const at = cell.getBoundingClientRect();
		setTip({
			x: at.left + at.width / 2 - box.left,
			y: at.top - box.top - 4,
			width: box.width,
			lines: tipLines
				? tipLines(row, column, value)
				: [`${rows[row]} ${cols[column]}`.trim(), format(value)],
		});
	}

	let peak = { row: 0, column: 0 };
	values.forEach((line, row) =>
		line.forEach((value, column) => {
			if (value === max) peak = { row, column };
		}),
	);
	// Named as the pointer's box names it: a calendar's cell is a date, not a row and column.
	const peakName = tipLines
		? tipLines(peak.row, peak.column, max)[0]
		: `${rows[peak.row]} ${cols[peak.column]}`.trim();
	const summary =
		max > 0
			? `${label}: ${rows.length} rows by ${cols.length} columns, darker means more. The most is ${format(max)} at ${peakName}. The table below has every figure.`
			: `${label}: nothing to show.`;

	const grid = (
		<div
			className={styles.heatGrid}
			style={
				{
					"--columns": cols.length,
					"--min-cell": `${minCellSize ?? 0}px`,
					"--cell-height": `${cellHeight}px`,
					// Many columns get a hairline gap, or the gaps would eat the cells.
					"--cell-gap": cols.length > 30 ? "1px" : "2px",
				} as CSSProperties
			}
			role="img"
			aria-label={summary}
			onPointerMove={point}
			onPointerDown={point}
			onPointerLeave={() => setTip(null)}
		>
			<span />
			{cols.map((title, column) => (
				<span key={column} className={styles.heatCol}>
					{column % colLabelEvery === 0 ? title : ""}
				</span>
			))}
			{rows.map((title, row) => [
				<span key={`row-${row}`} className={styles.heatRow}>
					{title}
				</span>,
				...cols.map((_, column) => {
					const value = values[row]?.[column];
					return value === null || value === undefined ? (
						<span key={`${row}-${column}`} />
					) : (
						<span
							key={`${row}-${column}`}
							className={styles.heatCell}
							data-cell={`${row},${column}`}
							style={{ "--level": level(value) } as CSSProperties}
						/>
					);
				}),
			])}
		</div>
	);

	return (
		<div className={styles.chart}>
			<div ref={frame} className={styles.heatFrame}>
				{minCellSize ? (
					// Scrolls sideways on a narrow screen; it takes focus so the arrow
					// keys can scroll it.
					<div
						className={styles.heatScroll}
						role="region"
						aria-label={label}
						tabIndex={0}
						onScroll={() => setTip(null)}
					>
						{grid}
					</div>
				) : (
					grid
				)}
				<ChartTip tip={tip} />
			</div>
			<p className={styles.heatKey} aria-hidden="true">
				Less
				{[0, 0.25, 0.5, 0.75, 1].map((step) => (
					<span
						key={step}
						className={styles.heatCell}
						style={
							{
								"--level": step === 0 ? 0 : 0.14 + 0.86 * step,
							} as CSSProperties
						}
					/>
				))}
				More
			</p>
			<TableView
				label={label}
				head={table?.head ?? [rowTitle, ...cols]}
				rows={
					table?.rows ??
					rows.map((title, row) => [
						title,
						...cols.map((_, column) => {
							const value = values[row]?.[column];
							return value === null || value === undefined
								? ""
								: format(value);
						}),
					])
				}
			/>
		</div>
	);
}

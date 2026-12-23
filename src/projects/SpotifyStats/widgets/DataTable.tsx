import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import { num } from "@/projects/SpotifyStats/format";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

export type Column<Row> = {
	// The column's title.
	header: string;
	// The cell's text. Names from the export go here as they are: they're only ever
	// drawn as text.
	cell: (row: Row, index: number) => string;
	// A second, smaller line under it, such as a track's artist. Nothing when empty.
	sub?: (row: Row) => string | null | undefined;
	// Numbers line up on the right: give "end". Default "start".
	align?: "start" | "end";
};

type DataTableProps<Row> = {
	// What the table lists, read out as its caption (not shown).
	label: string;
	columns: Column<Row>[];
	rows: Row[];
	// Tells rows apart when the list changes. Default: the row's place.
	rowKey?: (row: Row, index: number) => string | number;
	// Numbers the rows from 1 in a first column.
	rank?: boolean;
	// Draws a bar under each row's first cell, as long as this value is of the
	// largest one: what turns a table into a ranked bar chart.
	bar?: (row: Row) => number;
	// Rows shown at first; each "Show more" adds as many, and at least 25. Default 25;
	// 0 shows all.
	pageSize?: number;
	// How many rows exist before the engine cut the list (List.total), to say so when
	// there are more than were sent.
	total?: number;
	// Makes each row's first cell a button that picks the row (an artist's detail, a
	// playlist's tracks). `picked` says which row is the picked one.
	onPick?: (row: Row) => void;
	picked?: (row: Row) => boolean;
	// Shown instead of the table when there are no rows.
	empty?: string;
};

// A table of rows from the report, optionally ranked and with bars. Long lists start
// short and grow with "Show more". Wider than its space, it scrolls sideways on its own
// rather than stretching the page.
export function DataTable<Row>({
	label,
	columns,
	rows,
	rowKey,
	rank = false,
	bar,
	pageSize = 25,
	total,
	onPick,
	picked,
	empty = "Nothing to list.",
}: DataTableProps<Row>) {
	const [shown, setShown] = useState(pageSize);
	const scroller = useRef<HTMLDivElement>(null);
	if (rows.length === 0) return <p className={styles.note}>{empty}</p>;

	const visible = pageSize > 0 ? rows.slice(0, shown) : rows;
	const largest = bar ? Math.max(0, ...rows.map(bar)) : 0;
	const all = total ?? rows.length;

	return (
		<div className={styles.table}>
			<div
				ref={scroller}
				className={styles.tableScroll}
				role="region"
				aria-label={label}
				tabIndex={0}
			>
				<table>
					<caption className="visually-hidden">{label}</caption>
					<thead>
						<tr>
							{rank && (
								<th scope="col" className={styles.rank}>
									<span aria-hidden="true">#</span>
									<span className="visually-hidden">
										Rank
									</span>
								</th>
							)}
							{columns.map((column, index) => (
								<th
									key={index}
									scope="col"
									className={
										column.align === "end"
											? styles.end
											: undefined
									}
								>
									{column.header}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{visible.map((row, index) => {
							const isPicked = picked?.(row) ?? false;
							return (
								<tr
									key={rowKey ? rowKey(row, index) : index}
									className={
										isPicked ? styles.pickedRow : undefined
									}
								>
									{rank && (
										<td className={styles.rank}>
											{index + 1}
										</td>
									)}
									{columns.map((column, at) => {
										const text = column.cell(row, index);
										const sub = column.sub?.(row);
										const content = (
											<>
												{at === 0 && onPick ? (
													<button
														type="button"
														className={styles.pick}
														aria-pressed={isPicked}
														onClick={() =>
															onPick(row)
														}
													>
														{text}
													</button>
												) : (
													text
												)}
												{sub && (
													<span
														className={styles.sub}
													>
														{sub}
													</span>
												)}
												{at === 0 && bar && (
													<span
														className={
															styles.rowBar
														}
														style={
															{
																"--share":
																	largest > 0
																		? Math.max(
																				bar(
																					row,
																				),
																				0,
																			) /
																			largest
																		: 0,
															} as CSSProperties
														}
													/>
												)}
											</>
										);
										const className =
											at === 0
												? bar
													? `${styles.first} ${styles.barred}`
													: styles.first
												: column.align === "end"
													? styles.end
													: undefined;
										// The first cell names the row, for screen readers.
										return at === 0 ? (
											<th
												key={at}
												scope="row"
												className={className}
											>
												{content}
											</th>
										) : (
											<td key={at} className={className}>
												{content}
											</td>
										);
									})}
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
			{(visible.length < rows.length || all > visible.length) && (
				<p className={styles.tableFoot}>
					<span>
						Showing {num(visible.length)} of {num(all)}
						{all > rows.length &&
							visible.length === rows.length &&
							` (only the first ${num(rows.length)} are loaded)`}
					</span>
					{visible.length < rows.length && (
						<button
							type="button"
							className={styles.more}
							onClick={() => {
								const next = shown + Math.max(pageSize, 25);
								// The last press removes this button: the keyboard
								// moves to the table instead of being dropped at the
								// top of the page.
								if (next >= rows.length)
									scroller.current?.focus({
										preventScroll: true,
									});
								setShown(next);
							}}
						>
							Show more
						</button>
					)}
				</p>
			)}
		</div>
	);
}

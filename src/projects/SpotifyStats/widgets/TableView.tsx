import { useState } from "react";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type TableViewProps = {
	// What the figures are, read out as the table's caption.
	label: string;
	head: string[];
	rows: string[][];
};

// A chart's figures as a table, folded away under "Show as table": the text version of
// every chart, for screen readers and for anyone who wants the exact numbers.
// The rows are only built once it's opened, as a chart of days can have thousands.
export function TableView({ label, head, rows }: TableViewProps) {
	const [open, setOpen] = useState(false);
	return (
		<details
			className={styles.tableView}
			onToggle={(event) => setOpen(event.currentTarget.open)}
		>
			<summary>Show as table</summary>
			{open && (
				// A long or wide table scrolls inside this box, which takes focus so
				// the arrow keys can scroll it.
				<div
					className={styles.tableViewScroll}
					role="region"
					aria-label={`${label}, as a table`}
					tabIndex={0}
				>
					<table className={styles.plainTable}>
						<caption className="visually-hidden">{label}</caption>
						<thead>
							<tr>
								{head.map((title, index) => (
									<th key={index} scope="col">
										{title}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map((row, index) => (
								<tr key={index}>
									{row.map((cell, column) =>
										column === 0 ? (
											<th key={column} scope="row">
												{cell}
											</th>
										) : (
											<td key={column}>{cell}</td>
										),
									)}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</details>
	);
}

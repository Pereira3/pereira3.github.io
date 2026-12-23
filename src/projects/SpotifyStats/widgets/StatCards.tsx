import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

export type Stat = {
	// What the figure is, e.g. "Listening time".
	label: string;
	// The figure, already written out (see format.ts). A name from the export is fine:
	// it's drawn as text.
	value: string;
	// A smaller line under it, such as "12.3 days of sound".
	detail?: string;
};

// A row of cards, each with one headline figure, that wraps to fit the screen.
export function StatCards({ items }: { items: Stat[] }) {
	return (
		<dl className={styles.cards}>
			{items.map((item) => (
				<div key={item.label} className={styles.card}>
					<dt>{item.label}</dt>
					{/* A long value, like an artist's name, is set smaller so it fits. */}
					<dd
						className={
							item.value.length > 14
								? styles.cardValueLong
								: styles.cardValue
						}
					>
						{item.value}
					</dd>
					{item.detail && (
						<dd className={styles.cardDetail}>{item.detail}</dd>
					)}
				</div>
			))}
		</dl>
	);
}

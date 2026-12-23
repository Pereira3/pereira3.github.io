import type { CSSProperties } from "react";
import { share } from "@/projects/SpotifyStats/format";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type ShareBarProps = {
	// What the whole is, for screen readers, e.g. "Listening by part of the day".
	label: string;
	// The parts, at most 8. Each keeps its color by its place in this list, so keep the
	// order the same from one period to the next (don't sort by size).
	parts: { name: string; value: number }[];
	// How a part's value is written beside its share.
	format: (value: number) => string;
};

// How a whole splits into parts: one bar cut into colored pieces, and under it each
// part's name, value and share, so the colors are never the only way to read it.
export function ShareBar({ label, parts, format }: ShareBarProps) {
	const whole = parts.reduce((sum, part) => sum + Math.max(part.value, 0), 0);
	if (whole <= 0) return <p className={styles.note}>Nothing to show.</p>;
	return (
		<div className={styles.share}>
			{/* The list below says everything the bar shows. */}
			<div className={styles.shareBar} aria-hidden="true">
				{parts.map(
					(part, index) =>
						part.value > 0 && (
							<span
								key={index}
								style={
									{
										flexGrow: part.value,
										background: `var(--series-${index + 1})`,
									} as CSSProperties
								}
							/>
						),
				)}
			</div>
			<ul className={styles.shareList} aria-label={label}>
				{parts.map((part, index) => (
					<li key={index}>
						<span
							className={styles.swatch}
							style={{ background: `var(--series-${index + 1})` }}
						/>
						<span className={styles.shareName}>{part.name}</span>
						<span className={styles.shareValue}>
							{share(part.value, whole)}
							<span className={styles.shareDetail}>
								{format(part.value)}
							</span>
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

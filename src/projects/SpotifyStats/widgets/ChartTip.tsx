import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

// The small box that follows the pointer over a chart, naming what's under it.
// `x` and `y` are where it points, in pixels from the chart's top left corner, and
// `width` is the chart's, so the box can stay inside it.
export type Tip = { x: number; y: number; width: number; lines: string[] };

// Roughly half the box's widest size: how close its middle may get to an edge.
const HALF = 84;

// Hidden from screen readers: every chart has its figures as a table too.
// The chart it's in must be `position: relative`.
export function ChartTip({ tip }: { tip: Tip | null }) {
	if (!tip) return null;
	const left =
		tip.width > HALF * 2
			? Math.min(Math.max(tip.x, HALF), tip.width - HALF)
			: tip.width / 2;
	return (
		<div
			className={styles.tip}
			style={{ left, top: Math.max(tip.y, 0) }}
			aria-hidden="true"
		>
			{tip.lines.map((line, index) => (
				// The first line names the bar or cell; the rest are its values.
				<span
					key={index}
					className={index === 0 ? styles.tipTitle : undefined}
				>
					{line}
				</span>
			))}
		</div>
	);
}

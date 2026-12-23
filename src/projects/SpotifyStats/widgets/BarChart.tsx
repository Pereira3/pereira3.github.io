import { useState } from "react";
import type { PointerEvent } from "react";
import { hours, num, pct } from "@/projects/SpotifyStats/format";
import { ChartTip } from "@/projects/SpotifyStats/widgets/ChartTip";
import type { Tip } from "@/projects/SpotifyStats/widgets/ChartTip";
import { TableView } from "@/projects/SpotifyStats/widgets/TableView";
import { useElementWidth } from "@/projects/SpotifyStats/widgets/useElementWidth";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

// What the values are, which decides the axis and how each one is written:
// "duration" is milliseconds (shown as hours), "count" is whole things, and "percent"
// is a fraction from 0 to 1.
export type BarUnit = "duration" | "count" | "percent";

export type BarSeries = { name: string; values: number[] };

type BarChartProps = {
	// Names the chart for screen readers and its table, e.g. "Hours per month".
	label: string;
	// One per bar, e.g. the months. Untrusted text is fine: it's drawn as text.
	labels: string[];
	// The bars' values, one per label…
	values?: number[];
	// …or several series stacked in each bar (at most 8, each keeps its color by its
	// place in this list). Give one or the other.
	series?: BarSeries[];
	unit: BarUnit;
	// How a value is written in the pointer's box and the table. Default: hours for
	// "duration", a whole number for "count", a percentage for "percent".
	format?: (value: number) => string;
	// The table's column titles: what the labels are ("Month") and, for a single series,
	// what the values are ("Time").
	labelTitle?: string;
	valueTitle?: string;
	// The chart's height in pixels. Default 220.
	height?: number;
};

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

const DEFAULT_FORMAT: Record<BarUnit, (value: number) => string> = {
	duration: hours,
	count: num,
	percent: pct,
};

const DEFAULT_TITLE: Record<BarUnit, string> = {
	duration: "Time",
	count: "Count",
	percent: "Share",
};

// A round step near `rough`: 1, 2 or 5 times a power of ten.
function niceStep(rough: number): number {
	const power = 10 ** Math.floor(Math.log10(rough));
	const lead = rough / power;
	return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power;
}

// The axis for values up to `max`: where it ends and the lines drawn across, each with
// its text. Times are in hours, or minutes when there's under two hours.
function scale(highest: number, unit: BarUnit) {
	// Nothing but zeros (no shuffled streams, say): a plain axis up to 100%, to one
	// hour or to 1, instead of one stretched around nothing ("0%", "0.00%", "0.00%").
	const max =
		highest > 0
			? highest
			: unit === "percent"
				? 1
				: unit === "duration"
					? HOUR_MS
					: 1;
	const one =
		unit === "duration"
			? max >= 2 * HOUR_MS
				? HOUR_MS
				: MINUTE_MS
			: unit === "percent"
				? 0.01
				: 1;
	const suffix =
		unit === "duration"
			? one === HOUR_MS
				? " h"
				: " min"
			: unit === "percent"
				? "%"
				: "";
	const most = Math.max(max / one, unit === "count" ? 1 : 0.001);
	let step = niceStep(most / 4);
	if (unit === "count") step = Math.max(1, step); // no half things
	const lines = Math.ceil(most / step - 1e-9);
	return {
		top: lines * step * one,
		ticks: Array.from({ length: lines + 1 }, (_, index) => {
			const value = index * step;
			return {
				value: value * one,
				// Avoids 0.30000000000000004.
				text: `${Number.isInteger(value) ? num(value) : value.toFixed(step < 0.1 ? 2 : 1)}${suffix}`,
			};
		}),
	};
}

// Upright bars, one per label, for values over time or by category. With `series`, each
// bar stacks them, with a legend. Pointing at a bar shows its figures, and "Show as
// table" lists them all. Drawn to the width it's given, from a phone to a desktop:
// thousands of bars (every day of ten years) simply get thinner.
export function BarChart({
	label,
	labels,
	values,
	series,
	unit,
	format = DEFAULT_FORMAT[unit],
	labelTitle = "Period",
	valueTitle = DEFAULT_TITLE[unit],
	height = 220,
}: BarChartProps) {
	const [ref, width] = useElementWidth<HTMLDivElement>();
	const [hovered, setHovered] = useState<number | null>(null);

	const stacked = series !== undefined;
	const all: BarSeries[] = series ?? [
		{ name: valueTitle, values: values ?? [] },
	];
	const n = labels.length;
	// A value that's missing or isn't a number draws as nothing.
	const at = (s: BarSeries, index: number) => {
		const value = s.values[index];
		return Number.isFinite(value) && value > 0 ? value : 0;
	};
	const totals = labels.map((_, index) =>
		all.reduce((sum, s) => sum + at(s, index), 0),
	);
	const max = Math.max(0, ...totals);
	const { top, ticks } = scale(max, unit);

	// The plot's box inside the drawing: room on the left for the axis texts (about
	// 6.5 pixels a character) and below for the labels.
	const left = Math.max(...ticks.map((tick) => tick.text.length)) * 6.5 + 10;
	const right = 4;
	const above = 8;
	const below = 22;
	const plotWidth = Math.max(width - left - right, 1);
	const plotHeight = height - above - below;
	const barWidth = n > 0 ? plotWidth / n : plotWidth;
	// Bars wide enough get a gap between them; thin ones touch, or they'd vanish.
	const gap = barWidth >= 4 ? Math.min(barWidth * 0.2, 6) : 0;
	const y = (value: number) => above + plotHeight * (1 - value / top);

	// Each series is one path of all its bars, which stays quick with thousands.
	const base = totals.map(() => 0);
	const paths = all.map((s, order) => {
		const last = order === all.length - 1;
		let path = "";
		for (let index = 0; index < n; index++) {
			const value = at(s, index);
			if (value === 0) continue;
			const x = left + index * barWidth + gap / 2;
			const wide = Math.max(barWidth - gap, 0.5);
			const from = y(base[index]);
			base[index] += value;
			const to = y(base[index]);
			// Only a bar's top end is rounded; it stands square on the baseline.
			const round =
				last && wide >= 6 ? Math.min(3, wide / 2, from - to) : 0;
			path +=
				`M${x.toFixed(2)} ${from.toFixed(2)}V${(to + round).toFixed(2)}` +
				`Q${x.toFixed(2)} ${to.toFixed(2)} ${(x + round).toFixed(2)} ${to.toFixed(2)}` +
				`H${(x + wide - round).toFixed(2)}` +
				`Q${(x + wide).toFixed(2)} ${to.toFixed(2)} ${(x + wide).toFixed(2)} ${(to + round).toFixed(2)}` +
				`V${from.toFixed(2)}Z`;
		}
		return path;
	});

	// As many labels under the bars as fit without touching, evenly spread.
	const labelWidth =
		Math.max(0, ...labels.map((text) => text.length)) * 6.5 + 12;
	const every = Math.max(1, Math.ceil(labelWidth / barWidth));
	const shownLabels = labels
		.map((text, index) => ({
			text,
			index,
			x: left + (index + 0.5) * barWidth,
		}))
		.filter(
			(item) =>
				item.index % every === 0 &&
				item.x - labelWidth / 2 >= 0 &&
				item.x + labelWidth / 2 <= width + 6,
		);

	function point(event: PointerEvent<SVGRectElement>) {
		const box = event.currentTarget.getBoundingClientRect();
		const index = Math.floor((event.clientX - box.left) / barWidth);
		setHovered(n > 0 ? Math.min(Math.max(index, 0), n - 1) : null);
	}

	const lines = (index: number) =>
		stacked
			? [
					labels[index],
					...all.map((s) => `${s.name}: ${format(at(s, index))}`),
					...(all.length > 1
						? [`Total: ${format(totals[index])}`]
						: []),
				]
			: [labels[index], format(totals[index])];
	const tip: Tip | null =
		hovered !== null && hovered < n
			? {
					x: left + (hovered + 0.5) * barWidth,
					y: y(totals[hovered]) - 6,
					width,
					lines: lines(hovered),
				}
			: null;

	const peak = totals.indexOf(max);
	const summary =
		n === 0 || max === 0
			? `${label}: nothing to show.`
			: `${label}: ${n} ${n === 1 ? "bar" : "bars"}, highest ${labels[peak]} with ${format(max)}. The table below has every figure.`;

	return (
		<div className={styles.chart}>
			{stacked && (
				<ul className={styles.legend}>
					{all.map((s, order) => (
						<li key={order}>
							<span
								className={styles.swatch}
								style={{
									background: `var(--series-${order + 1})`,
								}}
							/>
							{s.name}
						</li>
					))}
				</ul>
			)}
			<div ref={ref} className={styles.plot} style={{ height }}>
				{width > 0 && (
					<svg
						width={width}
						height={height}
						role="img"
						aria-label={summary}
					>
						{ticks.map((tick) => (
							<g key={tick.value}>
								<line
									className={
										tick.value === 0
											? styles.baseline
											: styles.gridLine
									}
									x1={left}
									x2={width - right}
									y1={y(tick.value)}
									y2={y(tick.value)}
								/>
								<text
									className={styles.axisText}
									x={left - 6}
									y={y(tick.value)}
									textAnchor="end"
									dominantBaseline="middle"
								>
									{tick.text}
								</text>
							</g>
						))}
						{/* A soft band behind the bar being pointed at, so even a
						    hair-thin or empty one shows which it is. */}
						{tip && hovered !== null && (
							<rect
								className={styles.hoverBand}
								x={left + hovered * barWidth}
								y={above}
								width={Math.max(barWidth, 1)}
								height={plotHeight}
							/>
						)}
						{paths.map((path, order) => (
							<path
								key={order}
								className={
									stacked ? styles.stackedBars : styles.bars
								}
								style={
									stacked
										? { fill: `var(--series-${order + 1})` }
										: undefined
								}
								d={path}
							/>
						))}
						{shownLabels.map((item) => (
							<text
								key={item.index}
								className={styles.axisText}
								x={item.x}
								y={height - 6}
								textAnchor="middle"
							>
								{item.text}
							</text>
						))}
						{/* Catches the pointer over the whole plot, so a bar doesn't
						    have to be hit exactly. */}
						<rect
							x={left}
							y={above}
							width={plotWidth}
							height={plotHeight}
							fill="transparent"
							onPointerMove={point}
							onPointerDown={point}
							onPointerLeave={() => setHovered(null)}
						/>
					</svg>
				)}
				<ChartTip tip={tip} />
			</div>
			<TableView
				label={label}
				head={[labelTitle, ...all.map((s) => s.name)]}
				rows={labels.map((text, index) => [
					text,
					...all.map((s) => format(at(s, index))),
				])}
			/>
		</div>
	);
}

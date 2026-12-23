import { useEffect, useRef } from "react";
import { download } from "@/projects/SpotifyStats/download";
import { date, hours, num } from "@/projects/SpotifyStats/format";
import type { Overview, Report } from "@/projects/SpotifyStats/types";
import { Note, Section } from "@/projects/SpotifyStats/widgets";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

// The picture's size: 4 by 5, which most places show whole.
const WIDTH = 1080;
const HEIGHT = 1350;
const EDGE = 84;

const PERIODS: Record<Report["filter"]["period"], string> = {
	all: "All time",
	last30: "Last 30 days",
	last365: "Last 365 days",
	year: "",
	custom: "My dates",
};

// The theme's colors as the canvas needs them: the page's variables are light-dark()
// pairs, which only an element's own style turns into one color.
function themeColors(): Record<"bg" | "text" | "muted" | "rule", string> {
	const probe = document.createElement("span");
	probe.style.display = "none";
	document.body.append(probe);
	const read = (name: string) => {
		probe.style.color = `var(${name})`;
		return getComputedStyle(probe).color;
	};
	const colors = {
		bg: read("--surface"),
		text: read("--text"),
		muted: read("--text-muted"),
		rule: read("--rule"),
	};
	probe.remove();
	return colors;
}

// `text` cut with "…" to fit `width` in the font the canvas is set to.
function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
	if (ctx.measureText(text).width <= width) return text;
	let cut = [...text];
	while (cut.length > 1 && ctx.measureText(`${cut.join("")}…`).width > width)
		cut = cut.slice(0, -1);
	return `${cut.join("").trimEnd()}…`;
}

// Draws the card. Every name is drawn as text on the picture: nothing from the export
// is read as markup.
function draw(canvas: HTMLCanvasElement, data: Overview, report: Report) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const colors = themeColors();
	const family = getComputedStyle(document.body).fontFamily;
	const font = (size: number, weight = 400) => {
		ctx.font = `${weight} ${size}px ${family}`;
	};
	const inner = WIDTH - EDGE * 2;

	ctx.fillStyle = colors.bg;
	ctx.fillRect(0, 0, WIDTH, HEIGHT);
	ctx.textBaseline = "alphabetic";

	// What it is and the period.
	ctx.fillStyle = colors.muted;
	font(30, 600);
	ctx.fillText("MY SPOTIFY STATS", EDGE, 130);
	ctx.fillStyle = colors.text;
	font(96, 700);
	const { filter } = report;
	const title =
		filter.period === "year" && filter.year !== null
			? String(filter.year)
			: PERIODS[filter.period];
	ctx.fillText(fit(ctx, title, inner), EDGE, 240);
	ctx.fillStyle = colors.muted;
	font(32);
	ctx.fillText(`${date(data.firstDay)} – ${date(data.lastDay)}`, EDGE, 296);

	// The headline number, then four smaller ones.
	ctx.fillStyle = colors.text;
	font(150, 700);
	const time = hours(data.totalMs);
	ctx.fillText(time, EDGE, 480);
	const after = EDGE + ctx.measureText(time).width + 24;
	ctx.fillStyle = colors.muted;
	font(36);
	ctx.fillText("of listening", after, 480);

	const facts = [
		[num(data.plays), "plays"],
		[num(data.artists), "artists"],
		[num(data.tracks), "tracks"],
		[num(data.activeDays), "days"],
	];
	const step = inner / facts.length;
	facts.forEach(([value, label], index) => {
		const x = EDGE + step * index;
		ctx.fillStyle = colors.text;
		font(52, 700);
		ctx.fillText(value, x, 590);
		ctx.fillStyle = colors.muted;
		font(28);
		ctx.fillText(label, x, 630);
	});

	ctx.fillStyle = colors.rule;
	ctx.fillRect(EDGE, 680, inner, 2);

	// Two lists side by side.
	const gap = 56;
	const column = (inner - gap) / 2;
	const lists = [
		{
			title: "TOP ARTISTS",
			rows: data.topArtists.map((artist) => [
				artist.name,
				hours(artist.ms),
			]),
		},
		{
			title: "TOP TRACKS",
			rows: data.topTracks.map((track) => [track.name, track.artist]),
		},
	];
	lists.forEach((list, side) => {
		const x = EDGE + (column + gap) * side;
		ctx.fillStyle = colors.muted;
		font(28, 600);
		ctx.fillText(list.title, x, 750);
		list.rows.forEach(([name, detail], index) => {
			const y = 830 + index * 92;
			ctx.fillStyle = colors.muted;
			font(34, 700);
			ctx.fillText(String(index + 1), x, y);
			ctx.fillStyle = colors.text;
			font(34, 600);
			ctx.fillText(fit(ctx, name, column - 50), x + 50, y);
			ctx.fillStyle = colors.muted;
			font(26);
			ctx.fillText(fit(ctx, detail, column - 50), x + 50, y + 36);
		});
	});

	ctx.fillStyle = colors.muted;
	font(26);
	ctx.fillText(`${location.host}/spotify-stats`, EDGE, HEIGHT - 70);
}

// A picture of the period's headline numbers and favourites, to keep or share. It is
// drawn in the page and saved by the browser: sharing it is up to the visitor.
export function SummaryCard({
	data,
	report,
}: {
	data: Overview;
	report: Report;
}) {
	const ref = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = ref.current;
		if (!canvas) return;
		const paint = () => draw(canvas, data, report);
		paint();
		// Again once the site's font is in, and whenever the color theme changes.
		let gone = false;
		void document.fonts.ready.then(() => {
			if (!gone) paint();
		});
		const watcher = new MutationObserver(paint);
		watcher.observe(document.documentElement, { attributes: true });
		// With no theme chosen, the colors follow the device's light or dark setting.
		const dark = window.matchMedia("(prefers-color-scheme: dark)");
		dark.addEventListener("change", paint);
		return () => {
			gone = true;
			watcher.disconnect();
			dark.removeEventListener("change", paint);
		};
	}, [data, report]);

	const save = () => {
		ref.current?.toBlob((blob) => {
			if (blob) download("spotify-stats-card.png", blob);
		}, "image/png");
	};

	return (
		<Section
			title="Summary card"
			note="A picture of this period to keep or share, in the colors of the theme you're using. Change the period above to make it about a year."
			controls={
				<div className={styles.actions}>
					<button
						type="button"
						className={styles.action}
						onClick={save}
					>
						Download image
					</button>
				</div>
			}
		>
			<canvas
				ref={ref}
				className={styles.cardPreview}
				width={WIDTH}
				height={HEIGHT}
				role="img"
				aria-label={`Summary card: ${hours(data.totalMs)} of listening, ${num(data.plays)} plays, your five most listened artists and tracks`}
			/>
			<Note>
				It names your top artists and tracks. It is made on your device
				and goes nowhere unless you share it.
			</Note>
		</Section>
	);
}

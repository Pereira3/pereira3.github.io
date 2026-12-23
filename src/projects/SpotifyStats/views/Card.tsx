import { useEffect, useRef, useState } from "react";
import { download } from "@/projects/SpotifyStats/download";
import {
	count,
	date,
	dur,
	hours,
	HOURS,
	num,
	pct,
	WEEKDAYS_LONG,
} from "@/projects/SpotifyStats/format";
import type {
	Card,
	CardRow,
	Content,
	Report,
} from "@/projects/SpotifyStats/types";
import type { ViewProps } from "@/projects/SpotifyStats/views/props";
import { Check, Note, Segmented } from "@/projects/SpotifyStats/widgets";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

// ---- What the visitor can choose ----

// The numbers under the headline. Each says how it reads on the card; one the export
// can't give (a rate without the extended history) is left out of the choices.
const FACTS = {
	plays: ["Plays", "plays", (d: Card) => num(d.plays)],
	artists: ["Artists", "artists", (d: Card) => num(d.artists)],
	tracks: ["Tracks", "tracks", (d: Card) => num(d.tracks)],
	albums: ["Albums", "albums", (d: Card) => num(d.albums)],
	days: ["Days listened", "days listened", (d: Card) => num(d.activeDays)],
	perDay: [
		"Average a day",
		"a day, when listening",
		(d: Card) => dur(d.activeDays > 0 ? d.totalMs / d.activeDays : 0),
	],
	streak: [
		"Longest streak",
		"days in a row",
		(d: Card) => num(d.longestStreak),
	],
	newArtists: ["New artists", "new artists", (d: Card) => num(d.newArtists)],
	biggestDay: [
		"Biggest day",
		"on the biggest day",
		(d: Card) => hours(d.biggestDay.ms),
	],
	sessions: ["Sessions", "sessions", (d: Card) => num(d.sessions)],
	longestSession: [
		"Longest session",
		"longest session",
		(d: Card) => dur(d.longestSessionMs),
	],
	peakHour: [
		"Favourite hour",
		"favourite hour",
		// The hour it begins, which fits where three share a line.
		(d: Card) => `${HOURS[d.peakHour]}:00`,
	],
	peakWeekday: [
		"Favourite weekday",
		"favourite day",
		(d: Card) => WEEKDAYS_LONG[d.peakWeekday],
	],
	skipRate: [
		"Skip rate",
		"skipped",
		(d: Card) => (d.skipRate === null ? null : pct(d.skipRate)),
	],
	shuffleRate: [
		"Shuffle rate",
		"on shuffle",
		(d: Card) => (d.shuffleRate === null ? null : pct(d.shuffleRate)),
	],
} satisfies Record<string, [string, string, (data: Card) => string | null]>;
type FactId = keyof typeof FACTS;
const FACT_IDS = Object.keys(FACTS) as FactId[];
const MAX_FACTS = 6;

const LISTS = {
	artists: ["Top artists", (d: Card) => d.topArtists],
	tracks: ["Top tracks", (d: Card) => d.topTracks],
	albums: ["Top albums", (d: Card) => d.topAlbums],
} satisfies Record<string, [string, (data: Card) => CardRow[]]>;
type ListId = keyof typeof LISTS;
const LIST_IDS = Object.keys(LISTS) as ListId[];

// The picture's sizes: 4 by 5, which most places show whole; a square; and a tall one
// for stories.
const SHAPES = {
	portrait: ["Portrait", 1350],
	square: ["Square", 1080],
	story: ["Story", 1920],
} as const;
type Shape = keyof typeof SHAPES;

// An accent for the headline and the ranks: [on a dark card, on a light one].
const ACCENTS = {
	none: ["None", "", ""],
	green: ["Green", "#3fb950", "#1a7f37"],
	blue: ["Blue", "#58a6ff", "#0969da"],
	violet: ["Violet", "#bc8cff", "#8250df"],
	orange: ["Orange", "#f0883e", "#bc4c00"],
	pink: ["Pink", "#f778ba", "#bf3989"],
} as const;
type Accent = keyof typeof ACCENTS;

type Choices = {
	title: string;
	shape: Shape;
	look: "theme" | "dark" | "light";
	accent: Accent;
	headline: "hours" | "days" | "minutes";
	facts: FactId[];
	lists: ListId[];
	rows: "3" | "5" | "10";
	beside: "plays" | "time" | "none";
	ranks: boolean;
	dates: boolean;
	address: boolean;
};

const DEFAULTS: Choices = {
	title: "",
	shape: "portrait",
	look: "theme",
	accent: "none",
	headline: "hours",
	facts: ["plays", "artists", "tracks", "days"],
	lists: ["artists", "tracks"],
	rows: "5",
	beside: "plays",
	ranks: true,
	dates: true,
	address: true,
};
const TITLE = "My Spotify Stats";
const MAX_TITLE = 40;

// The choices outlive the view, so that looking at another view and coming back doesn't
// undo them. Only in the page's memory, like everything here: a reload starts over.
let kept = DEFAULTS;

// ---- Drawing ----

const WIDTH = 1080;
const EDGE = 84;

const PERIODS: Record<Report["filter"]["period"], string> = {
	all: "All time",
	last30: "Last 30 days",
	last365: "Last 365 days",
	year: "",
	custom: "My dates",
};

type Colors = Record<"bg" | "text" | "muted" | "rule", string>;
const DARK: Colors = {
	bg: "#151b23",
	text: "#f0f6fc",
	muted: "#9198a1",
	rule: "#3d444d",
};
const LIGHT: Colors = {
	bg: "#ffffff",
	text: "#1f2328",
	muted: "#59636e",
	rule: "#d1d9e0",
};

// The theme's colors as the canvas needs them: the page's variables are light-dark()
// pairs, which only an element's own style turns into one color.
function themeColors(): Colors {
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

// The numbers that count music alone: with only podcasts or audiobooks shown they
// would all read 0 over lists of shows, so they aren't offered then.
const OF_MUSIC: FactId[] = ["artists", "tracks", "albums", "newArtists"];

// The numbers that can be on the card: those this export can give (a rate needs the
// extended history) and that mean something under the content shown.
function offeredFacts(data: Card, content: Content): FactId[] {
	const spoken = content === "podcasts" || content === "audiobooks";
	return FACT_IDS.filter(
		(id) =>
			FACTS[id][2](data) !== null && !(spoken && OF_MUSIC.includes(id)),
	);
}

// The facts chosen, of those offered, as [value, words].
function factsOf(
	data: Card,
	content: Content,
	choices: Choices,
): [string, string][] {
	const offered = offeredFacts(data, content);
	return choices.facts
		.filter((id) => offered.includes(id))
		.map((id) => [FACTS[id][2](data) ?? "", FACTS[id][1]]);
}

// A list's title: with only podcasts or audiobooks shown, the lists hold shows and
// episodes, or books and chapters, and say so.
function listTitle(id: ListId, content: Content): string {
	const spoken =
		content === "podcasts"
			? ["Top shows", "Top episodes"]
			: content === "audiobooks"
				? ["Top books", "Top chapters"]
				: null;
	if (spoken && id !== "albums") return spoken[id === "artists" ? 0 : 1];
	return LISTS[id][0];
}

// The headline is always the total listening time; only its unit changes. The unit is
// part of the figure ("21.6 days"), so days of sound aren't taken for days listened.
function headline(data: Card, unit: Choices["headline"]): [string, string] {
	const figure =
		unit === "minutes"
			? `${num(data.totalMs / 60_000)} min`
			: unit === "days"
				? `${(data.totalMs / 86_400_000).toFixed(1)} days`
				: hours(data.totalMs);
	return [figure, "of listening"];
}

// `text` on up to `lines` lines of `width`, broken between words; what is left over
// is cut with "…" on the last one.
function wrap(
	ctx: CanvasRenderingContext2D,
	text: string,
	width: number,
	lines: number,
): string[] {
	const out: string[] = [];
	let rest = text.trim();
	while (rest && out.length < lines - 1) {
		if (ctx.measureText(rest).width <= width) break;
		const words = rest.split(" ");
		let taken = 1;
		while (
			taken < words.length &&
			ctx.measureText(words.slice(0, taken + 1).join(" ")).width <= width
		)
			taken += 1;
		// One word wider than the line can only be cut.
		if (ctx.measureText(words[0]).width > width) break;
		out.push(words.slice(0, taken).join(" "));
		rest = words.slice(taken).join(" ");
	}
	if (rest) out.push(fit(ctx, rest, width));
	return out;
}

// What goes under a name in a list: whose it is, and the figure chosen.
function detail(row: CardRow, beside: Choices["beside"]): string[] {
	const figure =
		beside === "plays"
			? count(row.plays, "play")
			: beside === "time"
				? hours(row.ms)
				: "";
	return [row.artist ?? "", figure].filter(Boolean);
}

// A canvas of its own for measuring text, made once.
let ruler: CanvasRenderingContext2D | null | undefined;
function measuring() {
	ruler ??= document.createElement("canvas").getContext("2d");
	return ruler;
}

// Text made smaller to fit is made a little smaller still: letters don't shrink
// exactly in step with their size.
const SNUG = 0.97;

// Where everything goes, worked out before drawing so the page can say how many rows
// fit. Sizes are for the portrait card; the square one is drawn smaller up to the lists.
function layout(data: Card, content: Content, choices: Choices) {
	const height = SHAPES[choices.shape][1];
	const z = choices.shape === "square" ? 0.74 : 1;
	const inner = WIDTH - EDGE * 2;
	// Text is measured here, so that what doesn't fit beside or on one line gets a line
	// below, and everything after it moves down.
	const ruler = measuring();
	const family = getComputedStyle(document.body).fontFamily;
	const width = (text: string, size: number, weight = 400) => {
		if (!ruler) return 0;
		ruler.font = `${weight} ${Math.round(size)}px ${family}`;
		return ruler.measureText(text).width;
	};
	let y = EDGE * z + 46 * z;
	const label = y;
	y += 110 * z;
	const period = y;
	y += choices.dates ? 56 * z : 0;
	const dates = y;
	y += 184 * z;
	const big = y;
	// "of listening" beside the figure, or under it when the figure is long.
	const [figure, said] = headline(data, choices.headline);
	// A figure wider than the card is drawn smaller, never cut.
	const figureSize = Math.min(
		150 * z,
		(SNUG * 150 * z * inner) / Math.max(width(figure, 150 * z, 700), 1),
	);
	const beside = EDGE + width(figure, figureSize, 700) + 24;
	const under = beside + width(said, 36 * z) > WIDTH - EDGE;
	if (under) y += 54 * z;
	const words = { x: under ? EDGE : beside, y: under ? y : big };

	// The numbers: up to four in one line; five or six in two lines of three. A label
	// too long for its place takes a second line, and its line of numbers grows.
	const chosen = factsOf(data, content, choices);
	const perLine = chosen.length <= 4 ? Math.max(chosen.length, 1) : 3;
	const step = inner / perLine;
	const facts = chosen.map(([value, text], index) => ({
		value,
		// A value wider than its place is drawn smaller, never cut.
		size: Math.min(
			52 * z,
			(SNUG * 52 * z * (step - 24)) /
				Math.max(width(value, 52 * z, 700), 1),
		),
		// (Measuring a label first sets the ruler to the labels' font.)
		label:
			ruler && width(text, 28 * z) > step - 24
				? wrap(ruler, text, step - 24, 2)
				: [text],
		x: EDGE + step * (index % perLine),
		y: 0,
		width: step - 24,
	}));
	y += 110 * z;
	for (let from = 0; from < facts.length; from += perLine) {
		const line = facts.slice(from, from + perLine);
		for (const fact of line) fact.y = y;
		const tall = line.some((fact) => fact.label.length > 1) ? 34 * z : 0;
		y += 120 * z + tall;
	}
	// The line under them, or straight under the headline when there are none.
	y += facts.length > 0 ? -30 * z : -40 * z;
	const rule = y;
	const listsTop = rule + 70 * z;
	const foot = height - 70;
	const lists = choices.lists.filter((id) => LISTS[id][1](data).length > 0);
	// Rows share what is left, from a size that still reads up to a roomy one: spare
	// room goes to larger rows, where long names get a second line, before it is left
	// empty.
	const room = (choices.address ? foot - 50 : height - EDGE * 0.6) - listsTop;
	// As many rows as were asked for, or as the longest list has.
	const want = Math.min(
		Number(choices.rows),
		Math.max(0, ...lists.map((id) => LISTS[id][1](data).length)),
	);
	const rowHeight = Math.max(
		62,
		Math.min(150, (room - 50) / Math.max(want, 1)),
	);
	const rows = Math.max(0, Math.min(want, Math.floor((room - 50) / 62)));
	// Where there is room to spare (the tall shape, few rows), everything but the
	// address sits in the middle of it.
	const bottom =
		lists.length > 0 && rows > 0 ? listsTop + 50 + rows * rowHeight : rule;
	const shift = Math.max(0, (listsTop + room - bottom) / 2);
	return {
		shift,
		height,
		z,
		figure,
		figureSize,
		want,
		words,
		said,
		facts,
		label,
		period,
		dates,
		big,
		rule,
		listsTop,
		foot,
		lists,
		rowHeight,
		rows,
	};
}

// Draws the card. Every name is drawn as text on the picture: nothing from the export
// is read as markup.
function draw(
	canvas: HTMLCanvasElement,
	data: Card,
	report: Report,
	choices: Choices,
) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const at = layout(data, report.filter.content, choices);
	const { z } = at;
	const colors =
		choices.look === "dark"
			? DARK
			: choices.look === "light"
				? LIGHT
				: themeColors();
	const family = getComputedStyle(document.body).fontFamily;
	const font = (size: number, weight = 400) => {
		ctx.font = `${weight} ${Math.round(size)}px ${family}`;
	};
	const inner = WIDTH - EDGE * 2;

	ctx.fillStyle = colors.bg;
	ctx.fillRect(0, 0, WIDTH, at.height);
	ctx.textBaseline = "alphabetic";
	// Whether the card came out dark, read back from the canvas: the theme's color can
	// be written in more than one way.
	const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
	const dark = r * 0.299 + g * 0.587 + b * 0.114 < 128;
	const accent = ACCENTS[choices.accent][dark ? 1 : 2] || colors.text;
	const rank = ACCENTS[choices.accent][dark ? 1 : 2] || colors.muted;

	ctx.save();
	ctx.translate(0, at.shift);
	// What it is and the period.
	ctx.fillStyle = colors.muted;
	font(30 * z, 600);
	ctx.fillText(
		fit(ctx, (choices.title.trim() || TITLE).toUpperCase(), inner),
		EDGE,
		at.label,
	);
	ctx.fillStyle = colors.text;
	font(96 * z, 700);
	const { filter } = report;
	const period =
		filter.period === "year" && filter.year !== null
			? String(filter.year)
			: PERIODS[filter.period];
	ctx.fillText(fit(ctx, period, inner), EDGE, at.period);
	if (choices.dates) {
		ctx.fillStyle = colors.muted;
		font(32 * z);
		ctx.fillText(
			`${date(data.firstDay)} – ${date(data.lastDay)}`,
			EDGE,
			at.dates,
		);
	}

	// The headline number, then the smaller ones.
	ctx.fillStyle = accent;
	font(at.figureSize, 700);
	ctx.fillText(fit(ctx, at.figure, inner), EDGE, at.big);
	ctx.fillStyle = colors.muted;
	font(36 * z);
	ctx.fillText(
		fit(ctx, at.said, WIDTH - EDGE - at.words.x),
		at.words.x,
		at.words.y,
	);

	for (const fact of at.facts) {
		ctx.fillStyle = colors.text;
		font(fact.size, 700);
		ctx.fillText(fit(ctx, fact.value, fact.width), fact.x, fact.y);
		ctx.fillStyle = colors.muted;
		font(28 * z);
		fact.label.forEach((line, index) =>
			ctx.fillText(line, fact.x, fact.y + (40 + index * 34) * z),
		);
	}

	// The lists, side by side.
	if (at.lists.length > 0 && at.rows > 0) {
		ctx.fillStyle = colors.rule;
		ctx.fillRect(EDGE, at.rule, inner, 2);
		const gap = 48;
		const column = (inner - gap * (at.lists.length - 1)) / at.lists.length;
		// Smaller letters where three lists share the width or the rows are tight,
		// larger ones where the rows are roomy.
		const size = Math.min(
			at.lists.length === 3 ? 32 : 40,
			at.rowHeight * 0.4,
		);
		const small = size * 0.76;
		const indent = choices.ranks ? size * 1.5 : 0;
		const width = column - indent;
		// How tall a row's text may be, leaving air before the next row.
		const tall = at.rowHeight - size * 0.3;
		at.lists.forEach((id, side) => {
			const x = EDGE + (column + gap) * side;
			ctx.fillStyle = colors.muted;
			font(26, 600);
			ctx.fillText(
				listTitle(id, report.filter.content).toUpperCase(),
				x,
				at.listsTop,
			);
			LISTS[id][1](data)
				.slice(0, at.rows)
				.forEach((row, index) => {
					let y = at.listsTop + 76 + index * at.rowHeight;
					if (choices.ranks) {
						ctx.fillStyle = rank;
						font(size, 700);
						ctx.fillText(String(index + 1), x, y);
					}
					// What doesn't fit on its line goes on a line below where the
					// row has the room: first the figure, then the rest of the name.
					const under = detail(row, choices.beside);
					font(small);
					const apart =
						under.length === 2 &&
						ctx.measureText(under.join(" · ")).width > width;
					let used = size * 1.12 + small * 1.25;
					const figureBelow = apart && used + small * 1.25 <= tall;
					if (figureBelow) used += small * 1.25;
					font(size, 600);
					const name = wrap(
						ctx,
						row.name,
						width,
						used + size * 1.12 <= tall ? 2 : 1,
					);
					ctx.fillStyle = colors.text;
					for (const line of name) {
						ctx.fillText(line, x + indent, y);
						y += size * 1.12;
					}
					ctx.fillStyle = colors.muted;
					font(small);
					y -= size * 0.06;
					for (const line of figureBelow
						? under
						: [under.join(" · ")]) {
						ctx.fillText(fit(ctx, line, width), x + indent, y);
						y += small * 1.25;
					}
				});
		});
	}

	ctx.restore();
	if (choices.address) {
		ctx.fillStyle = colors.muted;
		font(26);
		ctx.fillText(`${location.host}/spotify-stats`, EDGE, at.foot);
	}
}

// ---- The view ----

const SHAPE_OPTIONS = (Object.keys(SHAPES) as Shape[]).map((id) => ({
	id,
	label: SHAPES[id][0],
}));
const ACCENT_OPTIONS = (Object.keys(ACCENTS) as Accent[]).map((id) => ({
	id,
	label: ACCENTS[id][0],
}));

// A picture of the period's headline numbers and favourites, to keep or share, made of
// what the visitor picks. It is drawn in the page and saved by the browser: sharing it
// is up to the visitor.
export function CardView({ data, report }: ViewProps<"card">) {
	const ref = useRef<HTMLCanvasElement>(null);
	const [choices, setChoices] = useState(kept);
	const change = (changes: Partial<Choices>) => {
		kept = { ...choices, ...changes };
		setChoices(kept);
	};
	const { height, rows, want, lists } = layout(
		data,
		report.filter.content,
		choices,
	);

	useEffect(() => {
		const canvas = ref.current;
		if (!canvas) return;
		const paint = () => draw(canvas, data, report, choices);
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
	}, [data, report, choices]);

	const save = () => {
		ref.current?.toBlob((blob) => {
			if (blob) download("spotify-stats-card.png", blob);
		}, "image/png");
	};

	const { content } = report.filter;
	const offered = offeredFacts(data, content);
	// Albums belong to tracks alone: with only podcasts or audiobooks shown there are
	// none to list.
	const listsOffered = LIST_IDS.filter(
		(id) =>
			id !== "albums" ||
			(content !== "podcasts" && content !== "audiobooks"),
	);
	const picked = choices.facts.filter((id) => offered.includes(id));
	const toggle = <Id extends string>(all: Id[], id: Id, on: boolean) =>
		on ? [...all, id] : all.filter((other) => other !== id);
	const [figure, words] = headline(data, choices.headline);

	return (
		<div className={styles.cardView}>
			<div className={styles.cardSide}>
				<canvas
					// A new canvas per size: the browser clears one whose size changes.
					key={height}
					ref={ref}
					className={styles.cardPreview}
					width={WIDTH}
					height={height}
					role="img"
					aria-label={`Summary card: ${figure} ${words}${
						picked.length > 0
							? `, ${picked.map((id) => `${FACTS[id][2](data)} ${FACTS[id][1]}`).join(", ")}`
							: ""
					}${
						lists.length > 0 && rows > 0
							? `, and your ${lists.map((id) => listTitle(id, content).toLowerCase()).join(", ")}`
							: ""
					}`}
				/>
				<div className={styles.cardButtons}>
					<button
						type="button"
						className={styles.cardSave}
						onClick={save}
					>
						Download image
					</button>
					<button
						type="button"
						className={styles.action}
						onClick={() => change(DEFAULTS)}
					>
						Reset
					</button>
				</div>
			</div>

			<div className={styles.cardOptions}>
				<fieldset className={styles.cardGroup}>
					<legend>
						Numbers ({picked.length} of {MAX_FACTS})
					</legend>
					<div className={styles.cardTicks}>
						{offered.map((id) => (
							<Check
								key={id}
								label={FACTS[id][0]}
								checked={picked.includes(id)}
								disabled={
									!picked.includes(id) &&
									picked.length >= MAX_FACTS
								}
								onChange={(on) =>
									change({ facts: toggle(picked, id, on) })
								}
							/>
						))}
					</div>
					<Segmented
						label="Total time in"
						options={[
							{ id: "hours", label: "Hours" },
							{ id: "days", label: "Days" },
							{ id: "minutes", label: "Minutes" },
						]}
						value={choices.headline}
						onChange={(headline) => change({ headline })}
					/>
				</fieldset>

				<fieldset className={styles.cardGroup}>
					<legend>Look</legend>
					<Segmented
						label="Shape"
						options={SHAPE_OPTIONS}
						value={choices.shape}
						onChange={(shape) => change({ shape })}
					/>
					<Segmented
						label="Colors"
						options={[
							{ id: "theme", label: "This site's theme" },
							{ id: "dark", label: "Dark" },
							{ id: "light", label: "Light" },
						]}
						value={choices.look}
						onChange={(look) => change({ look })}
					/>
					<Segmented
						label="Accent"
						options={ACCENT_OPTIONS}
						value={choices.accent}
						onChange={(accent) => change({ accent })}
					/>
				</fieldset>

				<fieldset className={styles.cardGroup}>
					<legend>Lists</legend>
					<div className={styles.cardTicks}>
						{listsOffered.map((id) => (
							<Check
								key={id}
								label={listTitle(id, content)}
								checked={choices.lists.includes(id)}
								onChange={(on) =>
									change({
										// Kept in the order they're offered in.
										lists: LIST_IDS.filter((other) =>
											toggle(
												choices.lists,
												id,
												on,
											).includes(other),
										),
									})
								}
							/>
						))}
						<Check
							label="Numbered"
							checked={choices.ranks}
							onChange={(ranks) => change({ ranks })}
						/>
					</div>
					<Segmented
						label="Rows"
						options={[
							{ id: "3", label: "3" },
							{ id: "5", label: "5" },
							{ id: "10", label: "10" },
						]}
						value={choices.rows}
						onChange={(rows) => change({ rows })}
					/>
					<Segmented
						label="Beside each"
						options={[
							{ id: "plays", label: "Plays" },
							{ id: "time", label: "Time" },
							{ id: "none", label: "Nothing" },
						]}
						value={choices.beside}
						onChange={(beside) => change({ beside })}
					/>
					{lists.length > 0 && rows < want && (
						<p className={styles.cardHint}>
							{rows === 0
								? "No rows fit"
								: `Only ${count(rows, "row")} fit`}{" "}
							in this shape with these numbers. The Story shape
							has the most room.
						</p>
					)}
				</fieldset>

				<fieldset className={styles.cardGroup}>
					<legend>Text</legend>
					<label className={styles.cardTitle}>
						Title
						<input
							type="text"
							value={choices.title}
							maxLength={MAX_TITLE}
							placeholder={TITLE}
							onChange={(event) =>
								change({ title: event.target.value })
							}
						/>
					</label>
					<div className={styles.cardTicks}>
						<Check
							label="Show the dates"
							checked={choices.dates}
							onChange={(dates) => change({ dates })}
						/>
						<Check
							label="Show the site address"
							checked={choices.address}
							onChange={(address) => change({ address })}
						/>
					</div>
				</fieldset>

				<Note>
					The card names your favourites. It is made on your device
					and goes nowhere unless you share it. Change the period
					above to make it about a year.
				</Note>
			</div>
		</div>
	);
}

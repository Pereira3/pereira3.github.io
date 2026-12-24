import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import { X } from "lucide-react";
import { AddData } from "@/projects/SpotifyStats/AddData";
import {
	EngineCrashed,
	ExportClosed,
	getReport,
	localTimeZone,
} from "@/projects/SpotifyStats/engine";
import { count, date, reason } from "@/projects/SpotifyStats/format";
import type { Picked } from "@/projects/SpotifyStats/pick";
import type {
	Content,
	Period,
	Report,
	ReportFilter,
	Summary,
	ViewId,
} from "@/projects/SpotifyStats/types";
import { ViewMenu } from "@/projects/SpotifyStats/ViewMenu";
import { views } from "@/projects/SpotifyStats/views";
import type { ViewProps, ViewQuery } from "@/projects/SpotifyStats/views";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

// The period and content choices: which streams count.
type Choices = {
	period: Period;
	year: number | null;
	from: string;
	to: string;
	content: Content;
	includePrivate: boolean;
};

// What the engine is asked: always for exactly one view.
type Request = ReportFilter & { views: [ViewId] };

// A report as it's shown: the view it was asked for and the request that got it.
type Shown = { view: ViewId; report: Report; request: Request };

const KINDS: Record<Summary["kind"], string> = {
	extended: "Extended streaming history",
	account: "Account data (about one year)",
	both: "Extended streaming history and account data",
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The years the engine reads a date in: anything else it answers with an error. The
// same range as parse_date in spotify-stats/crates/wasm/src/engine.rs; keep the two
// in step.
const FIRST_YEAR = 1990;
const LAST_YEAR = 2200;

// True for a date the engine can be asked about. While a year is being typed, the
// browser reports it digit by digit ("0002-03-01", "0020-03-01", "0202-03-01"):
// complete in shape, but not yet the date the visitor means.
function isWholeDay(day: string): boolean {
	if (!DAY.test(day)) return false;
	const year = Number(day.slice(0, 4));
	return year >= FIRST_YEAR && year <= LAST_YEAR;
}

type DashboardProps = {
	summary: Summary;
	// Why what the visitor tried to add to this export wasn't, in words for them.
	problem?: string;
	// More of the visitor's data, to open together with this export.
	onAdd: (picked: Picked) => void;
	onClose: () => void;
};

// What an export of one kind is missing, and gets when the other is added.
const OTHER_HALF: Partial<Record<Summary["kind"], string>> = {
	extended:
		"Spotify sends your account data apart: add it to see your playlists and library too.",
	account:
		"Spotify sends your extended streaming history apart: add it to see every year, with skips, devices and countries.",
};

// An open export: what it covers, the period and content choices, the eighteen views
// and the one being shown. Only the shown view's figures are asked of the engine, and
// while new ones are on their way the ones on screen stay.
export function Dashboard({
	summary,
	problem: addProblem,
	onAdd,
	onClose,
}: DashboardProps) {
	const id = useId();
	const heading = useRef<HTMLHeadingElement>(null);
	const viewTitle = useRef<HTMLHeadingElement>(null);
	const [timeZone] = useState(localTimeZone);
	const [view, setView] = useState<ViewId>("overview");
	const [choices, setChoices] = useState<Choices>({
		period: "all",
		year: null,
		from: "",
		to: "",
		content: "all",
		includePrivate: true,
	});
	const [query, setQuery] = useState<ViewQuery>({});
	const [shown, setShown] = useState<Shown | null>(null);
	// The request that failed and why. `retrying` once "Try again" was pressed, until
	// the new answer arrives.
	const [failed, setFailed] = useState<{
		request: Request;
		message: string;
		// The engine crashed: the export has to be opened again, asking again can't work.
		crashed: boolean;
		retrying?: boolean;
	} | null>(null);
	// Goes up with "Try again", to ask for the same report once more.
	const [attempt, setAttempt] = useState(0);

	// The export just opened below a tall introduction: bring it into view, and put
	// the keyboard and screen readers on it.
	useEffect(() => {
		heading.current?.focus({ preventScroll: true });
		heading.current?.scrollIntoView({ block: "start" });
	}, []);

	// What the engine is asked: the choices, this device's time zone, the one view on
	// screen, and whatever that view added (a search, a picked artist).
	const request = useMemo<Request>(() => {
		const custom: ReportFilter = {};
		if (choices.period === "custom") {
			// Half-typed dates are left out (the engine then uses the export's first
			// or last day), and a range typed backwards is read the right way round.
			const from = isWholeDay(choices.from);
			const to = isWholeDay(choices.to);
			if (from && to) {
				[custom.from, custom.to] = [choices.from, choices.to].sort();
			} else if (from) custom.from = choices.from;
			else if (to) custom.to = choices.to;
		}
		return {
			...query,
			timeZone,
			period: choices.period,
			...(choices.period === "year" &&
				choices.year !== null && { year: choices.year }),
			...custom,
			content: choices.content,
			includePrivate: choices.includePrivate,
			views: [view],
		};
	}, [choices, query, timeZone, view]);

	useEffect(() => {
		// An answer to a question that's no longer the current one is dropped.
		let current = true;
		getReport(request).then(
			(report) => {
				if (!current) return;
				setShown({ view: request.views[0], report, request });
				setFailed(null);
			},
			(error: unknown) => {
				// Closing the export ends this question too: that's not a failure.
				if (!current || error instanceof ExportClosed) return;
				setFailed({
					request,
					crashed: error instanceof EngineCrashed,
					message:
						error instanceof Error && error.message
							? error.message
							: "The statistics couldn't be worked out.",
				});
			},
		);
		return () => {
			current = false;
		};
	}, [request, attempt]);

	// "Try again": the same request is sent once more, and until its answer arrives the
	// failure gives way to the status line saying the report is being worked out. The
	// button goes away with the failure, so the keyboard moves to the title of the view
	// the answer will fill (or the export's, when no view has been shown yet).
	function retry() {
		setFailed((was) => was && { ...was, retrying: true });
		setAttempt((n) => n + 1);
		(viewTitle.current ?? heading.current)?.focus({ preventScroll: true });
	}

	const mine = failed?.request === request ? failed : null;
	const problem = mine && !mine.retrying ? mine.message : null;
	const waiting =
		problem === null && (shown?.request !== request || mine !== null);

	// The export's first and last day and its years, in this time zone once a report
	// says them; until then, the days in UTC that came with the export.
	const range = shown?.report.range;
	const firstDay = range?.from ?? summary.firstDayUtc;
	const lastDay = range?.to ?? summary.lastDayUtc;
	const years = range?.years ?? [];

	const { counts } = summary;
	const facts = [
		count(counts.streams, "stream"),
		count(counts.tracks, "track"),
		count(counts.artists, "artist"),
		...(counts.albums > 0 ? [count(counts.albums, "album")] : []),
		...(counts.shows > 0 ? [count(counts.shows, "podcast show")] : []),
		...(counts.audiobooks > 0
			? [count(counts.audiobooks, "audiobook")]
			: []),
		...(counts.playlists > 0 ? [count(counts.playlists, "playlist")] : []),
	];

	const unavailable = summary.views.filter((info) => !info.available);
	const reasons = [...new Set(unavailable.map(reason))];
	const nameOf = (viewId: ViewId) =>
		summary.views.find((info) => info.id === viewId)?.name ?? viewId;

	// The period list has one entry per year: "year:2021".
	const periodValue =
		choices.period === "year" ? `year:${choices.year}` : choices.period;
	function pickPeriod(value: string) {
		if (value.startsWith("year:")) {
			setChoices({
				...choices,
				period: "year",
				year: Number(value.slice(5)),
			});
			return;
		}
		const period = value as Period;
		setChoices({
			...choices,
			period,
			// A custom period starts as the whole export, ready to be narrowed.
			...(period === "custom" && {
				from: choices.from || firstDay,
				to: choices.to || lastDay,
			}),
		});
	}

	const used = shown?.report.filter;
	const ShownView = shown
		? (views[shown.view] as ComponentType<ViewProps>)
		: null;
	const data = shown?.report[shown.view];

	// Account data with playlists but no streams of its own leaves the export's
	// kind "extended": the playlists are there, so there is nothing to suggest.
	const otherHalf =
		summary.kind === "extended" && summary.hasLibrary
			? undefined
			: OTHER_HALF[summary.kind];

	return (
		<div className={styles.dashboard}>
			<header className={styles.header}>
				<div className={styles.headerText}>
					<h2
						ref={heading}
						className={styles.exportTitle}
						tabIndex={-1}
					>
						Your export
					</h2>
					<p className={styles.exportRange}>
						{date(firstDay)} – {date(lastDay)}
						<span className={styles.exportKind}>
							{KINDS[summary.kind]}
						</span>
					</p>
					<ul className={styles.facts}>
						{facts.map((fact) => (
							<li key={fact}>{fact}</li>
						))}
					</ul>
					{otherHalf && (
						<p className={styles.otherHalf}>{otherHalf}</p>
					)}
				</div>
				<div className={styles.headerActions}>
					<AddData onAdd={onAdd} />
					<button
						type="button"
						className={styles.secondary}
						onClick={onClose}
					>
						<X size={16} aria-hidden="true" />
						Close export
					</button>
				</div>
			</header>

			{addProblem && (
				<p className={styles.problem} role="alert">
					{/* The message may quote the export: it's shown as plain text. */}
					<strong>{addProblem}</strong> Nothing was added: your export
					is open as it was.
				</p>
			)}

			<div className={styles.filters}>
				<p className={styles.field}>
					<label htmlFor={`${id}-period`}>Period</label>
					<select
						id={`${id}-period`}
						className={styles.select}
						value={periodValue}
						onChange={(event) => pickPeriod(event.target.value)}
					>
						<option value="all">All time</option>
						<option value="last30">Last 30 days</option>
						<option value="last365">Last 365 days</option>
						{/* Newest first: the recent years are the likeliest picks. */}
						{[...years].reverse().map((year) => (
							<option key={year} value={`year:${year}`}>
								{year}
							</option>
						))}
						<option value="custom">Custom dates</option>
					</select>
				</p>
				{choices.period === "custom" && (
					<>
						<p className={styles.field}>
							<label htmlFor={`${id}-from`}>From</label>
							<input
								id={`${id}-from`}
								type="date"
								className={styles.select}
								min={firstDay}
								max={lastDay}
								value={choices.from}
								onChange={(event) =>
									setChoices({
										...choices,
										from: event.target.value,
									})
								}
							/>
						</p>
						<p className={styles.field}>
							<label htmlFor={`${id}-to`}>To</label>
							<input
								id={`${id}-to`}
								type="date"
								className={styles.select}
								min={firstDay}
								max={lastDay}
								value={choices.to}
								onChange={(event) =>
									setChoices({
										...choices,
										to: event.target.value,
									})
								}
							/>
						</p>
					</>
				)}
				<p className={styles.field}>
					<label htmlFor={`${id}-content`}>Show</label>
					<select
						id={`${id}-content`}
						className={styles.select}
						value={choices.content}
						onChange={(event) =>
							setChoices({
								...choices,
								content: event.target.value as Content,
							})
						}
					>
						<option value="all">Everything</option>
						<option value="music">Music</option>
						{counts.shows > 0 && (
							<option value="podcasts">Podcasts</option>
						)}
						{counts.audiobooks > 0 && (
							<option value="audiobooks">Audiobooks</option>
						)}
					</select>
				</p>
				{/* Only the extended history says which streams were private. */}
				{summary.hasExtended && (
					<label className={styles.check}>
						<input
							type="checkbox"
							checked={choices.includePrivate}
							onChange={(event) =>
								setChoices({
									...choices,
									includePrivate: event.target.checked,
								})
							}
						/>
						Include private sessions
					</label>
				)}
			</div>

			<ViewMenu
				views={summary.views}
				view={view}
				onPick={setView}
				content={choices.content}
				selectId={`${id}-view`}
			/>
			{unavailable.length > 0 && (
				<p className={styles.unavailable}>
					{reasons
						.map(
							(why) =>
								`${unavailable
									.filter((info) => reason(info) === why)
									.map((info) => info.name)
									.join(", ")}: ${why.toLowerCase()}.`,
						)
						.join(" ")}
				</p>
			)}

			{/* Always on the page, so screen readers announce each change. */}
			<p className={styles.status} role="status">
				{waiting && (
					<span className={styles.spinner} aria-hidden="true" />
				)}
				{waiting
					? shown
						? "Updating…"
						: "Working out your statistics…"
					: used &&
						`Showing ${date(used.from)} – ${date(used.to)}. ${
							used.timeZoneKnown
								? `Days and hours are in your time zone, ${used.timeZone}.`
								: "Your device's time zone isn't one the engine knows, so days and hours are in UTC."
						}`}
			</p>

			{problem !== null && (
				<div className={styles.problem} role="alert">
					<p>
						<strong>{problem}</strong>
					</p>
					{mine?.crashed ? (
						<p>Close the export and open it again.</p>
					) : (
						<p>
							<button
								type="button"
								className={styles.secondary}
								onClick={retry}
							>
								Try again
							</button>{" "}
							If it keeps happening, close the export and open it
							again.
						</p>
					)}
				</div>
			)}

			{shown && ShownView && (
				<section
					className={styles.view}
					aria-labelledby={`${id}-title`}
					// The old figures stay, a little faded, until the new ones arrive.
					aria-busy={waiting}
				>
					<h2
						ref={viewTitle}
						id={`${id}-title`}
						className={styles.viewTitle}
						// Takes the keyboard after "Try again" (see retry).
						tabIndex={-1}
					>
						{nameOf(shown.view)}
					</h2>
					{data ? (
						<ShownView
							data={data}
							report={shown.report}
							summary={summary}
							query={query}
							setQuery={(changes) =>
								setQuery((current) => ({
									...current,
									...changes,
								}))
							}
							loading={waiting}
						/>
					) : (
						<p className={styles.empty}>
							{shown.report.empty
								? "Nothing was played in this period. Try a wider period or other content."
								: "This export has nothing for this view."}
						</p>
					)}
				</section>
			)}
		</div>
	);
}

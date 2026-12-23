import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import {
	ChevronDown,
	ChevronRight,
	ChevronUp,
	Globe,
	Lightbulb,
	PenLine,
	Search,
	X,
} from "lucide-react";
import { noteSections, notes } from "@/data/notes";
import { notesLead } from "@/data/pageLeads";
import { highlight, plain } from "@/pages/Notes/highlight";
import { Markdown } from "@/pages/Notes/Markdown";
import { NotFound } from "@/pages/NotFound/NotFound";
import { TickGroup } from "@/components/TickGroup/TickGroup";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import styles from "@/pages/Notes/Notes.module.css";

// Each section's icon, by the name in src/data/notes.ts.
const sectionIcons = { lightbulb: Lightbulb, globe: Globe, pen: PenLine };

// Things I know and want to keep, written as Markdown files in src/notes, in sections
// (see src/data/notes.ts). Several can be open; the one opened last is in the address,
// /notes/<id>, so copying it from the address bar shares that note. Searching marks the words it finds, and the
// arrows floating in the corner (or Enter and Shift+Enter in the search box) go from one to the next.
export function Notes() {
	const { noteId } = useParams();
	const navigate = useNavigate();
	const [query, setQuery] = useState("");
	// The notes opened on this visit, most recent last: they stay open until closed.
	const [openNotes, setOpenNotes] = useState<string[]>(() =>
		noteId ? [noteId] : [],
	);
	// Arriving from elsewhere (the sidebar, a link) opens just the note in the address,
	// or none. Opening and closing notes here (keepScroll, see onToggle) leaves them be.
	const location = useLocation();
	const [seenKey, setSeenKey] = useState(location.key);
	if (location.key !== seenKey) {
		setSeenKey(location.key);
		const fromHere = (location.state as { keepScroll?: boolean } | null)
			?.keepScroll;
		if (!fromHere) setOpenNotes(noteId ? [noteId] : []);
	}
	// The sections turned off with the buttons beside the search. All start on.
	const [hidden, setHidden] = useState<string[]>([]);
	const searchRef = useRef<HTMLInputElement>(null);
	const notesRef = useRef<HTMLDivElement>(null);
	const [matches, setMatches] = useState(0); // how many marked words are on the page
	const [current, setCurrent] = useState(0); // the one the arrows are on

	// Counts the marked words whenever the search changes, starting again from the first.
	useEffect(() => {
		setMatches(notesRef.current?.querySelectorAll("mark").length ?? 0);
		setCurrent(0);
	}, [query, hidden]);

	// Shows which marked word the arrows are on.
	useEffect(() => {
		const marks = notesRef.current?.querySelectorAll("mark") ?? [];
		marks.forEach((mark, i) =>
			mark.classList.toggle(styles.current, i === current),
		);
	}, [current, matches, query, hidden]);

	// Goes to the next (1) or previous (-1) marked word, round from the last to the first.
	function step(by: 1 | -1) {
		if (matches === 0) return;
		const next = (current + by + matches) % matches;
		setCurrent(next);
		const mark = notesRef.current?.querySelectorAll("mark")[next];
		// A matching note the visitor folded is opened again to show the word.
		const note = mark?.closest("details");
		if (note) note.open = true;
		mark?.scrollIntoView({ block: "center" });
	}

	// A link to a note opens on it. Only the note the page opened with: opening notes
	// while reading shouldn't scroll.
	const [linkedNote] = useState(noteId);
	useEffect(() => {
		if (linkedNote)
			document
				.getElementById(`note-${linkedNote}`)
				?.scrollIntoView({ block: "start" });
	}, [linkedNote]);

	// The words searched for, as they are matched (see plain).
	const words = plain(query).split(/\s+/).filter(Boolean);
	const searching = words.length > 0;

	// A note folded or opened by hand during a search goes back to what it should be
	// when the search starts or ends: the page doesn't hear of those.
	useEffect(() => {
		for (const note of notesRef.current?.querySelectorAll("details") ?? [])
			note.open =
				searching || openNotes.includes(note.id.replace("note-", ""));
	}, [searching, openNotes]);

	// Opening a note keeps it open and puts it in the address; closing it puts the last
	// note still open there instead, or none. The page stays where it is (see Layout).
	// Not while searching, which opens every matching note.
	function onToggle(id: string, open: boolean) {
		// (Nor when nothing changes: the notes are put back as they were when a search
		// ends, see above.)
		if (searching || open === openNotes.includes(id)) return;
		const stay = { replace: true, state: { keepScroll: true } };
		const stillOpen = openNotes.filter((other) => other !== id);
		if (open) {
			setOpenNotes([...stillOpen, id]);
			if (id !== noteId) navigate(`/notes/${id}`, stay);
		} else {
			setOpenNotes(stillOpen);
			if (id === noteId) {
				const last = stillOpen.at(-1);
				navigate(last ? `/notes/${last}` : "/notes", stay);
			}
		}
	}

	if (noteId && !notes.some((note) => note.id === noteId))
		return <NotFound />;

	const shown = notes.filter((note) => {
		if (hidden.includes(note.section)) return false;
		const text = plain(`${note.title}\n${note.body}`);
		return words.every((word) => text.includes(word));
	});

	return (
		<article>
			<title>{pageTitle("Personal Notes")}</title>

			<h1 className={page.title}>Personal Notes</h1>
			<p className={page.lead}>{notesLead}</p>

			{notes.length === 0 ? (
				<p className={page.empty}>No notes yet. Check back soon.</p>
			) : (
				<>
					<div className={styles.tools}>
						<div className={styles.search}>
							<Search size={18} aria-hidden="true" />
							<input
								ref={searchRef}
								type="search"
								value={query}
								onChange={(event) =>
									setQuery(event.target.value)
								}
								onKeyDown={(event) => {
									if (event.key !== "Enter") return;
									event.preventDefault();
									step(event.shiftKey ? -1 : 1);
								}}
								placeholder="Search notes"
								aria-label="Search notes"
							/>
							{query !== "" && (
								<button
									type="button"
									className={styles.clear}
									onClick={() => {
										setQuery("");
										searchRef.current?.focus();
									}}
									aria-label="Clear search"
									title="Clear search"
								>
									<X size={16} aria-hidden="true" />
								</button>
							)}
						</div>

						<TickGroup
							label="Sections"
							options={noteSections.map(({ id, title }) => ({
								id,
								label: title,
							}))}
							isTicked={(id) => !hidden.includes(id)}
							onToggle={(id) =>
								setHidden((list) =>
									list.includes(id)
										? list.filter((other) => other !== id)
										: [...list, id],
								)
							}
						/>
					</div>

					<div ref={notesRef} className={styles.notes}>
						{shown.length === 0 ? (
							<p className={page.empty}>
								{hidden.length === noteSections.length
									? "Tick a section to see its notes."
									: searching
										? `No notes match “${query.trim()}”.`
										: "No notes here yet."}
							</p>
						) : (
							noteSections.map((section) => {
								const inSection = shown.filter(
									(note) => note.section === section.id,
								);
								if (inSection.length === 0) return null;
								const Icon = sectionIcons[section.icon];
								return (
									<section
										key={section.id}
										className={styles.section}
										aria-labelledby={`notes-${section.id}`}
									>
										<h2
											className={styles.sectionTitle}
											id={`notes-${section.id}`}
										>
											<Icon
												className={styles.sectionIcon}
												size={18}
												aria-hidden="true"
											/>
											{section.title}{" "}
											<span
												className={styles.sectionCount}
											>
												{inSection.length}
												<span className="visually-hidden">
													{inSection.length === 1
														? " note"
														: " notes"}
												</span>
											</span>
										</h2>
										<ul className={styles.list}>
											{inSection.map((note) => (
												<li key={note.id}>
													<details
														id={`note-${note.id}`}
														className={styles.note}
														open={
															words.length > 0 ||
															openNotes.includes(
																note.id,
															)
														}
														onToggle={(event) =>
															onToggle(
																note.id,
																event
																	.currentTarget
																	.open,
															)
														}
													>
														<summary
															className={
																styles.title
															}
														>
															<ChevronRight
																className={
																	styles.chevron
																}
																size={22}
																strokeWidth={
																	2.5
																}
																aria-hidden="true"
															/>
															<span>
																{highlight(
																	note.title,
																	words,
																)}
															</span>
														</summary>
														<Markdown
															source={note.body}
															words={words}
														/>
													</details>
												</li>
											))}
										</ul>
									</section>
								);
							})
						)}
					</div>
					{/* Floats in the corner while searching, to go from match to match
					    from anywhere on the page. */}
					{words.length > 0 && (
						<div
							className={styles.matchNav}
							role="group"
							aria-label="Search matches"
						>
							<span className={styles.count} aria-live="polite">
								{matches === 0
									? "0"
									: `${current + 1} / ${matches}`}
							</span>
							<button
								type="button"
								className={styles.arrow}
								onClick={() => step(-1)}
								disabled={matches === 0}
								aria-label="Previous match"
								title="Previous match (Shift+Enter)"
							>
								<ChevronUp size={18} aria-hidden="true" />
							</button>
							<button
								type="button"
								className={styles.arrow}
								onClick={() => step(1)}
								disabled={matches === 0}
								aria-label="Next match"
								title="Next match (Enter)"
							>
								<ChevronDown size={18} aria-hidden="true" />
							</button>
						</div>
					)}
				</>
			)}
		</article>
	);
}

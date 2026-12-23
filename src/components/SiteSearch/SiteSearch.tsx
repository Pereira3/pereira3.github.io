import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { CornerDownLeft, Search } from "lucide-react";
import { archiveCategoriesInUse, getArchivedProjects } from "@/data/catalog";
import { categoryIcons } from "@/data/categoryIcons";
import { pageIcons } from "@/data/projectIcons";
import type { ProjectIcon } from "@/data/projectIcons";
import { sections } from "@/data/sections";
import styles from "@/components/SiteSearch/SiteSearch.module.css";

type Place = {
	group: string; // the heading it's listed under
	title: string;
	to: string;
	icon: ProjectIcon;
	where?: string; // a word on the right: which list it belongs to
	// Listed only once something is typed: there are too many to show them all.
	searchOnly?: boolean;
};

const [apps, projects, archive] = sections;

// Everywhere the site can go, apart from the notes, which are added when the box first
// opens (see below).
const places: Place[] = [
	{ group: "Pages", title: "Home", to: "/", icon: pageIcons.home },
	{ group: "Pages", title: "Notes", to: "/notes", icon: pageIcons.notes },
	...sections.map((section) => ({
		group: "Pages",
		title: section.title,
		to: `/${section.id}`,
		icon: section.icon,
	})),
	{
		group: "Pages",
		title: "Account",
		to: "/account",
		icon: pageIcons.account,
	},
	...[apps, projects].flatMap((section) =>
		section.tiles.map((tile) => ({
			group: section.title,
			title: tile.title,
			to: tile.to,
			icon: tile.icon,
		})),
	),
	...archive.tiles.map((tile) => ({
		group: archive.title,
		title: tile.title,
		to: tile.to,
		icon: tile.icon,
	})),
	// An archived project has no page of its own: it opens its category's.
	...archiveCategoriesInUse.flatMap((category) =>
		getArchivedProjects(category.id).map((project) => ({
			group: archive.title,
			title: project.title,
			to: `/${category.id}`,
			icon: categoryIcons[category.id],
			where: category.title,
			searchOnly: true,
		})),
	),
];

// Lowercase and without accents, so "tó" finds "Tó" and "to".
const plain = (text: string) =>
	text
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();

const MOST = 30; // results shown at once

// What matches the words typed: each must be in the title or in the word beside it.
// Titles that start with what was typed come first, and bring their group up with them,
// so each group still shows once, under one heading.
function search(all: Place[], typed: string): Place[] {
	const query = plain(typed).trim();
	if (!query) return all.filter((place) => !place.searchOnly);
	const words = query.split(/\s+/);
	const found = all
		.filter((place) => {
			const text = plain(`${place.title} ${place.where ?? ""}`);
			return words.every((word) => text.includes(word));
		})
		.map((place, index) => ({
			place,
			rank: plain(place.title).startsWith(query) ? 0 : 1,
			index,
		}));
	// A group's place in the list: its best result's, then where it first appears.
	const groups = new Map<string, { rank: number; index: number }>();
	for (const { place, rank, index } of found) {
		const group = groups.get(place.group);
		if (!group) groups.set(place.group, { rank, index });
		else group.rank = Math.min(group.rank, rank);
	}
	return found
		.sort((a, b) => {
			const [ga, gb] = [
				groups.get(a.place.group)!,
				groups.get(b.place.group)!,
			];
			return (
				ga.rank - gb.rank ||
				ga.index - gb.index ||
				a.rank - b.rank ||
				a.index - b.index
			);
		})
		.slice(0, MOST)
		.map(({ place }) => place);
}

// How the shortcut is written: Macs use the Command key for it.
const SEARCH_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform)
	? "⌘ K"
	: "Ctrl K";

type SiteSearchProps = {
	className?: string; // the button's look, shared with the menu's other entries
	iconClassName?: string;
	labelClassName?: string;
	shortcutClassName?: string; // the shortcut's, shown with the button
	onOpen?: () => void;
};

// Search: a button, and Ctrl+K (Cmd+K on a Mac), that open a box to type the name of
// any page, project or note and jump to it. Up and down pick a result, Enter opens it,
// Escape closes the box.
export function SiteSearch({
	className,
	iconClassName,
	labelClassName,
	shortcutClassName,
	onOpen,
}: SiteSearchProps) {
	const navigate = useNavigate();
	const id = useId();
	const dialog = useRef<HTMLDialogElement>(null);
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [picked, setPicked] = useState(0);
	// The notes download with their own page, so their names are fetched when the box
	// is first opened rather than with the rest of the site.
	const [notePlaces, setNotePlaces] = useState<Place[]>([]);

	// The latest onOpen, for the shortcut below, which is set up once.
	const onOpenRef = useRef(onOpen);
	useEffect(() => {
		onOpenRef.current = onOpen;
	}, [onOpen]);

	function show() {
		onOpen?.();
		setTyped("");
		setPicked(0);
		setOpen(true);
	}

	// A dialog shown with showModal() sits above the page, keeps the keyboard inside it
	// and closes on Escape by itself.
	useEffect(() => {
		if (open && !dialog.current?.open) dialog.current?.showModal();
		if (!open && dialog.current?.open) dialog.current.close();
	}, [open]);

	useEffect(() => {
		if (!open || notePlaces.length > 0) return;
		let wanted = true;
		void import("@/data/notes").then(({ notes, noteSections }) => {
			if (!wanted) return;
			setNotePlaces(
				notes.map((note) => ({
					group: "Notes",
					title: note.title,
					to: `/notes/${note.id}`,
					icon: pageIcons.notes,
					where: noteSections.find(
						(section) => section.id === note.section,
					)?.title,
					searchOnly: true,
				})),
			);
		});
		return () => {
			wanted = false;
		};
	}, [open, notePlaces.length]);

	// Ctrl+K or Cmd+K, anywhere on the site, opens the box, and closes it again.
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (
				event.key.toLowerCase() !== "k" ||
				!(event.ctrlKey || event.metaKey) ||
				event.altKey ||
				event.shiftKey
			)
				return;
			// Browsers use the shortcut for their own search box.
			event.preventDefault();
			onOpenRef.current?.();
			setTyped("");
			setPicked(0);
			setOpen((isOpen) => !isOpen);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	// A click on the dimmed page around the box closes it: such a click lands on the
	// dialog itself, not on anything inside it.
	useEffect(() => {
		const box = dialog.current;
		if (!box) return;
		const onClick = (event: MouseEvent) => {
			if (event.target === box) setOpen(false);
		};
		box.addEventListener("click", onClick);
		return () => box.removeEventListener("click", onClick);
	}, []);

	const results = useMemo(
		() => search([...places, ...notePlaces], typed),
		[notePlaces, typed],
	);
	const current = Math.min(picked, results.length - 1);

	function go(place: Place) {
		setOpen(false);
		void navigate(place.to);
	}

	// Keeps the picked result in view as the arrows move through a long list.
	useEffect(() => {
		if (!open) return;
		document
			.getElementById(`${id}-${current}`)
			?.scrollIntoView({ block: "nearest" });
	}, [open, id, current]);

	return (
		<>
			<button
				type="button"
				className={className}
				onClick={show}
				aria-haspopup="dialog"
				title={`Search pages, projects and notes (${SEARCH_SHORTCUT})`}
			>
				<Search
					className={iconClassName}
					size={20}
					aria-hidden="true"
				/>
				<span className={labelClassName}>Search</span>
				{/* Shown where there's a keyboard to use it with (see the menu's
				    styles), and not read out: the button's tooltip says it too. */}
				<kbd className={shortcutClassName} aria-hidden="true">
					{SEARCH_SHORTCUT}
				</kbd>
			</button>

			{/* At the end of the page rather than here, inside the menu: on a phone this
			    button sits in a panel that hides once the box opens, and the box would
			    hide with it. */}
			{createPortal(
				<dialog
					ref={dialog}
					className={styles.box}
					aria-label="Search the site"
					onClose={() => setOpen(false)}
				>
					{open && (
						<>
							<div className={styles.field}>
								<Search size={20} aria-hidden="true" />
								<input
									className={styles.input}
									type="text"
									role="combobox"
									aria-label="Search pages, projects and notes"
									aria-expanded="true"
									aria-controls={`${id}-list`}
									aria-autocomplete="list"
									aria-activedescendant={
										results.length > 0
											? `${id}-${current}`
											: undefined
									}
									placeholder="Search pages, projects and notes…"
									autoComplete="off"
									spellCheck={false}
									// The box was asked for, so typing starts at once.
									autoFocus
									value={typed}
									onChange={(event) => {
										setTyped(event.target.value);
										setPicked(0);
									}}
									onKeyDown={(event) => {
										if (results.length === 0) return;
										if (event.key === "ArrowDown") {
											event.preventDefault();
											setPicked(
												(current + 1) % results.length,
											);
										} else if (event.key === "ArrowUp") {
											event.preventDefault();
											setPicked(
												(current - 1 + results.length) %
													results.length,
											);
										} else if (event.key === "Enter") {
											event.preventDefault();
											go(results[current]);
										}
									}}
								/>
								<kbd className={styles.key}>Esc</kbd>
							</div>

							<div
								id={`${id}-list`}
								className={styles.results}
								role="listbox"
								aria-label="Results"
							>
								{results.map((place, index) => {
									const Icon = place.icon;
									return (
										<Fragment
											key={`${place.to} ${place.title}`}
										>
											{results[index - 1]?.group !==
												place.group && (
												<div
													className={styles.group}
													aria-hidden="true"
												>
													{place.group}
												</div>
											)}
											<div
												id={`${id}-${index}`}
												role="option"
												aria-selected={
													index === current
												}
												// The keyboard stays in the field above, which
												// picks and opens results; these two are for a
												// result that got the focus some other way.
												tabIndex={-1}
												onKeyDown={(event) => {
													if (event.key === "Enter")
														go(place);
												}}
												className={
													index === current
														? `${styles.result} ${styles.picked}`
														: styles.result
												}
												onClick={() => go(place)}
												onMouseMove={() =>
													setPicked(index)
												}
											>
												{typeof Icon === "string" ? (
													<span
														className={styles.logo}
														style={{
															maskImage: `url("${Icon}")`,
														}}
														aria-hidden="true"
													/>
												) : (
													<Icon
														size={18}
														aria-hidden="true"
													/>
												)}
												{/* Names are plain text, whatever they hold. */}
												<span className={styles.name}>
													{place.title}
												</span>
												{index === current ? (
													<CornerDownLeft
														className={styles.where}
														size={16}
														aria-hidden="true"
													/>
												) : (
													place.where && (
														<span
															className={
																styles.where
															}
														>
															{place.where}
														</span>
													)
												)}
											</div>
										</Fragment>
									);
								})}
							</div>
							{results.length === 0 && (
								<p className={styles.none} role="status">
									Nothing on the site matches that.
								</p>
							)}
							<p className={styles.tip}>
								<kbd className={styles.key}>
									{SEARCH_SHORTCUT}
								</kbd>{" "}
								opens this search from anywhere on the site.
							</p>
						</>
					)}
				</dialog>,
				document.body,
			)}
		</>
	);
}

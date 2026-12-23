import { useEffect, useState, useRef } from "react";
import type { KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { reason } from "@/projects/SpotifyStats/format";
import type { Content, ViewId, ViewInfo } from "@/projects/SpotifyStats/types";
import styles from "@/projects/SpotifyStats/SpotifyStats.module.css";

// How the views are laid out in the bar: the main ones always in sight, the rest in
// menus by subject, and the export's own details at the end. A view the engine lists
// that is in none of these still shows, after the menus.
const MAIN: ViewId[] = ["overview", "card", "mixes"];
const GROUPS: { name: string; ids: ViewId[] }[] = [
	{ name: "Listening", ids: ["time", "habits", "timeline", "records"] },
	{
		name: "Music",
		ids: ["artists", "tracks", "podcasts", "discovery", "library"],
	},
	{
		name: "How you listen",
		ids: ["skips", "shuffle", "devices", "countries", "offlinePrivate"],
	},
];
// Views that have nothing to show under some choices of what to show, with why.
const EMPTY_WITH: Partial<Record<ViewId, [Content[], string]>> = {
	mixes: [
		["podcasts", "audiobooks"],
		"Tracks only: show Everything or Music",
	],
	podcasts: [["music"], "Nothing here while only music is shown"],
};

const PLACED = new Set([...MAIN, ...GROUPS.flatMap((group) => group.ids)]);

type ViewMenuProps = {
	views: ViewInfo[];
	view: ViewId;
	onPick: (view: ViewId) => void;
	// What the visitor chose to show: some views have nothing under some choices.
	content: Content;
	// The id of the phone's list, for its label.
	selectId: string;
};

// The views to choose from: a bar of buttons and menus on a wide screen, one list on a
// phone.
export function ViewMenu({
	views,
	view,
	onPick,
	content,
	selectId,
}: ViewMenuProps) {
	// Why a view can't be opened now, or null when it can.
	const why = (info: ViewInfo) => {
		if (!info.available) return reason(info);
		const empty = EMPTY_WITH[info.id];
		return empty?.[0].includes(content) ? empty[1] : null;
	};
	// The menu that is open, by its group's name.
	const [open, setOpen] = useState<string | null>(null);
	const infoOf = (ids: ViewId[]) =>
		ids.flatMap((id) => views.find((info) => info.id === id) ?? []);
	const groups = GROUPS.map((group) => ({
		name: group.name,
		views: infoOf(group.ids),
	})).filter((group) => group.views.length > 0);
	const last = views.filter((info) => !PLACED.has(info.id));

	// Whether a mouse is on a menu's button: it opened the menu by pointing at it.
	const hovering = useRef(false);
	// Whether the open menu was opened by pointing: only then does it follow the mouse.
	// One opened with the keyboard or a press stays until that goes elsewhere.
	const pointed = useRef(false);

	// An open menu closes when a press or the keyboard goes elsewhere. One the mouse
	// opened follows it: onto another menu's button it becomes that menu, anywhere else
	// it closes.
	useEffect(() => {
		if (open === null) return;
		const groupAt = (target: EventTarget | null) =>
			target instanceof Element
				? (target.closest("[data-group]")?.getAttribute("data-group") ??
					null)
				: null;
		const moved = (event: PointerEvent) => {
			if (event.pointerType !== "mouse" || !pointed.current) return;
			const group = groupAt(event.target);
			if (group !== open) setOpen(group);
		};
		const went = (event: Event) => {
			if (groupAt(event.target) !== open) setOpen(null);
		};
		document.addEventListener("pointermove", moved);
		document.addEventListener("pointerdown", went);
		document.addEventListener("focusin", went);
		return () => {
			document.removeEventListener("pointermove", moved);
			document.removeEventListener("pointerdown", went);
			document.removeEventListener("focusin", went);
		};
	}, [open]);

	// Escape closes the open menu and gives the keyboard back to its button.
	const escape = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (event.key !== "Escape" || open === null) return;
		event.currentTarget
			.closest("[data-group]")
			?.querySelector("button")
			?.focus();
		setOpen(null);
	};
	const button = (info: ViewInfo, picked?: () => void) => (
		<button
			type="button"
			className={styles.tab}
			aria-current={info.id === view ? "true" : undefined}
			// Not `disabled`, which would hide the button from the keyboard and with it
			// the reason it can't be used.
			aria-disabled={why(info) !== null || undefined}
			title={why(info) ?? undefined}
			onKeyDown={picked && escape}
			onClick={(event) => {
				if (why(info) !== null) return;
				// A menu closes under the keyboard: its button takes it first.
				event.currentTarget
					.closest("[data-group]")
					?.querySelector("button")
					?.focus();
				onPick(info.id);
				picked?.();
			}}
		>
			{info.name}
			{why(info) !== null && (
				<span className="visually-hidden"> ({why(info)})</span>
			)}
		</button>
	);

	return (
		<>
			<nav className={styles.tabs} aria-label="Views">
				<ul className={styles.bar}>
					{infoOf(MAIN).map((info) => (
						<li key={info.id}>{button(info)}</li>
					))}
					<li className={styles.barRule} aria-hidden="true" />
					{groups.map((group) => {
						const inside = group.views.find(
							(info) => info.id === view,
						);
						const isOpen = open === group.name;
						return (
							<li
								key={group.name}
								className={styles.group}
								data-group={group.name}
							>
								<button
									type="button"
									className={styles.tab}
									aria-expanded={isOpen}
									// Filled when the view on screen is one of its own. Its words
									// never change, so the bar keeps its width.
									aria-current={inside ? "true" : undefined}
									onKeyDown={escape}
									// A mouse opens the menu by pointing at it; a finger
									// or the keyboard by pressing the button.
									onPointerEnter={(event) => {
										if (event.pointerType !== "mouse")
											return;
										hovering.current = true;
										pointed.current = true;
										setOpen(group.name);
									}}
									onPointerLeave={() => {
										hovering.current = false;
									}}
									onClick={() => {
										// Already open under a mouse: a click keeps it.
										pointed.current = hovering.current;
										setOpen(
											isOpen && !hovering.current
												? null
												: group.name,
										);
									}}
								>
									{group.name}
									<ChevronDown
										className={styles.chevron}
										aria-hidden="true"
									/>
								</button>
								{/* Over the page, not in it: opening one moves nothing. */}
								{isOpen && (
									<div className={styles.menuPlace}>
										<ul className={styles.menu}>
											{group.views.map((info) => (
												<li key={info.id}>
													{button(info, () =>
														setOpen(null),
													)}
												</li>
											))}
										</ul>
									</div>
								)}
							</li>
						);
					})}
					{last.map((info) => (
						<li key={info.id}>{button(info)}</li>
					))}
				</ul>
			</nav>
			<p className={`${styles.field} ${styles.viewField}`}>
				<label htmlFor={selectId}>View</label>
				<select
					id={selectId}
					className={styles.select}
					value={view}
					onChange={(event) => onPick(event.target.value as ViewId)}
				>
					{[
						{ name: "Highlights", views: infoOf(MAIN) },
						...groups,
						{ name: "This export", views: last },
					].map((group) => (
						<optgroup key={group.name} label={group.name}>
							{group.views.map((info) => (
								<option
									key={info.id}
									value={info.id}
									// The one on screen stays chosen even when it can't be.
									disabled={
										why(info) !== null && info.id !== view
									}
								>
									{info.name}
									{why(info) !== null &&
										` (${why(info)?.toLowerCase()})`}
								</option>
							))}
						</optgroup>
					))}
				</select>
			</p>
		</>
	);
}

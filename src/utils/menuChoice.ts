import { useSyncExternalStore } from "react";

// The menu entries a visitor can place, in Settings: each is either in the bar (the rail
// on a wide screen, the bottom bar on a phone) or under "More". None can be removed.
// Home and Settings aren't a choice: they have fixed places.
// `inBar` is where an entry starts, before the visitor moves it.
export const MENU_CHOICES = [
	{ id: "notes", label: "Notes", inBar: true },
	{ id: "apps", label: "Apps", inBar: true },
	{ id: "projects", label: "Projects", inBar: true },
	{ id: "archive", label: "Archive", inBar: true },
	{ id: "search", label: "Search", inBar: true },
	{ id: "account", label: "Account", inBar: false },
] as const;

export type MenuChoiceId = (typeof MENU_CHOICES)[number]["id"];

// Only the entries the visitor moved are saved, as { id: in the bar? }, so the others
// follow the site's own placing, even if it changes later.
const BAR_KEY = "menu-bar";

function saved(): Partial<Record<MenuChoiceId, boolean>> {
	try {
		const value: unknown = JSON.parse(
			localStorage.getItem(BAR_KEY) ?? "{}",
		);
		if (typeof value !== "object" || value === null) return {};
		const moved: Partial<Record<MenuChoiceId, boolean>> = {};
		for (const { id } of MENU_CHOICES) {
			const place = (value as Record<string, unknown>)[id];
			if (typeof place === "boolean") moved[id] = place;
		}
		return moved;
	} catch {
		return {};
	}
}

let moved = saved();

const barOf = () =>
	MENU_CHOICES.filter((choice) => moved[choice.id] ?? choice.inBar).map(
		(choice) => choice.id,
	);

// Kept between changes: React needs the same list back until something moves.
let bar: MenuChoiceId[] = barOf();
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
	listeners.add(onChange);
	return () => listeners.delete(onChange);
}

// The entries in the bar, in the menu's order; the others are under "More".
export function useMenuBar(): MenuChoiceId[] {
	return useSyncExternalStore(subscribe, () => bar);
}

// Puts an entry in the bar or under "More", and remembers it for the next visit.
export function placeMenuEntry(id: MenuChoiceId, inBar: boolean) {
	const usual = MENU_CHOICES.find((choice) => choice.id === id)?.inBar;
	moved = { ...moved, [id]: inBar };
	if (inBar === usual) delete moved[id];
	bar = barOf();
	try {
		if (Object.keys(moved).length > 0)
			localStorage.setItem(BAR_KEY, JSON.stringify(moved));
		else localStorage.removeItem(BAR_KEY);
	} catch {
		// Storage unavailable: the menu still changes, it just won't be remembered.
	}
	for (const listener of listeners) listener();
}

// The width from which the menu is a rail down the side rather than a bar along the
// bottom. The same number is in Sidebar.module.css and Layout.module.css.
const RAIL = "(min-width: 768px)";

function subscribeToWidth(onChange: () => void) {
	const query = window.matchMedia(RAIL);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

export const isRail = () => window.matchMedia(RAIL).matches;

export function useIsRail(): boolean {
	return useSyncExternalStore(subscribeToWidth, isRail);
}

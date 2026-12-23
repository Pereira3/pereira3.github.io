import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import type { LucideIcon } from "lucide-react";
import { Ellipsis } from "lucide-react";
import { pageIcons } from "@/data/projectIcons";
import { menuEntryOf, sections } from "@/data/sections";
import { SiteSearch } from "@/components/SiteSearch/SiteSearch";
import { SettingsMenu } from "@/components/SettingsMenu/SettingsMenu";
import { MENU_CHOICES, useIsRail, useMenuBar } from "@/utils/menuChoice";
import type { MenuChoiceId } from "@/utils/menuChoice";
import styles from "@/components/Sidebar/Sidebar.module.css";

type EntryProps = {
	id: string; // what menuEntryOf gives for the pages under it
	to: string;
	label: string;
	icon: LucideIcon;
	here: string | null; // the entry of the page on screen
	onNavigate: () => void;
};

// One entry of the menu: an icon and its name. It's lit for every page under it (a
// project's page lights Apps), and marked as the current page only on its own page.
function Entry({ id, to, label, icon: Icon, here, onNavigate }: EntryProps) {
	const { pathname } = useLocation();
	return (
		<Link
			to={to}
			className={
				here === id ? `${styles.entry} ${styles.active}` : styles.entry
			}
			aria-current={pathname === to ? "page" : undefined}
			onClick={onNavigate}
		>
			<Icon className={styles.icon} size={20} aria-hidden="true" />
			<span className={styles.label}>{label}</span>
		</Link>
	);
}

// The pages a visitor can place in the bar or under "More" (see menuChoice.ts). Search
// is a choice too; it's a button, drawn apart.
const pages: Partial<
	Record<MenuChoiceId, { to: string; label: string; icon: LucideIcon }>
> = {
	notes: { to: "/notes", label: "Notes", icon: pageIcons.notes },
	...Object.fromEntries(
		sections.map((section) => [
			section.id,
			{ to: `/${section.id}`, label: section.title, icon: section.icon },
		]),
	),
	account: { to: "/account", label: "Account", icon: pageIcons.account },
};

// The choices that sit at the end of the bar, with More and Settings, when they're in
// it; the others follow Home.
const AT_THE_END: MenuChoiceId[] = ["search", "account"];

// The site's menu: a bar with Home and the entries the visitor keeps in it, then Search,
// "More", which opens the rest in a small panel, and Settings. On a wide screen the bar
// is a slim rail down the left side. On a phone it runs along the bottom, with More last
// and Settings under it.
export function Sidebar() {
	const { pathname } = useLocation();
	const here = menuEntryOf(pathname);
	const moreId = useId();
	const rail = useIsRail();
	const bar = useMenuBar();
	const [moreOpen, setMoreOpen] = useState(false);
	const closeMore = () => setMoreOpen(false);
	const nav = useRef<HTMLElement>(null);
	const moreButton = useRef<HTMLButtonElement>(null);

	// When some name in the bar doesn't fit under its icon (a phone with many entries),
	// every name hides and the bar shows icons alone, rather than cut a few short with
	// "…". Done on the page itself, outside React: the names are put back, measured,
	// and hidden again if needed, before the browser draws anything.
	useLayoutEffect(() => {
		const element = nav.current;
		if (!element) return;
		const fit = () => {
			delete element.dataset.iconsOnly;
			const cut = Array.from(
				element.querySelectorAll<HTMLElement>(
					":scope > ul > li > * > span",
				),
			).some((name) => name.scrollWidth > name.clientWidth);
			if (cut) element.dataset.iconsOnly = "";
		};
		fit();
		// Again when the bar's width changes, and once the site's font has loaded,
		// which changes how wide the names are.
		const observer = new ResizeObserver(fit);
		observer.observe(element);
		void document.fonts.ready.then(fit);
		return () => observer.disconnect();
	}, [bar, rail]);

	useEffect(() => {
		if (!moreOpen) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			// The panel is about to hide: if the keyboard is in it, it goes back to
			// the button that opened it rather than nowhere.
			const button = moreButton.current;
			if (button?.parentElement?.contains(document.activeElement))
				button.focus();
			setMoreOpen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [moreOpen]);

	const entry = { here, onNavigate: closeMore };

	// A placed entry, as a list item. A key per entry, so one that moves between the
	// bar and "More" is the same item in both.
	function placed(id: MenuChoiceId): ReactNode {
		const page = pages[id];
		return (
			<li key={id}>
				{page ? (
					<Entry id={id} {...page} {...entry} />
				) : (
					<SiteSearch
						className={styles.entry}
						iconClassName={styles.icon}
						labelClassName={styles.label}
						shortcutClassName={styles.shortcut}
						onOpen={closeMore}
					/>
				)}
			</li>
		);
	}

	const underMore = MENU_CHOICES.map((choice) => choice.id).filter(
		(id) => !bar.includes(id),
	);
	const settings = (
		<li key="settings">
			<SettingsMenu className={styles.entry}>
				<span className={styles.label}>Settings</span>
			</SettingsMenu>
		</li>
	);
	const atTheEnd = (id: MenuChoiceId) => AT_THE_END.includes(id);
	// On a wide screen with every entry in the bar, there's nothing for "More" to hold.
	const hasMore = !rail || underMore.length > 0;
	// "More" is lit for the pages under it, as each entry is for its own.
	const moreLit = underMore.some((id) => id === here);

	return (
		<aside id="sidebar" className={styles.menu}>
			{/* A click outside the open panel closes it. */}
			{moreOpen && (
				<div
					className={styles.scrim}
					onClick={closeMore}
					aria-hidden="true"
				/>
			)}
			<nav ref={nav} className={styles.nav} aria-label="Main">
				<ul className={styles.list}>
					<li>
						<Entry
							id="home"
							to="/"
							label="Home"
							icon={pageIcons.home}
							{...entry}
						/>
					</li>
					{bar.filter((id) => !atTheEnd(id)).map(placed)}
				</ul>

				<ul className={`${styles.list} ${styles.end}`}>
					{bar.filter(atTheEnd).map(placed)}
					{/* Hidden when it holds nothing. */}
					<li className={styles.more} hidden={!hasMore}>
						<button
							type="button"
							className={
								moreLit
									? `${styles.entry} ${styles.active}`
									: styles.entry
							}
							ref={moreButton}
							aria-expanded={moreOpen}
							aria-controls={moreId}
							onClick={() => setMoreOpen((open) => !open)}
						>
							<Ellipsis
								className={styles.icon}
								size={20}
								aria-hidden="true"
							/>
							<span className={styles.label}>More</span>
						</button>
						<ul
							id={moreId}
							className={
								moreOpen
									? `${styles.panel} ${styles.open}`
									: styles.panel
							}
						>
							{underMore.map(placed)}
							{!rail && settings}
						</ul>
					</li>
					{rail && settings}
				</ul>
			</nav>
		</aside>
	);
}

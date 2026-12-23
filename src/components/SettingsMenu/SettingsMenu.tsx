import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { Check, Moon, Settings, Sun } from "lucide-react";
import { palettes } from "@/data/palettes";
import { choosePalette, usePalette } from "@/utils/palette";
import {
	MENU_CHOICES,
	isRail,
	placeMenuEntry,
	useMenuBar,
} from "@/utils/menuChoice";
import { setTheme, useTheme } from "@/utils/theme";
import styles from "@/components/SettingsMenu/SettingsMenu.module.css";

const MENU_GAP = 8; // space between the button and the menu, in pixels

type SettingsMenuProps = {
	className?: string; // the button's look, shared with the menu's other entries
	children?: ReactNode; // the button's name, shown after its icon
};

// A settings button that opens a small menu: light or dark mode, the color theme, and
// which entries the site's menu keeps in its bar (the others are under "More").
// Picking a theme applies it at once and keeps the menu open, to compare;
// clicking outside or Escape closes it. The menu is a native popover, so it sits above
// everything and the browser handles closing it.
export function SettingsMenu({ className, children }: SettingsMenuProps) {
	const theme = useTheme();
	const palette = usePalette();
	const bar = useMenuBar();
	const menuId = useId();
	const buttonRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);

	// Opens the menu beside the button, kept inside the window: to its right in the rail
	// of a wide screen, just above it in a phone's panel. Then moves focus to the current
	// theme so the arrow keys work straight away.
	useEffect(() => {
		const menu = menuRef.current;
		if (!menu) return;
		const onBeforeToggle = (event: ToggleEvent) => {
			const button = buttonRef.current;
			if (event.newState !== "open" || !button) return;
			const rect = button.getBoundingClientRect();
			const width = menu.offsetWidth || 216;
			const rail = isRail();
			const left = Math.min(
				// Past the rail's own edge, which is a little beyond the button's.
				rail ? rect.right + 2 * MENU_GAP : rect.left,
				window.innerWidth - width - MENU_GAP,
			);
			menu.style.left = `${Math.max(MENU_GAP, left)}px`;
			const bottom = rail
				? Math.max(MENU_GAP, window.innerHeight - rect.bottom)
				: window.innerHeight - rect.top + MENU_GAP;
			menu.style.bottom = `${bottom}px`;
			// No taller than the room above it: a short window scrolls the menu.
			menu.style.maxHeight = `${window.innerHeight - bottom - MENU_GAP}px`;
		};
		const onToggle = (event: ToggleEvent) => {
			if (event.newState !== "open") return;
			menu.querySelector<HTMLInputElement>("input:checked")?.focus();
		};
		menu.addEventListener("beforetoggle", onBeforeToggle);
		menu.addEventListener("toggle", onToggle);
		return () => {
			menu.removeEventListener("beforetoggle", onBeforeToggle);
			menu.removeEventListener("toggle", onToggle);
		};
	}, []);

	return (
		<>
			<button
				ref={buttonRef}
				type="button"
				className={className}
				popoverTarget={menuId}
				// Named by its text when it has one.
				aria-label={children ? undefined : "Settings"}
				title={children ? undefined : "Settings"}
			>
				<Settings size={20} aria-hidden="true" />
				{children}
			</button>

			<div
				ref={menuRef}
				id={menuId}
				popover="auto"
				className={styles.menu}
			>
				<fieldset className={styles.fieldset}>
					<legend className={styles.legend}>Mode</legend>
					<div className={styles.modes}>
						{(["light", "dark"] as const).map((mode) => {
							const Icon = mode === "light" ? Sun : Moon;
							return (
								<label key={mode} className={styles.mode}>
									<input
										className="visually-hidden"
										type="radio"
										name={`${menuId}-mode`}
										value={mode}
										checked={theme === mode}
										onChange={() => setTheme(mode)}
									/>
									<Icon size={16} aria-hidden="true" />
									{mode === "light" ? "Light" : "Dark"}
								</label>
							);
						})}
					</div>
				</fieldset>

				<fieldset className={styles.fieldset}>
					<legend className={styles.legend}>Color theme</legend>
					{palettes.map(({ id, name }) => (
						<label key={id} className={styles.option}>
							<input
								className="visually-hidden"
								type="radio"
								name={`${menuId}-palette`}
								value={id}
								checked={palette === id}
								onChange={() => choosePalette(id)}
							/>
							{/* data-palette gives the swatch its theme's colors (see palettes.css). */}
							<span
								className={styles.swatch}
								data-palette={id}
								aria-hidden="true"
							/>
							<span className={styles.name}>{name}</span>
							{palette === id && (
								<Check
									className={styles.check}
									size={16}
									aria-hidden="true"
								/>
							)}
						</label>
					))}
				</fieldset>

				<fieldset className={styles.fieldset}>
					<legend className={styles.legend}>Keep in the bar</legend>
					{MENU_CHOICES.map(({ id, label }) => {
						const shown = bar.includes(id);
						return (
							<label key={id} className={styles.option}>
								<input
									className="visually-hidden"
									type="checkbox"
									checked={shown}
									onChange={(event) =>
										placeMenuEntry(id, event.target.checked)
									}
								/>
								{/* The box, drawn here: the real one is hidden. */}
								<span
									className={styles.tick}
									aria-hidden="true"
								>
									{shown && <Check size={14} />}
								</span>
								<span className={styles.name}>{label}</span>
							</label>
						);
					})}
					<p className={styles.hint}>The others are under More.</p>
				</fieldset>
			</div>
		</>
	);
}

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { Check, Palette } from "lucide-react";
import { DEFAULT_PALETTE, palettes } from "@/data/palettes";
import type { PaletteId } from "@/data/palettes";
import styles from "@/components/ThemePicker/ThemePicker.module.css";
import { fadeColors } from "@/utils/fadeColors";

// Same key as public/theme-init.js, which applies the saved color theme before React starts.
const PALETTE_KEY = "palette";

const MENU_GAP = 8; // space between the button and the menu, in pixels

// The color theme on screen: the data-palette attribute on <html>, where the choice is
// kept, or Gray, the default, when there's none (or one that no longer exists).
function currentPalette(): PaletteId {
	const chosen = document.documentElement.dataset.palette;
	return (
		palettes.find((palette) => palette.id === chosen)?.id ?? DEFAULT_PALETTE
	);
}

// Tells React when data-palette changes.
function subscribe(onChange: () => void) {
	const observer = new MutationObserver(onChange);
	observer.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["data-palette"],
	});
	return () => observer.disconnect();
}

// Shows a color theme and remembers it for the next visit.
// The colors cross-fade from the old theme to the new one.
function choosePalette(id: PaletteId) {
	fadeColors(() => {
		if (id === DEFAULT_PALETTE)
			delete document.documentElement.dataset.palette;
		else document.documentElement.dataset.palette = id;
	});
	try {
		localStorage.setItem(PALETTE_KEY, id);
	} catch {
		// Storage unavailable: the theme still changes, it just won't be remembered.
	}
}

type ThemePickerProps = {
	className?: string; // the button's look, shared with the sidebar's other buttons
};

// A palette button that opens a small menu of color themes. Picking one recolors the
// site at once and keeps the menu open, to compare; clicking outside or Escape closes
// it. Light and dark mode stay with ThemeToggle: each theme has both.
// The menu is a native popover, so it sits above everything, even the collapsed sidebar,
// and the browser handles closing it.
export function ThemePicker({ className }: ThemePickerProps) {
	const palette = useSyncExternalStore(subscribe, currentPalette);
	const menuId = useId();
	const buttonRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);

	// Opens the menu just above the button, kept inside the window, and moves focus to the
	// current theme so the arrow keys work straight away.
	useEffect(() => {
		const menu = menuRef.current;
		if (!menu) return;
		const onBeforeToggle = (event: ToggleEvent) => {
			const button = buttonRef.current;
			if (event.newState !== "open" || !button) return;
			const rect = button.getBoundingClientRect();
			const width = menu.offsetWidth || 200;
			const left = Math.min(
				rect.left,
				window.innerWidth - width - MENU_GAP,
			);
			menu.style.left = `${Math.max(MENU_GAP, left)}px`;
			menu.style.bottom = `${window.innerHeight - rect.top + MENU_GAP}px`;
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
				aria-label="Color theme"
				title="Color theme"
			>
				<Palette size={20} aria-hidden="true" />
			</button>

			<div
				ref={menuRef}
				id={menuId}
				popover="auto"
				className={styles.menu}
			>
				<fieldset className={styles.fieldset}>
					<legend className={styles.legend}>Color theme</legend>
					{palettes.map(({ id, name }) => (
						<label key={id} className={styles.option}>
							<input
								className="visually-hidden"
								type="radio"
								name={menuId}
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
			</div>
		</>
	);
}

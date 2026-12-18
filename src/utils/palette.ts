import { useSyncExternalStore } from "react";
import { DEFAULT_PALETTE, palettes } from "@/data/palettes";
import type { PaletteId } from "@/data/palettes";
import { fadeColors } from "@/utils/fadeColors";

// Same key as public/theme-init.js, which applies the saved color theme before React starts.
const PALETTE_KEY = "palette";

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

export function usePalette(): PaletteId {
	return useSyncExternalStore(subscribe, currentPalette);
}

// Shows a color theme and remembers it for the next visit.
// The colors cross-fade from the old theme to the new one.
export function choosePalette(id: PaletteId) {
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

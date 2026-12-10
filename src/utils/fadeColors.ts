// Swaps the site's colors with a short cross-fade. Browsers with view transitions fade
// a picture of the old page into the new one. Older browsers fade each element's colors
// instead, through the .colors-fading rule in index.css.
const FADE_MS = 400;
let fadeTimer: number | undefined;

export function fadeColors(change: () => void) {
	if (document.startViewTransition) {
		document.startViewTransition(change);
		return;
	}
	const root = document.documentElement;
	root.classList.add("colors-fading");
	change();
	window.clearTimeout(fadeTimer);
	fadeTimer = window.setTimeout(() => {
		root.classList.remove("colors-fading");
	}, FADE_MS);
}

// Applies the visitor's saved theme and color theme before the page is drawn, so it
// never flashes the wrong colors. Runs before React. ThemeToggle uses the same "theme"
// key and ThemePicker the same "palette" key.
try {
	const theme = localStorage.getItem("theme");
	if (theme === "light" || theme === "dark") {
		document.documentElement.dataset.theme = theme;
	}
	// Any saved color theme is applied; one that no longer exists matches no styles in
	// palettes.css, so the site shows the default Gray.
	const palette = localStorage.getItem("palette");
	if (palette && palette !== "gray") {
		document.documentElement.dataset.palette = palette;
	}
} catch {
	// Storage unavailable: the site follows the system setting, in Gray.
}

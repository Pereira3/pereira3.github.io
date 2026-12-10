import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { fadeColors } from "@/utils/fadeColors";

type Theme = "light" | "dark";

// Same key as public/theme-init.js, which applies the saved theme before React starts.
const THEME_KEY = "theme";
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
// The sweep needs view transitions and CSS masks. Browsers without them get a
// cross-fade instead.
const canSweep = CSS.supports(
	"mask-image",
	"linear-gradient(#000, transparent)",
);

// The theme on screen right now: the visitor's choice, or else the system setting.
// The data-theme attribute on <html> is the one place the choice is kept.
function currentTheme(): Theme {
	const chosen = document.documentElement.dataset.theme;
	if (chosen === "light" || chosen === "dark") return chosen;
	return systemDark.matches ? "dark" : "light";
}

// Tells React when the theme on screen may have changed: when data-theme changes
// (from any toggle) or when the system setting changes.
function subscribe(onChange: () => void) {
	const observer = new MutationObserver(onChange);
	observer.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["data-theme"],
	});
	systemDark.addEventListener("change", onChange);
	return () => {
		observer.disconnect();
		systemDark.removeEventListener("change", onChange);
	};
}

type ThemeToggleProps = {
	className?: string;
};

export function ThemeToggle({ className }: ThemeToggleProps) {
	const theme = useSyncExternalStore(subscribe, currentTheme);

	function toggleTheme() {
		const next: Theme = theme === "dark" ? "light" : "dark";
		const root = document.documentElement;
		const apply = () => {
			root.dataset.theme = next;
		};
		if (!document.startViewTransition || !canSweep) {
			fadeColors(apply);
		} else {
			// The new theme spreads diagonally across the page, like the welcome screen:
			// from the top left corner for light, from the bottom right for dark. The
			// styles are in index.css.
			root.dataset.themeSweep = next;
			const transition = document.startViewTransition(apply);
			void transition.finished.finally(() => {
				delete root.dataset.themeSweep;
			});
		}
		try {
			localStorage.setItem(THEME_KEY, next);
		} catch {
			// Storage unavailable: the theme still changes, it just won't be remembered.
		}
	}

	const label =
		theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
	const Icon = theme === "dark" ? Sun : Moon;

	return (
		<button
			type="button"
			className={className}
			onClick={toggleTheme}
			aria-label={label}
			title={label}
		>
			<Icon size={20} aria-hidden="true" />
		</button>
	);
}

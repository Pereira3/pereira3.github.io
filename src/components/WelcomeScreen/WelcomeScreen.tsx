import { useEffect, useState } from "react";
import type { AnimationEvent, ReactNode } from "react";
import { Hand } from "lucide-react";
import { useTimeout } from "@/hooks/useTimeout";
import styles from "@/components/WelcomeScreen/WelcomeScreen.module.css";

// A little longer than the whole animation (3.8s, see the timeline in WelcomeScreen.module.css),
// so it only matters when the fade-out never reports that it ended.
const FALLBACK_MS = 4500;

// Remembers, for as long as the tab stays open, that the welcome already played in it.
const WELCOMED_KEY = "welcomed";

// True when the visitor has just arrived (through a link, a bookmark or the typed address),
// false when they reloaded the page or came back with Back or Forward, which the browser
// records for each page load. Also false once the welcome has played in this tab, so
// typing another of the site's addresses while on it doesn't play it again.
function justArrived(): boolean {
	const [navigation] = performance.getEntriesByType(
		"navigation",
	) as PerformanceNavigationTiming[];
	if (navigation?.type !== "navigate") return false;
	try {
		if (sessionStorage.getItem(WELCOMED_KEY)) return false;
		sessionStorage.setItem(WELCOMED_KEY, "1");
	} catch {
		// Storage blocked: welcome on every arrival, as before.
	}
	return true;
}

// Checked once per page load: checking again would find the note the first check left.
const arrived = justArrived();

type WelcomeScreenProps = {
	// The site, drawn underneath the welcome screen so the welcome fades straight into it.
	children: ReactNode;
};

// Shown on top of the site each time a visitor arrives: a glow spreads from the top left
// corner to the bottom right one while "Welcome" fills in and a hand pops up beside it
// and waves, it holds for a moment, then everything fades away to reveal the page.
export function WelcomeScreen({ children }: WelcomeScreenProps) {
	const [welcoming, setWelcoming] = useState(arrived);
	const [fading, setFading] = useState(false);

	// The welcome covers the screen exactly, so the page behind it mustn't scroll or show
	// its scrollbar. Scrolling comes back as the fade-out starts, while the screen still
	// hides the page, so the scrollbar's return doesn't visibly shift the content.
	const scrollLocked = welcoming && !fading;
	useEffect(() => {
		if (!scrollLocked) return;
		const root = document.documentElement;
		root.style.overflow = "hidden";
		return () => {
			root.style.overflow = "";
		};
	}, [scrollLocked]);

	// Fallback: the welcome normally hides itself when its fade-out ends (below). If that never
	// happens, for example because a browser extension turns animations off, this hides it
	// anyway, so the site can't stay stuck behind the welcome screen.
	useTimeout(() => setWelcoming(false), welcoming ? FALLBACK_MS : null);

	// Only the screen's own fade-out counts, not the glow (a pseudo-element) or the word.
	function isFadeOut(event: AnimationEvent<HTMLDivElement>): boolean {
		return event.target === event.currentTarget && !event.pseudoElement;
	}

	function handleAnimationStart(event: AnimationEvent<HTMLDivElement>) {
		if (isFadeOut(event)) setFading(true);
	}

	function handleAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
		if (isFadeOut(event)) setWelcoming(false);
	}

	// While the welcome plays, the site can't be reached with the keyboard or a screen reader.
	return (
		<>
			<div className={styles.site} inert={welcoming}>
				{children}
			</div>
			{welcoming && (
				<div
					className={styles.screen}
					onAnimationStart={handleAnimationStart}
					onAnimationEnd={handleAnimationEnd}
				>
					{/* The hand is decorative: screen readers just read "Welcome". */}
					<p className={styles.greeting}>
						<span className={styles.word}>Welcome</span>
						<Hand
							className={styles.wave}
							strokeWidth={2.5}
							aria-hidden="true"
						/>
					</p>
				</div>
			)}
		</>
	);
}

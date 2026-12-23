import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { PageError } from "@/components/PageError/PageError";
import { Sidebar } from "@/components/Sidebar/Sidebar";
import styles from "@/components/Layout/Layout.module.css";

// What the menu saved before it became a rail: whether it was collapsed and which of its
// sections were folded. Nothing reads them any more, so they're cleared.
const OLD_KEYS = ["sidebar-collapsed", "sidebar-folded", "menu-hidden"];

export function Layout() {
	const { pathname, state } = useLocation();
	// Set by moves within a page, like opening a note, which shouldn't scroll.
	const keepScroll =
		(state as { keepScroll?: boolean } | null)?.keepScroll === true;

	useEffect(() => {
		try {
			for (const key of OLD_KEYS) localStorage.removeItem(key);
		} catch {
			// Storage can be unavailable (private mode): then there's nothing to clear.
		}
	}, []);

	// Start each page at the top.
	useEffect(() => {
		if (!keepScroll) window.scrollTo(0, 0);
	}, [pathname, keepScroll]);

	// Screen readers announce a page when it loads, but not when the site changes page
	// without reloading. So the new page's title is read out from a hidden live region,
	// once the page has set it. Not on the first page, nor for moves within a page.
	const [announcement, setAnnouncement] = useState("");
	const firstPage = useRef(true);
	useEffect(() => {
		if (firstPage.current) {
			firstPage.current = false;
			return;
		}
		if (keepScroll) return;
		// Read shortly after the page changes, and again whenever the title changes in
		// the next few seconds: a page whose code is still downloading sets its title
		// only once it arrives.
		const announce = () => setAnnouncement(document.title);
		let timer = window.setTimeout(announce, 150);
		const observer = new MutationObserver(() => {
			window.clearTimeout(timer);
			timer = window.setTimeout(announce, 150);
		});
		observer.observe(document.head, {
			childList: true,
			subtree: true,
			characterData: true,
		});
		const stop = window.setTimeout(() => observer.disconnect(), 5000);
		return () => {
			window.clearTimeout(timer);
			window.clearTimeout(stop);
			observer.disconnect();
		};
	}, [pathname, keepScroll]);

	return (
		<div className={styles.shell}>
			{/* For keyboard users: the first Tab shows it, and it jumps past the menu
			    to the page's content. Hidden otherwise. It moves focus itself rather
			    than link to #main, which would change the address. */}
			<a
				href="#main"
				className={styles.skipLink}
				onClick={(event) => {
					event.preventDefault();
					document.getElementById("main")?.focus();
				}}
			>
				Skip to content
			</a>
			<Sidebar />

			<p className="visually-hidden" role="status">
				{announcement}
			</p>

			<main id="main" className={styles.main} tabIndex={-1}>
				<div className={styles.content}>
					<PageError at={pathname}>
						<Outlet />
					</PageError>
				</div>
			</main>
		</div>
	);
}

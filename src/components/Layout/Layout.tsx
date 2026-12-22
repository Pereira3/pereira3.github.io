import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { Menu } from "lucide-react";
import { Sidebar } from "@/components/Sidebar/Sidebar";
import styles from "@/components/Layout/Layout.module.css";

const COLLAPSED_KEY = "sidebar-collapsed";

// Remembers whether the visitor collapsed the sidebar last time.
function readCollapsed(): boolean {
	try {
		return localStorage.getItem(COLLAPSED_KEY) === "true";
	} catch {
		return false;
	}
}

export function Layout() {
	const [collapsed, setCollapsed] = useState(readCollapsed);
	const [mobileOpen, setMobileOpen] = useState(false);
	const { pathname, state } = useLocation();
	// Set by moves within a page, like opening a note, which shouldn't scroll.
	const keepScroll =
		(state as { keepScroll?: boolean } | null)?.keepScroll === true;

	useEffect(() => {
		try {
			localStorage.setItem(COLLAPSED_KEY, String(collapsed));
		} catch {
			// Storage can be unavailable (private mode); the sidebar still works.
		}
	}, [collapsed]);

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

	// Escape closes the mobile menu.
	useEffect(() => {
		if (!mobileOpen) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setMobileOpen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [mobileOpen]);

	return (
		<div className={styles.shell}>
			{/* For keyboard users: the first Tab shows it, and it jumps past the sidebar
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
			<header className={styles.topBar}>
				<button
					type="button"
					className={styles.menuButton}
					onClick={() => setMobileOpen(true)}
					aria-label="Open menu"
					aria-controls="sidebar"
					aria-expanded={mobileOpen}
				>
					<Menu size={22} aria-hidden="true" />
				</button>
			</header>

			<Sidebar
				collapsed={collapsed}
				onToggleCollapsed={() => setCollapsed((value) => !value)}
				mobileOpen={mobileOpen}
				onCloseMobile={() => setMobileOpen(false)}
			/>

			{mobileOpen && (
				<div
					className={styles.scrim}
					onClick={() => setMobileOpen(false)}
					aria-hidden="true"
				/>
			)}

			<p className="visually-hidden" role="status">
				{announcement}
			</p>

			<main id="main" className={styles.main} tabIndex={-1}>
				<div className={styles.content}>
					<Outlet />
				</div>
			</main>
		</div>
	);
}

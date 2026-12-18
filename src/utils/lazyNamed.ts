import { createElement, lazy, useState } from "react";
import type { ComponentType } from "react";

// A component whose code downloads separately, only when it's needed or fetched early.
export type LazyPage = ComponentType & { preload: () => Promise<void> };

const pages: LazyPage[] = [];

// Loads a component's code separately, from a named export, e.g.
// lazyNamed(() => import("@/projects/AreYouHuman/AreYouHuman"), "AreYouHuman").
// Meant for pages and integrated projects, which take no props.
//
// React shows a Suspense fallback for at least 300ms once it's up, so a page whose code
// is fetched only when it's opened shows "Loading…" that long, however fast the download.
// preload() fetches the code early: once it's in, the page draws straight away, without
// suspending. main.tsx preloads the page being opened, then every other one when idle.
export function lazyNamed<
	Name extends string,
	Module extends Record<Name, ComponentType>,
>(load: () => Promise<Module>, name: Name): LazyPage {
	let loaded: ComponentType | undefined;
	let loading: Promise<void> | undefined;
	const preload = () =>
		(loading ??= load().then(
			(module) => {
				loaded = module[name];
			},
			(error: unknown) => {
				loading = undefined; // a failed download can be tried again
				throw error;
			},
		));
	const Pending = lazy(() => preload().then(() => ({ default: loaded! })));
	// Which of the two is kept for as long as the page is on screen: switching from
	// Pending to the loaded component would remount the page and lose what's in it.
	function Page() {
		const [Shown] = useState(() => loaded ?? Pending);
		return createElement(Shown);
	}
	const page = Object.assign(Page, { preload });
	pages.push(page);
	return page;
}

// Fetches every lazy page's code that isn't in yet. A failure is left for when the
// page is opened, which tries again.
export function preloadAll() {
	for (const page of pages) page.preload().catch(() => {});
}

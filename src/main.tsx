import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "@fontsource-variable/bricolage-grotesque";
import App from "@/App";
import { preloadPage } from "@/pages/lazyPages";
import { preloadAll } from "@/utils/lazyNamed";

// Addresses are plain paths, like /university. GitHub Pages has a file for each
// (written by the build, see pageCardFiles in vite.config.ts), so opening or refreshing
// one works, and a pasted link shows that page's preview card.
// Links from when addresses had a "#", like /#/archived/university, still open the page
// (App.tsx sends the old /projects/... and /archived/... on to the short ones).
// "#//example.com" isn't one: as an address it would point to another site, which the
// browser refuses, so it's left alone.
if (/^#\/(?![/\\])/.test(location.hash)) {
	history.replaceState(null, "", location.hash.slice(1));
}

// The page being opened draws once its code is in, if it downloads separately (a
// failed download is retried when it draws). Then, when the browser is idle, the
// other pages' code is fetched too, so moving to them doesn't wait either.
await preloadPage(location.pathname).catch(() => {});
const whenIdle = window.requestIdleCallback ?? ((run) => setTimeout(run, 1500));
whenIdle(preloadAll);

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<BrowserRouter useTransitions={false}>
			<App />
		</BrowserRouter>
	</StrictMode>,
);

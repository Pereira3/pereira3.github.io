import { lazyNamed } from "@/utils/lazyNamed";
import type { LazyPage } from "@/utils/lazyNamed";

// A project that runs inside this site. Its code lives in src/projects, so it's listed
// here, by id, rather than found on GitHub.
type IntegratedProject = {
	// What runs on the project's page, below its title and description. Its code
	// downloads separately, after the rest of the site (see lazyNamed).
	component: LazyPage;
	// For a project with no repo of its own, which GitHub can't describe: what its
	// GitHub page would otherwise give. Leave these out for a project that has its own
	// repo with the topic "integrated"; its id here is then the repo's name in lowercase,
	// and everything else comes from GitHub.
	title?: string;
	description?: string;
	// What its tile in Apps says: a line or two, shorter than the description.
	summary?: string;
	technologies?: string[]; // written like GitHub topics, e.g. "react" (see topicLabels.ts)
	madeWithAi?: boolean;
	// A side remark on the project's page, such as a privacy note. It shows while the
	// "?" after the description (or beside the title, with none) is hovered, focused or tapped (see Hint).
	note?: string;
};

export const integratedProjects: Record<string, IntegratedProject> = {
	"spotify-stats": {
		// Its engine (WebAssembly, built from spotify-stats/) downloads only once an
		// export is picked: see src/projects/SpotifyStats/engine.ts.
		component: lazyNamed(
			() => import("@/projects/SpotifyStats/SpotifyStats"),
			"SpotifyStats",
		),
		title: "Spotify Stats",
		summary: "See what your Spotify data export says about your listening.",
		description:
			"See everything your Spotify data export says about your listening: hours, artists, tracks, habits by hour and season, skips, devices, countries and more.",
		madeWithAi: true,
		note: "Your export stays on your device: this page reads it in your browser's memory and never uploads or saves it; closing or reloading the page clears it. While reading, IP addresses, your user name and your browser details are skipped and never kept or shown. Search history, messages, account details and payments are never opened; the Your data view lists the names of the files in your export, never their contents. Nothing from the export is run, and its text is shown as plain text.",
	},
	news: {
		component: lazyNamed(() => import("@/projects/News/News"), "News"),
		title: "News",
		summary: "Today's headlines in one place, from the sources you tick.",
		description:
			"Today's headlines in one place, from the sources you tick. Each one opens the full article on the outlet's site.",
		madeWithAi: true,
		note: "The sources you tick are saved only in your browser. To show the headlines, your browser asks the outlets you tick (The New York Times, The Next Web, IGN) for their public news feeds directly, so each sees that request, as with any visit to its site. Nothing else is sent anywhere.",
	},
	"are-you-human": {
		component: lazyNamed(
			() => import("@/projects/AreYouHuman/AreYouHuman"),
			"AreYouHuman",
		),
		title: "Are You Human?",
		summary:
			"Prove you're human in a run of quick checks against the clock.",
		madeWithAi: true,
		note: "Nothing you do while playing is collected. The questions use only what your browser already tells every website, like its language, clock and system, and forget it straight away. The leaderboard is the one exception: starting and finishing a run sends just those two moments to Supabase, with nothing about you, so saved times can't be faked, and opening it, or copying your result, asks it for the lists or for where your run places. Only if you choose to save a score are your username, password (stored scrambled, unreadable even to me) and results kept. You can delete your account and scores at any time.",
	},
};

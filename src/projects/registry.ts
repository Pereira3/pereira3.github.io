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
	technologies?: string[]; // written like GitHub topics, e.g. "react" (see topicLabels.ts)
	madeWithAi?: boolean;
	// A side remark in small italics on the project's page, such as a privacy note.
	note?: string;
};

export const integratedProjects: Record<string, IntegratedProject> = {
	news: {
		component: lazyNamed(() => import("@/projects/News/News"), "News"),
		title: "News",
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
		madeWithAi: true,
		note: "Nothing you do while playing is collected. The questions use only what your browser already tells every website, like its language, clock and system, and forget it straight away. The leaderboard is the one exception: starting and finishing a run sends just those two moments to Supabase, with nothing about you, so saved times can't be faked, and opening it, or copying your result, asks it for the lists or for where your run places. Only if you choose to save a score are your username, password (stored scrambled, unreadable even to me) and results kept. You can delete your account and scores at any time.",
	},
};

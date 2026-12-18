// The news feeds the News project can show, grouped in sections. Each is a public RSS
// feed: a list of the latest headlines that the outlet publishes for news readers.
// Only feeds whose site lets a browser read them directly can be listed here (the
// New York Times does), and each one's site must also be allowed in the security
// policy's connect-src, in vite.config.ts.

export type Feed = {
	id: string; // saved in the visitor's browser when ticked, so keep it stable
	label: string; // the tick's name, also the title of its block of headlines
	url: string;
};

export type Section = {
	id: string;
	title: string;
	feeds: Feed[];
};

const NYT = "https://rss.nytimes.com/services/xml/rss/nyt";

export const sections: Section[] = [
	{
		id: "overall",
		title: "Overall",
		feeds: [
			{ id: "nyt-top", label: "Top stories", url: `${NYT}/HomePage.xml` },
			{ id: "nyt-world", label: "World", url: `${NYT}/World.xml` },
			{ id: "nyt-us", label: "U.S.", url: `${NYT}/US.xml` },
			{
				id: "nyt-politics",
				label: "Politics",
				url: `${NYT}/Politics.xml`,
			},
		],
	},
];

export const allFeeds: Feed[] = sections.flatMap((section) => section.feeds);

// Links in a feed are only followed to these sites, so a broken or tampered feed
// can't send anyone elsewhere.
export const ALLOWED_LINK_HOSTS = ["nytimes.com"];

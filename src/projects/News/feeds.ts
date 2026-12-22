// The news feeds the News project can show, grouped in sections. Each is a public RSS
// feed: a list of the latest headlines that the outlet publishes for news readers.
// Only feeds whose site lets a browser read them directly can be listed here (the
// New York Times, The Next Web and IGN do; most others, like the Portuguese outlets, don't), and each
// one's site must also be allowed in the security policy's connect-src, in
// vite.config.ts, and in ALLOWED_LINK_HOSTS below.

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
		title: "New York Times",
		feeds: [
			{ id: "nyt-top", label: "Top stories", url: `${NYT}/HomePage.xml` },
			{ id: "nyt-world", label: "World", url: `${NYT}/World.xml` },
		],
	},
	{
		id: "technology",
		title: "Technology",
		feeds: [
			{
				id: "tnw",
				label: "The Next Web",
				url: "https://thenextweb.com/feed",
			},
		],
	},
	{
		id: "gaming",
		title: "Gaming",
		feeds: [
			{
				id: "ign",
				label: "IGN",
				url: "https://www.ign.com/rss/articles/feed",
			},
		],
	},
];

export const allFeeds: Feed[] = sections.flatMap((section) => section.feeds);

// Links in a feed are only followed to these sites, so a broken or tampered feed
// can't send anyone elsewhere.
export const ALLOWED_LINK_HOSTS = ["nytimes.com", "thenextweb.com", "ign.com"];

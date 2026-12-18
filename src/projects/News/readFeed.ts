import { ALLOWED_LINK_HOSTS } from "@/projects/News/feeds";
import type { Feed } from "@/projects/News/feeds";

export type Headline = {
	title: string;
	link: string;
	published: Date | null;
	feed: Feed;
};

const TIMEOUT_MS = 10_000;

// A link that's safe to open: a full https address on one of the allowed sites.
function safeLink(text: string): string | null {
	try {
		const url = new URL(text.trim());
		const allowed = ALLOWED_LINK_HOSTS.some(
			(host) =>
				url.hostname === host || url.hostname.endsWith(`.${host}`),
		);
		return url.protocol === "https:" && allowed ? url.href : null;
	} catch {
		return null;
	}
}

// Downloads one feed and keeps, for each article, only its headline, link and time.
// The feed is read as data, never as a page: its text is only ever shown as text.
export async function readFeed(feed: Feed): Promise<Headline[]> {
	const response = await fetch(feed.url, {
		signal: AbortSignal.timeout(TIMEOUT_MS),
		credentials: "omit",
		referrerPolicy: "no-referrer",
	});
	if (!response.ok) throw new Error(`${feed.label}: ${response.status}`);
	const xml = new DOMParser().parseFromString(
		await response.text(),
		"application/xml",
	);
	if (xml.querySelector("parsererror"))
		throw new Error(`${feed.label}: not a feed`);

	return [...xml.querySelectorAll("item")].flatMap((item) => {
		const title = item.querySelector("title")?.textContent?.trim();
		// The item's own <link>, not a namespaced one like <atom:link>, which can be empty.
		const own = [...item.children].find(
			(child) =>
				child.localName === "link" && child.namespaceURI === null,
		);
		const link = safeLink(own?.textContent ?? "");
		if (!title || !link) return [];
		const date = new Date(item.querySelector("pubDate")?.textContent ?? "");
		return [
			{
				title,
				link,
				published: Number.isNaN(date.getTime()) ? null : date,
				feed,
			},
		];
	});
}

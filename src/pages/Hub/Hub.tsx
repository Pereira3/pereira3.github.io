import type { Section } from "@/data/sections";
import { LinkTiles } from "@/components/LinkTiles/LinkTiles";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import styles from "@/pages/Hub/Hub.module.css";

// The page of a section, /apps, /projects or /archive: a tile for each thing in it.
export function Hub({ section }: { section: Section }) {
	return (
		<article>
			<title>{pageTitle(section.title)}</title>

			<h1 className={page.title}>{section.title}</h1>
			<p className={page.lead}>{section.lead}</p>

			{section.tiles.length === 0 ? (
				<p className={page.empty}>Nothing here yet. Check back soon.</p>
			) : (
				<div className={styles.tiles}>
					<LinkTiles tiles={section.tiles} />
				</div>
			)}
		</article>
	);
}

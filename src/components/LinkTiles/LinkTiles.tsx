import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import type { ProjectIcon } from "@/data/projectIcons";
import styles from "@/components/LinkTiles/LinkTiles.module.css";

export type LinkTile = {
	to: string;
	title: string;
	summary?: string; // a line under the title
	icon: ProjectIcon;
};

// A grid of tiles that each open a page: the shortcuts on Home, and the lists of the
// Apps, Projects and Archive pages.
export function LinkTiles({ tiles }: { tiles: LinkTile[] }) {
	return (
		<ul className={styles.tiles}>
			{tiles.map(({ to, title, summary, icon: Icon }) => (
				<li key={to}>
					<Link className={styles.tile} to={to}>
						{typeof Icon === "string" ? (
							// A project's own logo, in the text's color (see ProjectIcon).
							<span
								className={`${styles.icon} ${styles.logo}`}
								style={{ maskImage: `url("${Icon}")` }}
								aria-hidden="true"
							/>
						) : (
							<Icon
								className={styles.icon}
								size={30}
								aria-hidden="true"
							/>
						)}
						<span className={styles.text}>
							<span className={styles.title}>{title}</span>
							{summary && (
								<span className={styles.summary}>
									{summary}
								</span>
							)}
						</span>
						<ArrowRight
							className={styles.arrow}
							size={18}
							aria-hidden="true"
						/>
					</Link>
				</li>
			))}
		</ul>
	);
}

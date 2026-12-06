import { useId } from "react";
import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { AppWindow, ArrowRight, FolderGit2 } from "lucide-react";
import { FaGithub } from "react-icons/fa6";
import { avatarUrl } from "@/data/avatar";
import { profile } from "@/data/profile";
import {
	archiveCategoriesInUse,
	getArchivedProjects,
	integratedProjects,
	ongoingProjects,
} from "@/data/catalog";
import { categoryIcons } from "@/data/categoryIcons";
import { pageTitle } from "@/utils/pageTitle";
import styles from "@/pages/Home/Home.module.css";

type Shortcut = {
	to: string;
	title: string;
	summary: string; // a line under the title
	icon: LucideIcon;
};

// "1 Project", "5 Projects"
function summarize(projects: unknown[]): string {
	return projects.length === 1 ? "1 Project" : `${projects.length} Projects`;
}

// One shortcut per kind of project, built from the catalog, so this page stays up to date
// when projects are added or move. Integrated and ongoing projects have no page of their
// own as a group, so their shortcut opens the first project in the group (the newest,
// as in the sidebar). A group with no projects gets no shortcut.
const shortcuts: Shortcut[] = [
	...(integratedProjects.length > 0
		? [
				{
					to: `/projects/${integratedProjects[0].id}`,
					title: "Integrated projects",
					summary: summarize(integratedProjects),
					icon: AppWindow,
				},
			]
		: []),
	...(ongoingProjects.length > 0
		? [
				{
					to: `/projects/${ongoingProjects[0].id}`,
					title: "Ongoing projects",
					summary: summarize(ongoingProjects),
					icon: FolderGit2,
				},
			]
		: []),
	...archiveCategoriesInUse.map((category) => ({
		to: `/archived/${category.id}`,
		title: category.title,
		summary: summarize(getArchivedProjects(category.id)),
		icon: categoryIcons[category.id],
	})),
];

export function Home() {
	const exploreId = useId();
	const experienceId = useId();
	return (
		<article>
			<title>{pageTitle()}</title>

			{/* The profile picture on the left, the name, introduction and links beside it. */}
			<header className={styles.hero}>
				{avatarUrl && (
					// Decorative: the name is right beside it, in the heading.
					<img
						className={styles.avatar}
						src={avatarUrl}
						alt=""
						width={176}
						height={176}
					/>
				)}
				<div className={styles.heroText}>
					<h1 className={styles.name}>{profile.name}</h1>
					<p className={styles.role}>{profile.role}</p>

					<p className={styles.intro}>{profile.intro}</p>

					<div className={styles.links}>
						<a
							className={styles.iconLink}
							href={profile.githubUrl}
							target="_blank"
							rel="noreferrer"
							aria-label="GitHub (opens in a new tab)"
							title="GitHub"
						>
							<FaGithub size={22} aria-hidden="true" />
						</a>
						<a
							className={`${styles.iconLink} ${styles.textLink}`}
							href={profile.mvgUrl}
							target="_blank"
							rel="noreferrer"
							aria-label="MVG (opens in a new tab)"
							title="MVG"
						>
							<span className={styles.linkText}>MVG</span>
						</a>
					</div>
				</div>
			</header>

			<section className={styles.section} aria-labelledby={experienceId}>
				<h2 className={styles.sectionTitle} id={experienceId}>
					Professional experience
				</h2>
				<p className={styles.experience}>{profile.experience}</p>
			</section>

			<section className={styles.section} aria-labelledby={exploreId}>
				<h2 className={styles.sectionTitle} id={exploreId}>
					Explore
				</h2>
				<ul className={styles.shortcuts}>
					{shortcuts.map(({ to, title, summary, icon: Icon }) => (
						<li key={to}>
							<Link className={styles.shortcut} to={to}>
								<Icon
									className={styles.shortcutIcon}
									size={22}
									aria-hidden="true"
								/>
								<span className={styles.shortcutText}>
									<span className={styles.shortcutTitle}>
										{title}
									</span>
									<span className={styles.shortcutSummary}>
										{summary}
									</span>
								</span>
								<ArrowRight
									className={styles.shortcutArrow}
									size={18}
									aria-hidden="true"
								/>
							</Link>
						</li>
					))}
				</ul>
			</section>
		</article>
	);
}

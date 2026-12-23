import { Suspense } from "react";
import { FaGithub } from "react-icons/fa6";
import type { Project } from "@/data/catalog";
import { repoCommits, siteCommits } from "@/data/commits";
import { integratedProjects } from "@/projects/registry";
import { Hint } from "@/components/Hint/Hint";
import { CommitHistory } from "@/components/CommitHistory/CommitHistory";
import { Loading } from "@/components/Loading/Loading";
import { MadeWithAiBadge } from "@/components/MadeWithAiBadge/MadeWithAiBadge";
import { Tag } from "@/components/Tag/Tag";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import styles from "@/pages/ProjectPage/ProjectPage.module.css";

// What the "?" that opens a project's note is called, for screen readers. The notes
// are about privacy: what the page does with the visitor's data.
const NOTE_LABEL = "About your data on this page";

// The page of an integrated or ongoing project: its title, description and technologies,
// then the project itself when it runs inside the site, the project's latest commits,
// or a "Work in progress" message when there are none, and a link to its code.
export function ProjectPage({ project }: { project: Project }) {
	// The latest commits: this site's own from git, any other ongoing project's from GitHub.
	const history = project.thisSite ? siteCommits : repoCommits[project.id];

	const IntegratedProject =
		project.status === "integrated"
			? integratedProjects[project.id]?.component
			: undefined;

	return (
		<article>
			<title>{pageTitle(project.title)}</title>

			{/* The label sits beside the title, outside the heading, so the heading is just the name. */}
			<div className={styles.header}>
				<h1 className={page.title}>{project.title}</h1>
				{project.madeWithAi && <MadeWithAiBadge />}
				{/* With no description to end with the "?", it sits beside the title. */}
				{project.note && !project.description && (
					<Hint label={NOTE_LABEL}>{project.note}</Hint>
				)}
			</div>
			{project.description && (
				<p className={`${page.lead} ${styles.lead}`}>
					{project.description}
					{project.note && (
						<Hint label={NOTE_LABEL}>{project.note}</Hint>
					)}
				</p>
			)}

			{project.tags.length > 0 && (
				<ul className={styles.tags} aria-label="Built with">
					{project.tags.map((tag) => (
						<li key={tag}>
							<Tag>{tag}</Tag>
						</li>
					))}
				</ul>
			)}

			{/* Its own Suspense keeps the title and description on screen
			    while an integrated project downloads. */}
			{IntegratedProject ? (
				<Suspense fallback={<Loading />}>
					<IntegratedProject />
				</Suspense>
			) : history && project.repoUrl ? (
				<CommitHistory repoUrl={project.repoUrl} history={history} />
			) : (
				<p className={styles.status}>
					Work in progress. Check back soon.
				</p>
			)}

			{project.repoUrl && (
				<a
					className={styles.repo}
					href={project.repoUrl}
					target="_blank"
					rel="noreferrer"
					// Starts with the visible text, so voice control finds it by what it says.
					aria-label={`Project Repo: code for ${project.title} on GitHub (opens in a new tab)`}
				>
					<FaGithub size={20} aria-hidden="true" />
					<span className={page.textLink}>Project Repo</span>
				</a>
			)}
		</article>
	);
}

import { useParams } from "react-router";
import { FaGithub } from "react-icons/fa6";
import { projects } from "@/data/projects";
import { CommitHistory } from "@/components/CommitHistory/CommitHistory";
import { NotFound } from "@/pages/NotFound/NotFound";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import styles from "@/pages/ProjectPage/ProjectPage.module.css";

// The page of an ongoing project: its title and description, then this site's latest
// commits on its own page or a "Work in progress" message, and a link to its code
// when it has one.
export function ProjectPage() {
	const { projectId } = useParams();
	const project = projects.find(
		(p) => p.id === projectId && p.status === "ongoing",
	);

	if (!project) return <NotFound />;

	return (
		<article>
			<title>{pageTitle(project.title)}</title>

			<h1 className={page.title}>{project.title}</h1>
			{project.description && (
				<p className={page.lead}>{project.description}</p>
			)}

			{project.thisSite && project.repoUrl ? (
				<CommitHistory repoUrl={project.repoUrl} />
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

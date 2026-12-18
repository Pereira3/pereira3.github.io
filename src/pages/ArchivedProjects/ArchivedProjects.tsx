import type { ArchiveCategory } from "@/data/archiveCategories";
import { getArchivedProjects } from "@/data/catalog";
import { ProjectCard } from "@/components/ProjectCard/ProjectCard";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import styles from "@/pages/ArchivedProjects/ArchivedProjects.module.css";

// One page for every archive category: /university, /personal, ...
export function ArchivedProjects({ category }: { category: ArchiveCategory }) {
	const projects = getArchivedProjects(category.id);

	return (
		<article>
			<title>{pageTitle(category.title)}</title>

			<h1 className={page.title}>{category.title}</h1>
			<p className={page.lead}>{category.description}</p>

			{projects.length === 0 ? (
				<p className={page.empty}>Nothing here yet. Check back soon.</p>
			) : (
				<ul className={styles.list}>
					{projects.map((project) => (
						<li key={project.id}>
							<ProjectCard project={project} />
						</li>
					))}
				</ul>
			)}
		</article>
	);
}

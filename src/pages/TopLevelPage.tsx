import { Navigate, useParams } from "react-router";
import { archiveCategories } from "@/data/archiveCategories";
import { projectAt } from "@/data/catalog";
import { ArchivedProjects } from "@/pages/ArchivedProjects/ArchivedProjects";
import { sections } from "@/data/sections";
import { Hub } from "@/pages/Hub/Hub";
import { NotFound } from "@/pages/NotFound/NotFound";
import { ProjectPage } from "@/pages/ProjectPage/ProjectPage";
import { isPlainName } from "@/utils/plainName";

// What's at /<name>: a section (/apps), an archive category (/university) or a project
// (/locruss). Their names never clash: catalog.ts gives a project another address if
// its name is taken.
export function TopLevelPage() {
	const { name = "" } = useParams();
	// Addresses are lowercase; one typed with capitals goes to its page.
	const lower = name.toLowerCase();
	// (Only a plain name: an address can hold an encoded "/", which is no page.)
	if (lower !== name)
		return isPlainName(name) ? (
			<Navigate to={`/${lower}`} replace />
		) : (
			<NotFound />
		);
	const section = sections.find((s) => s.id === name);
	if (section) return <Hub section={section} />;
	const category = archiveCategories.find((c) => c.id === name);
	if (category) return <ArchivedProjects category={category} />;
	const project = projectAt(name);
	// A key per project, so moving to another one starts it fresh.
	if (project) return <ProjectPage key={project.slug} project={project} />;
	return <NotFound />;
}

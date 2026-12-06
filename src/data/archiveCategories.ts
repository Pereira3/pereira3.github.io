// The groups shown under "Archived projects". A repo goes in one with the topic
// "archived" plus the category's id as a topic, e.g. "archived" and "university".
// A category only appears in the sidebar once at least one project belongs to it.
// To add one: add its id here, then its entry below and its icon in categoryIcons.ts.
export const ARCHIVE_CATEGORY_IDS = ["university", "personal"] as const;
export type ArchiveCategoryId = (typeof ARCHIVE_CATEGORY_IDS)[number];

type ArchiveCategory = {
	id: ArchiveCategoryId; // used in the URL: #/archived/<id>
	title: string;
	description: string;
};

export const archiveCategories: ArchiveCategory[] = [
	{
		id: "university",
		title: "University projects",
		description:
			"Course work and assignments from university, with links to the code.",
	},
	{
		id: "personal",
		title: "Personal projects",
		description:
			"Finished and paused side projects, with links to the code.",
	},
];

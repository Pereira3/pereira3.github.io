// Personal Notes: each note is a Markdown file in a section's folder in src/notes, e.g.
// src/notes/good-to-know/windows.md. Its first line, "# Title", is its name, and
// everything after it is the note. To add one, add a file to a section's folder.

// The page's sections, in order, by folder. To add one, add its folder and an entry here.
// Each has an icon beside its title (see Notes.tsx).
export const noteSections = [
	{ id: "personal", title: "Personal Notes", icon: "pen" },
	{ id: "good-to-know", title: "Good to Know", icon: "lightbulb" },
	{ id: "websites", title: "Interesting Websites", icon: "globe" },
] as const;

export type NoteSectionId = (typeof noteSections)[number]["id"];

export type Note = {
	id: string; // the file's name without .md, also its address: /notes/<id>
	section: NoteSectionId;
	title: string;
	body: string; // the Markdown after the title
};

const files = import.meta.glob<string>("../notes/*/*.md", {
	query: "?raw",
	import: "default",
	eager: true,
});

const isSection = (folder: string): folder is NoteSectionId =>
	noteSections.some((section) => section.id === folder);

// "../notes/good-to-know/windows.md" -> a note, or null when its folder isn't a section.
function readNote(path: string, text: string): Note | null {
	const [folder, file] = path.split("/").slice(-2);
	if (!isSection(folder)) return null;
	const id = file.slice(0, -".md".length);
	const lines = text.replace(/\r\n?/g, "\n").trim().split("\n");
	const heading = /^#\s+(.+)$/.exec(lines[0] ?? "");
	return heading
		? {
				id,
				section: folder,
				title: heading[1].trim(),
				body: lines.slice(1).join("\n").trim(),
			}
		: {
				id,
				section: folder,
				title: id.replace(/[-_]+/g, " "),
				body: lines.join("\n"),
			};
}

// Sorted by title within each section.
export const notes: Note[] = Object.entries(files)
	.map(([path, text]) => readNote(path, text))
	.filter((note) => note !== null)
	.sort((a, b) => a.title.localeCompare(b.title));

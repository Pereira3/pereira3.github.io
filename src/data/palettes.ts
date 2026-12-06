// The color themes visitors can pick from, in the order the picker lists them.
// Their colors are in src/styles/palettes.css (Gray's are the defaults in index.css).
// To remove one: delete it here and its block in palettes.css. A visitor who had picked
// it simply gets Gray, the default.
export const palettes = [
	{ id: "gray", name: "Gray" },
	{ id: "black", name: "Black" },
	{ id: "blue", name: "Blue" },
	{ id: "green", name: "Green" },
	{ id: "teal", name: "Teal" },
	{ id: "purple", name: "Purple" },
	{ id: "rose", name: "Rose" },
	{ id: "amber", name: "Amber" },
] as const;

export type PaletteId = (typeof palettes)[number]["id"];

export const DEFAULT_PALETTE: PaletteId = "gray";

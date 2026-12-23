// The building blocks every Spotify Stats view is made of. Import them from here:
//   import { BarChart, Section, StatCards } from "@/projects/SpotifyStats/widgets";
// Each file's own comments say what its props are. They all follow the color theme,
// fit any width from a phone up, and give charts a text version ("Show as table").
export { BarChart } from "@/projects/SpotifyStats/widgets/BarChart";
export type {
	BarSeries,
	BarUnit,
} from "@/projects/SpotifyStats/widgets/BarChart";
export { CalendarHeatmap } from "@/projects/SpotifyStats/widgets/CalendarHeatmap";
export { Check } from "@/projects/SpotifyStats/widgets/Check";
export { DataTable } from "@/projects/SpotifyStats/widgets/DataTable";
export type { Column } from "@/projects/SpotifyStats/widgets/DataTable";
export { Heatmap } from "@/projects/SpotifyStats/widgets/Heatmap";
export { RankedList } from "@/projects/SpotifyStats/widgets/RankedList";
export type { RankedRow } from "@/projects/SpotifyStats/widgets/RankedList";
export { SearchBox } from "@/projects/SpotifyStats/widgets/SearchBox";
export {
	Columns,
	Note,
	Section,
} from "@/projects/SpotifyStats/widgets/Section";
export { Segmented } from "@/projects/SpotifyStats/widgets/Segmented";
export { ShareBar } from "@/projects/SpotifyStats/widgets/ShareBar";
export { StatCards } from "@/projects/SpotifyStats/widgets/StatCards";
export type { Stat } from "@/projects/SpotifyStats/widgets/StatCards";

import { useState } from "react";
import { num } from "@/projects/SpotifyStats/format";
import type { ViewQuery } from "@/projects/SpotifyStats/views/props";
import { Segmented } from "@/projects/SpotifyStats/widgets";

// The engine's own default for ReportFilter.limit.
const DEFAULT_LIMIT = 100;

const LIMITS = [100, 500, 1000].map((limit) => ({
	id: String(limit),
	label: num(limit),
}));

type ListLimitProps = {
	query: ViewQuery;
	setQuery: (changes: Partial<ViewQuery>) => void;
	// List.total of each list the choice applies to.
	totals: number[];
};

// Lets the visitor load longer lists. The engine sends the first 100 rows of each
// ranked list unless asked for more, so without this the rest could never be seen.
// Hidden while every list already fits in the default, where it would change nothing.
// Once shown it stays for as long as the view does: choosing "100" where the lists are
// short would otherwise remove it from under the keyboard, and focus with it.
export function ListLimit({ query, setQuery, totals }: ListLimitProps) {
	const limit = query.limit ?? DEFAULT_LIMIT;
	const useful =
		limit !== DEFAULT_LIMIT || Math.max(0, ...totals) > DEFAULT_LIMIT;
	const [shown, setShown] = useState(useful);
	if (useful && !shown) setShown(true);
	if (!useful && !shown) return null;
	return (
		<Segmented
			label="Rows loaded"
			options={LIMITS}
			value={String(limit)}
			onChange={(id) => setQuery({ limit: Number(id) })}
		/>
	);
}

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type SearchBoxProps = {
	// What it searches, e.g. "Search artists": the box's name and its hint.
	label: string;
	// The search as the report last used it (query.artistSearch, say).
	value: string;
	// Called a moment after the typing stops, not on every key, so the engine isn't
	// asked for a new report per letter.
	onChange: (text: string) => void;
};

// How long the typing must pause before the search is sent.
const PAUSE_MS = 250;

// A search box for narrowing a list. It shows each key at once but reports the text
// only after a short pause.
export function SearchBox({ label, value, onChange }: SearchBoxProps) {
	const [text, setText] = useState(value);
	const timer = useRef<number | undefined>(undefined);
	// Nothing is sent after the box is gone.
	useEffect(() => () => window.clearTimeout(timer.current), []);

	function type(next: string) {
		setText(next);
		window.clearTimeout(timer.current);
		timer.current = window.setTimeout(() => onChange(next), PAUSE_MS);
	}

	return (
		<label className={styles.search}>
			<Search size={16} aria-hidden="true" />
			<input
				type="search"
				aria-label={label}
				placeholder={label}
				value={text}
				onChange={(event) => type(event.target.value)}
				// Export text is only ever compared, but nothing here should be
				// remembered or corrected by the browser either.
				autoComplete="off"
				spellCheck={false}
			/>
		</label>
	);
}

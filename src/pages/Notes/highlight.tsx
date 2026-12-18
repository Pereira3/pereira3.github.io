import type { ReactNode } from "react";

// For searching: lowercase and without accents, so "facil" finds "fácil".
export function plain(text: string): string {
	return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// The text with every searched word marked, found the way the search finds it (any
// case, with or without accents). Words are already plain (see plain above).
export function highlight(text: string, words: string[]): ReactNode {
	if (words.length === 0) return text;
	// The plain text, and for each of its characters where it starts in the original:
	// taking accents off can change a text's length.
	let simple = "";
	const starts: number[] = [];
	for (let i = 0; i < text.length; i++) {
		const piece = plain(text[i]);
		for (let j = 0; j < piece.length; j++) starts.push(i);
		simple += piece;
	}
	starts.push(text.length);

	// Every place a word appears, with overlapping ones joined.
	const found: [number, number][] = [];
	for (const word of words) {
		for (
			let at = simple.indexOf(word);
			at !== -1;
			at = simple.indexOf(word, at + 1)
		)
			found.push([starts[at], starts[at + word.length]]);
	}
	if (found.length === 0) return text;
	found.sort((a, b) => a[0] - b[0]);
	const joined: [number, number][] = [];
	for (const [from, to] of found) {
		const last = joined.at(-1);
		if (last && from <= last[1]) last[1] = Math.max(last[1], to);
		else joined.push([from, to]);
	}

	const parts: ReactNode[] = [];
	let done = 0;
	for (const [from, to] of joined) {
		if (from > done) parts.push(text.slice(done, from));
		parts.push(<mark key={from}>{text.slice(from, to)}</mark>);
		done = to;
	}
	if (done < text.length) parts.push(text.slice(done));
	return parts;
}

import { Fragment, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { highlight } from "@/pages/Notes/highlight";
import styles from "@/pages/Notes/Notes.module.css";

// A small Markdown reader for the notes: headings (##, ###), paragraphs, lists (- or
// 1.), quotes (>), code blocks (```), and inline `code`, **bold**, *italic*,
// [links](https://...) and bare https://... addresses. ## headings start segments (see
// readSegments). One blank line separates blocks;
// each extra blank line adds a line's worth of space. Everything becomes React elements, never HTML, so nothing in a
// note can run as code. Links open only if they're https.

type Block =
	| { kind: "heading"; level: 3 | 4; text: string }
	| { kind: "paragraph"; text: string }
	| { kind: "list"; ordered: boolean; items: string[] }
	| { kind: "quote"; text: string }
	| { kind: "code"; text: string }
	| { kind: "space" };

const LIST_ITEM = /^\s*(?:[-*]|\d+\.)\s+/;

function startsBlock(line: string): boolean {
	return (
		line.trim() === "" ||
		line.startsWith("```") ||
		line.startsWith("#") ||
		line.startsWith(">") ||
		LIST_ITEM.test(line)
	);
}

function readBlocks(source: string): Block[] {
	const lines = source.split("\n");
	const blocks: Block[] = [];
	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		if (line.trim() === "") {
			let blank = 0;
			while (i < lines.length && lines[i].trim() === "") {
				blank++;
				i++;
			}
			// Not at the very start or end of the note, where space means nothing.
			if (blocks.length > 0 && i < lines.length)
				for (let extra = 1; extra < blank; extra++)
					blocks.push({ kind: "space" });
		} else if (line.startsWith("```")) {
			const code: string[] = [];
			i++;
			while (i < lines.length && !lines[i].startsWith("```"))
				code.push(lines[i++]);
			i++; // the closing ```
			blocks.push({ kind: "code", text: code.join("\n") });
		} else if (/^#{1,6}\s/.test(line)) {
			const hashes = line.indexOf(" ");
			blocks.push({
				kind: "heading",
				level: hashes <= 2 ? 3 : 4, // the note's title is the only bigger one
				text: line.slice(hashes + 1).trim(),
			});
			i++;
		} else if (line.startsWith(">")) {
			const quote: string[] = [];
			while (i < lines.length && lines[i].startsWith(">"))
				quote.push(lines[i++].replace(/^>\s?/, ""));
			blocks.push({ kind: "quote", text: quote.join("\n") });
		} else if (LIST_ITEM.test(line)) {
			const ordered = /^\s*\d+\./.test(line);
			const items: string[] = [];
			while (i < lines.length && LIST_ITEM.test(lines[i]))
				items.push(lines[i++].replace(LIST_ITEM, ""));
			blocks.push({ kind: "list", ordered, items });
		} else {
			const paragraph: string[] = [];
			do paragraph.push(lines[i++]);
			while (i < lines.length && !startsBlock(lines[i]));
			blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
		}
	}
	return blocks;
}

// A bare address ends before a space, or before punctuation that ends the sentence.
const INLINE =
	/`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/g;

function safeHref(url: string): string | null {
	try {
		return new URL(url).protocol === "https:" ? url : null;
	} catch {
		return null;
	}
}

// `words`: what's being searched, marked wherever it appears (see highlight.tsx).
function inline(text: string, words: string[]): ReactNode[] {
	const mark = (piece: string) => highlight(piece, words);
	const parts: ReactNode[] = [];
	let last = 0;
	for (const match of text.matchAll(INLINE)) {
		if (match.index > last) parts.push(mark(text.slice(last, match.index)));
		const [, code, bold, italic, linkLabel, linkUrl, address] = match;
		const label = linkLabel ?? address;
		const url = linkUrl ?? address;
		const key = match.index;
		if (code !== undefined) parts.push(<code key={key}>{mark(code)}</code>);
		else if (bold !== undefined)
			parts.push(<strong key={key}>{mark(bold)}</strong>);
		else if (italic !== undefined)
			parts.push(<em key={key}>{mark(italic)}</em>);
		else {
			const href = safeHref(url);
			parts.push(
				href ? (
					<a key={key} href={href} target="_blank" rel="noreferrer">
						{mark(label)}
					</a>
				) : (
					mark(label)
				),
			);
		}
		last = match.index + match[0].length;
	}
	if (last < text.length) parts.push(mark(text.slice(last)));
	return parts;
}

// A note in segments: each ## heading starts one, a bordered box titled by the heading,
// holding everything up to the next ## heading. What comes before the first one stays
// above them. Extra blank lines at the end of a segment go after its box, to set the
// next segment further apart, rather than leaving empty space inside it.
type Segment = { heading: Block | null; blocks: Block[]; spaceAfter: number };

function readSegments(blocks: Block[]): Segment[] {
	const segments: Segment[] = [{ heading: null, blocks: [], spaceAfter: 0 }];
	for (const block of blocks) {
		if (block.kind === "heading" && block.level === 3)
			segments.push({ heading: block, blocks: [], spaceAfter: 0 });
		else segments.at(-1)!.blocks.push(block);
	}
	for (const segment of segments) {
		while (segment.blocks[0]?.kind === "space") segment.blocks.shift();
		while (segment.blocks.at(-1)?.kind === "space") {
			segment.blocks.pop();
			segment.spaceAfter++;
		}
	}
	return segments.filter(
		(segment) => segment.heading || segment.blocks.length > 0,
	);
}

// A code block with a Copy button in its corner, to paste a command in one click.
function CodeBlock({ text, children }: { text: string; children: ReactNode }) {
	const [copied, setCopied] = useState<boolean | null>(null); // null: not yet
	const firstLine = text.split("\n")[0];
	const preRef = useRef<HTMLPreElement>(null);
	const [scrolls, setScrolls] = useState(false); // wider than its box

	// A block that scrolls sideways can be focused, so it can be scrolled with the
	// arrow keys too. Checked again whenever its width changes.
	useEffect(() => {
		const pre = preRef.current;
		if (!pre) return;
		const check = () => setScrolls(pre.scrollWidth > pre.clientWidth);
		check();
		const observer = new ResizeObserver(check);
		observer.observe(pre);
		return () => observer.disconnect();
	}, []);

	// "Copied" shows for a moment, then the button goes back to Copy.
	useEffect(() => {
		if (copied === null) return;
		const reset = window.setTimeout(() => setCopied(null), 1600);
		return () => window.clearTimeout(reset);
	}, [copied]);

	return (
		// A one-line block centers its button; a longer one keeps it in the top corner.
		<div className={styles.code} data-one-line={!text.includes("\n")}>
			<pre
				ref={preRef}
				role={scrolls ? "region" : undefined}
				tabIndex={scrolls ? 0 : undefined}
				aria-label={scrolls ? `Code: ${firstLine}` : undefined}
			>
				<code>{children}</code>
			</pre>
			<button
				type="button"
				className={styles.copy}
				// Copying needs a secure page (https or localhost); elsewhere there's no
				// clipboard, and the button says it couldn't copy.
				onClick={() =>
					(
						navigator.clipboard?.writeText(text) ??
						Promise.reject(new Error("No clipboard"))
					).then(
						() => setCopied(true),
						() => setCopied(false),
					)
				}
			>
				{copied ? (
					<Check size={14} aria-hidden="true" />
				) : (
					<Copy size={14} aria-hidden="true" />
				)}
				<span aria-live="polite">
					{copied === null
						? "Copy"
						: copied
							? "Copied"
							: "Couldn't copy"}
					{/* Says what it copies, as a note can have several. */}
					{copied === null && (
						<span className="visually-hidden">
							{` the code: ${firstLine}`}
						</span>
					)}
				</span>
			</button>
		</div>
	);
}

export function Markdown({
	source,
	words = [],
}: {
	source: string;
	words?: string[];
}) {
	function show(block: Block, i: number) {
		switch (block.kind) {
			case "heading":
				return block.level === 3 ? (
					<h3 key={i}>{inline(block.text, words)}</h3>
				) : (
					<h4 key={i}>{inline(block.text, words)}</h4>
				);
			case "space":
				return <div key={i} className={styles.space} />;
			case "paragraph":
				return <p key={i}>{inline(block.text, words)}</p>;
			case "quote":
				return (
					<blockquote key={i}>{inline(block.text, words)}</blockquote>
				);
			case "code":
				return (
					<CodeBlock key={i} text={block.text}>
						{highlight(block.text, words)}
					</CodeBlock>
				);
			case "list": {
				const List = block.ordered ? "ol" : "ul";
				return (
					<List key={i}>
						{block.items.map((item, j) => (
							<li key={j}>{inline(item, words)}</li>
						))}
					</List>
				);
			}
		}
	}

	return (
		<div className={styles.body}>
			{readSegments(readBlocks(source)).map((segment, i) => (
				<Fragment key={i}>
					{segment.heading ? (
						<section className={styles.segment}>
							{show(segment.heading, 0)}
							{segment.blocks.map((block, j) =>
								show(block, j + 1),
							)}
						</section>
					) : (
						segment.blocks.map((block, j) => show(block, j))
					)}
					{Array.from({ length: segment.spaceAfter }, (_, j) => (
						<div key={`space-${j}`} className={styles.space} />
					))}
				</Fragment>
			))}
		</div>
	);
}

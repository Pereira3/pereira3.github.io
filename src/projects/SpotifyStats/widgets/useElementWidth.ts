import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

// An element's width in pixels, kept up to date as the page is resized, so a chart can
// be drawn to the exact space it has. 0 until the element is on the page.
export function useElementWidth<Element extends HTMLElement>(): [
	RefObject<Element | null>,
	number,
] {
	const ref = useRef<Element>(null);
	const [width, setWidth] = useState(0);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const observer = new ResizeObserver(([entry]) =>
			setWidth(Math.floor(entry.contentRect.width)),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return [ref, width];
}

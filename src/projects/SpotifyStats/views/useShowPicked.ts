import { useEffect, useRef } from "react";

// A picked row's detail (an artist's years, a playlist's tracks) is drawn below a list
// that can be long, so a pick could seem to do nothing. This brings the detail into
// view once it arrives.
//
// `picked` identifies the detail on screen (undefined when there is none). Call
// `expect()` when the visitor picks a row: only then does the page move, never when a
// view is merely reopened with something already picked or the period changes.
export function useShowPicked<Element extends HTMLElement>(
	picked: string | number | undefined,
) {
	const ref = useRef<Element>(null);
	const expected = useRef(false);

	useEffect(() => {
		if (!expected.current || picked === undefined) return;
		expected.current = false;
		ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
	}, [picked]);

	const expect = (wanted: boolean) => {
		expected.current = wanted;
	};
	return [ref, expect] as const;
}

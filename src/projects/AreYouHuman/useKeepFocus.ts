import { useEffect, useRef } from "react";

// For a check whose buttons are replaced each round (new keys, so nothing carries over):
// the focused button goes with them, and keyboard focus would fall back to the start
// of the page. If focus was in the group when `round` changes, it moves to the group's
// first button or slider that can be used. Returns the ref for the group's element.
export function useKeepFocus<Group extends HTMLElement>(round: unknown) {
	const group = useRef<Group>(null);
	// Whether focus is in the group. A button removed with focus doesn't count as leaving
	// (there's nowhere it went), only moving focus somewhere else does.
	const inside = useRef(false);

	useEffect(() => {
		const element = group.current;
		if (!element) return;
		const enter = () => (inside.current = true);
		const leave = (event: FocusEvent) => {
			const to = event.relatedTarget as Node | null;
			if (to && !element.contains(to)) inside.current = false;
		};
		element.addEventListener("focusin", enter);
		element.addEventListener("focusout", leave);
		return () => {
			element.removeEventListener("focusin", enter);
			element.removeEventListener("focusout", leave);
		};
	}, []);

	useEffect(() => {
		const element = group.current;
		if (
			!element ||
			!inside.current ||
			element.contains(document.activeElement)
		)
			return;
		element
			.querySelector<HTMLElement>("button:enabled, input:enabled")
			?.focus();
	}, [round]);

	return group;
}

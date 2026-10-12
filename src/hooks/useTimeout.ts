import { useEffect, useEffectEvent } from "react";

// Calls `callback` once, `ms` milliseconds after the timer starts.
//
// callback: what to do when the time is up. It's often a new function on every render
//   (an inline arrow, or one declared in the component), so it's wrapped in
//   useEffectEvent: the timer always calls the latest version, with the latest state,
//   but a new version doesn't restart the timer. Without that, every re-render would
//   set the timer back to zero.
// ms: when to call it. null means no timer, so a condition can turn it on and off:
//   useTimeout(() => setWelcoming(false), welcoming ? FALLBACK_MS : null).
//
// The timer starts when `ms` stops being null, starts over when `ms` changes, and is
// cancelled when `ms` goes back to null or the component goes away, so it never fires
// for something no longer on screen. Nothing else stops it: if none of that happens in
// time, the callback runs.
export function useTimeout(callback: () => void, ms: number | null) {
	const onTimeout = useEffectEvent(callback);

	useEffect(() => {
		if (ms === null) return;
		const timer = window.setTimeout(onTimeout, ms);
		// Runs before the effect runs again (ms changed) and when the component goes
		// away: the old timer is cancelled before it can fire.
		return () => window.clearTimeout(timer);
	}, [ms]);
}

import { useEffect, useId, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import styles from "@/components/Hint/Hint.module.css";

// A "?" at the end of a line of text, with a longer remark that shows while the
// pointer is over it or the keyboard is on it. A tap shows it too, since a touch
// screen has no hover, and Escape or a tap anywhere else hides it.
//
// The remark opens under the whole paragraph, not under the "?", so it can't run off
// the side of a narrow screen: the paragraph it sits in needs `position: relative`.
export function Hint({ label, children }: { label: string; children: string }) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const hint = useRef<HTMLSpanElement>(null);

	// On a touch screen the "?" may never take focus, so nothing would tell it the
	// visitor has moved on: a press outside it closes the remark.
	useEffect(() => {
		if (!open) return;
		const onPress = (event: PointerEvent) => {
			if (!hint.current?.contains(event.target as Node)) setOpen(false);
		};
		document.addEventListener("pointerdown", onPress);
		return () => document.removeEventListener("pointerdown", onPress);
	}, [open]);

	return (
		<span
			ref={hint}
			className={styles.hint}
			onMouseEnter={() => setOpen(true)}
			onMouseLeave={() => setOpen(false)}
		>
			<button
				type="button"
				className={styles.button}
				aria-label={label}
				// Read out after the label by screen readers, shown or not.
				aria-describedby={id}
				onFocus={() => setOpen(true)}
				onBlur={() => setOpen(false)}
				onClick={() => setOpen(true)}
				onKeyDown={(event) => {
					if (event.key === "Escape") setOpen(false);
				}}
			>
				<CircleHelp size="1em" aria-hidden="true" />
			</button>
			<span
				id={id}
				role="tooltip"
				className={open ? styles.remark : styles.remarkHidden}
			>
				{children}
			</span>
		</span>
	);
}

import type { ReactNode, Ref } from "react";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type SectionProps = {
	title: string;
	// A line under the title explaining what's counted.
	note?: string;
	// Controls shown beside the title, such as a Segmented or a SearchBox.
	controls?: ReactNode;
	children: ReactNode;
	// Reaches the section's element, to scroll it into view.
	ref?: Ref<HTMLElement>;
};

// One titled part of a view: a chart or a table with its heading.
export function Section({
	title,
	note,
	controls,
	children,
	ref,
}: SectionProps) {
	return (
		<section ref={ref} className={styles.section}>
			<div className={styles.sectionHead}>
				<h3 className={styles.sectionTitle}>{title}</h3>
				{controls}
			</div>
			{note && <p className={styles.note}>{note}</p>}
			{children}
		</section>
	);
}

// Sections side by side where there's room, one under the other on a phone.
export function Columns({ children }: { children: ReactNode }) {
	return <div className={styles.columns}>{children}</div>;
}

// A muted line of explanation, or what to say when there's nothing to show.
export function Note({ children }: { children: ReactNode }) {
	return <p className={styles.note}>{children}</p>;
}

import styles from "@/components/TickGroup/TickGroup.module.css";

type TickGroupProps = {
	// With a title, the ticks sit in an outlined panel headed by it (News). Without one,
	// they're just the ticks, named by label for screen readers (Personal Notes).
	title?: string;
	label?: string;
	options: readonly { id: string; label: string }[];
	isTicked: (id: string) => boolean;
	onToggle: (id: string) => void;
};

// Tick boxes shaped like pills, filled while ticked. Used to pick News sources and
// Personal Notes sections.
export function TickGroup({
	title,
	label,
	options,
	isTicked,
	onToggle,
}: TickGroupProps) {
	const ticks = (
		<div className={styles.ticks}>
			{options.map((option) => (
				<label key={option.id} className={styles.tick}>
					<input
						type="checkbox"
						checked={isTicked(option.id)}
						onChange={() => onToggle(option.id)}
					/>
					{option.label}
				</label>
			))}
		</div>
	);

	return title ? (
		<fieldset className={styles.group}>
			<legend className={styles.title}>{title}</legend>
			{ticks}
		</fieldset>
	) : (
		<fieldset className={styles.bare} aria-label={label}>
			{ticks}
		</fieldset>
	);
}

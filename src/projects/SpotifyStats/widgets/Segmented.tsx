import { useId } from "react";
import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type SegmentedProps<Id extends string> = {
	// What is being chosen, shown before the choices, e.g. "Group by".
	label: string;
	options: readonly { id: Id; label: string }[];
	value: Id;
	onChange: (id: Id) => void;
};

// A few choices side by side where exactly one is on, like Day / Week / Month / Year or
// Time / Plays. Real radio buttons drawn as pills, so the arrow keys move between them.
export function Segmented<Id extends string>({
	label,
	options,
	value,
	onChange,
}: SegmentedProps<Id>) {
	const name = useId();
	return (
		<fieldset className={styles.segmented}>
			<legend>{label}</legend>
			<div className={styles.segments}>
				{options.map((option) => (
					<label key={option.id} className={styles.segment}>
						<input
							type="radio"
							className="visually-hidden"
							name={name}
							checked={option.id === value}
							onChange={() => onChange(option.id)}
						/>
						{option.label}
					</label>
				))}
			</div>
		</fieldset>
	);
}

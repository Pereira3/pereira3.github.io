import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type CheckProps = {
	label: string;
	checked: boolean;
	// Can't be ticked for now (a choice that is full, say); it stays readable.
	disabled?: boolean;
	onChange: (checked: boolean) => void;
};

// A tick box with its label, for a yes-or-no choice such as "Southern hemisphere".
export function Check({ label, checked, disabled, onChange }: CheckProps) {
	return (
		<label className={styles.check}>
			<input
				type="checkbox"
				checked={checked}
				disabled={disabled}
				onChange={(event) => onChange(event.target.checked)}
			/>
			{label}
		</label>
	);
}

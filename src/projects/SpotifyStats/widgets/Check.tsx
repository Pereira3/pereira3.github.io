import styles from "@/projects/SpotifyStats/widgets/widgets.module.css";

type CheckProps = {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
};

// A tick box with its label, for a yes-or-no choice such as "Southern hemisphere".
export function Check({ label, checked, onChange }: CheckProps) {
	return (
		<label className={styles.check}>
			<input
				type="checkbox"
				checked={checked}
				onChange={(event) => onChange(event.target.checked)}
			/>
			{label}
		</label>
	);
}

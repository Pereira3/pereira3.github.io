import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
	PASSWORD_MIN,
	USERNAME_MAX,
	createAccount,
	signIn,
	usernameProblem,
	usernameTaken,
} from "@/projects/AreYouHuman/leaderboardApi";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/Leaderboard.module.css";

type AccountFormProps = {
	// Runs once the visitor is signed in, with their username, e.g. to save a score.
	// An error it throws shows under the form.
	onSignedIn: (name: string) => Promise<void> | void;
	// Added to the button's label, e.g. " and save".
	andThen?: string;
};

const WRONG = "Wrong username or password.";

// One form for both: a username and a password. An existing account signs in; a new
// username asks first, in a dialog, before the account is created. A wrong password
// doesn't say which of the two was wrong, though offering to create the account does
// show a username is free (a trade-off for one form; the leaderboard's names are public). Used on the account page and on Are You
// Human?'s final screen, where it saves the score straight after.
export function AccountForm({ onSignedIn, andThen = "" }: AccountFormProps) {
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [confirming, setConfirming] = useState(false); // the "create it?" dialog
	const dialogRef = useRef<HTMLDialogElement>(null);
	const id = useId();

	// The dialog is a native modal: it keeps focus inside and closes with Escape.
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (confirming && !dialog.open) dialog.showModal();
		if (!confirming && dialog.open) dialog.close();
	}, [confirming]);

	// Runs `task`, showing its error (if any) under the form.
	async function attempt(task: () => Promise<void>) {
		setBusy(true);
		setProblem(null);
		try {
			await task();
		} catch (error) {
			setProblem(
				error instanceof Error
					? error.message
					: "Something went wrong.",
			);
		} finally {
			setBusy(false);
		}
	}

	function submit(event: FormEvent) {
		event.preventDefault();
		void attempt(async () => {
			try {
				const name = await signIn(username, password);
				setPassword("");
				await onSignedIn(name);
				return;
			} catch (error) {
				if (!(error instanceof Error) || error.message !== WRONG)
					throw error;
			}
			// The sign-in failed: an existing account means a wrong password, said
			// without naming which field; a new username offers to create the account.
			if (await usernameTaken(username)) throw new Error(WRONG);
			const found = usernameProblem(username);
			if (found) throw new Error(found);
			if (password.length < PASSWORD_MIN)
				throw new Error(
					`That username is free. To create it, use a password of at least ${PASSWORD_MIN} characters.`,
				);
			setConfirming(true);
		});
	}

	function create() {
		setConfirming(false);
		void attempt(async () => {
			const name = await createAccount(username, password);
			setPassword("");
			await onSignedIn(name);
		});
	}

	return (
		<form className={styles.panel} onSubmit={submit}>
			<label className={styles.label} htmlFor={`${id}-name`}>
				Username
			</label>
			<input
				id={`${id}-name`}
				className={styles.input}
				value={username}
				maxLength={USERNAME_MAX}
				autoComplete="username"
				required
				onChange={(event) => setUsername(event.target.value)}
			/>
			<label className={styles.label} htmlFor={`${id}-password`}>
				Password
			</label>
			<input
				id={`${id}-password`}
				className={styles.input}
				type="password"
				value={password}
				autoComplete="current-password"
				required
				onChange={(event) => setPassword(event.target.value)}
			/>
			<button type="submit" className={shared.primary} disabled={busy}>
				{busy ? "One moment…" : `Continue${andThen}`}
			</button>
			{problem ? (
				<p className={styles.problem} role="alert">
					{problem}
				</p>
			) : (
				<p className={styles.hint}>
					Signs you in, or offers to create the account if the
					username is new. There's no email, so keep your password
					somewhere safe.
				</p>
			)}

			<dialog
				ref={dialogRef}
				className={styles.dialog}
				aria-labelledby={`${id}-confirm`}
				onClose={() => setConfirming(false)}
			>
				<h2 className={styles.dialogTitle} id={`${id}-confirm`}>
					Create a new account?
				</h2>
				<p>
					There's no account called <strong>{username.trim()}</strong>{" "}
					yet. Create it with this password?
				</p>
				<p className={styles.hint}>
					A forgotten password can't be recovered: keep it somewhere
					safe.
				</p>
				<div className={styles.dialogButtons}>
					<button
						type="button"
						className={shared.secondary}
						onClick={() => setConfirming(false)}
					>
						Go back
					</button>
					<button
						type="button"
						className={shared.primary}
						onClick={create}
					>
						Create account{andThen}
					</button>
				</div>
			</dialog>
		</form>
	);
}

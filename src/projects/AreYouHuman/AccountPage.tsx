import { useEffect, useState } from "react";
import { Link } from "react-router";
import { LogOut, Trash2, UserRound } from "lucide-react";
import { AccountForm } from "@/projects/AreYouHuman/AccountForm";
import {
	currentPlayer,
	deleteAccount,
	onAccountChange,
	signOut,
} from "@/projects/AreYouHuman/leaderboardApi";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/Leaderboard.module.css";
import actions from "@/projects/AreYouHuman/AccountPage.module.css";

// The leaderboard account page: create an account or sign in, or, when signed in,
// sign out or delete the account. Scores are saved from Are You Human?'s final screen.
export function AccountPage() {
	const [player, setPlayer] = useState<string | null | "loading">("loading");

	// Follows signing in and out from anywhere on the page.
	useEffect(() => {
		const refresh = () =>
			currentPlayer().then(setPlayer, () => setPlayer(null));
		void refresh();
		return onAccountChange(() => void refresh());
	}, []);

	return (
		<article>
			<title>{pageTitle("Account")}</title>

			<h1 className={page.title}>Account</h1>
			<p className={page.lead}>
				Your account for the{" "}
				<Link className={page.textLink} to="/projects/are-you-human">
					Are You Human?
				</Link>{" "}
				leaderboard. Only a username and a password, no email.
			</p>

			<div className={shared.stage}>
				<section className={shared.card} aria-label="Account">
					<UserRound
						className={shared.stepIcon}
						size={40}
						aria-hidden="true"
					/>
					{player === "loading" ? (
						<p className={styles.note} role="status">
							One moment…
						</p>
					) : player ? (
						<div className={styles.panel}>
							<p>
								Signed in as <strong>{player}</strong>
							</p>
							<AccountActions />
							<p className={styles.hint}>
								Save a score from the final screen of{" "}
								<Link to="/projects/are-you-human">
									Are You Human?
								</Link>
							</p>
						</div>
					) : (
						<AccountForm onSignedIn={setPlayer} />
					)}
				</section>
			</div>
		</article>
	);
}

// Sign out and Delete my account, for a signed-in player. Deleting asks for a second
// click first.
function AccountActions() {
	const [busy, setBusy] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);

	async function run(task: () => Promise<void>) {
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
			setBusy(false);
		}
	}

	return (
		<>
			<div className={actions.actions}>
				<button
					type="button"
					className={actions.action}
					disabled={busy}
					onClick={() => run(signOut)}
				>
					<LogOut size={15} aria-hidden="true" />
					Sign out
				</button>
				<button
					type="button"
					className={`${actions.action} ${actions.danger}`}
					disabled={busy}
					onClick={() =>
						confirmDelete
							? run(deleteAccount)
							: setConfirmDelete(true)
					}
				>
					<Trash2 size={15} aria-hidden="true" />
					{confirmDelete
						? "Click again to delete everything"
						: "Delete my account"}
				</button>
			</div>
			{confirmDelete && !problem && (
				<p className={actions.warning} role="status">
					Your account and all your scores will be removed for good.
				</p>
			)}
			{problem && (
				<p className={actions.warning} role="alert">
					{problem}
				</p>
			)}
		</>
	);
}

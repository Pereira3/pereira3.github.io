import { useState } from "react";
import { Coins, Shovel } from "lucide-react";
import { useTimeout } from "@/hooks/useTimeout";
import type { StepProps } from "@/projects/AreYouHuman/steps";
import { randomInt, shuffle } from "@/projects/AreYouHuman/random";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/TreasureStep.module.css";
import { useKeepFocus } from "@/projects/AreYouHuman/useKeepFocus";

const CHESTS = 12;
const BURIED = 2; // about 15% of the chests start under the ground
const DIGS = 3; // clicks it takes to dig a buried chest out
const ROUNDS = 2;
const FOUND_MS = 1100; // how long the coin shows before the next round or the end

type Chest = {
	digsLeft: number; // 0 once it's above ground
	open: boolean;
};

type Round = {
	chests: Chest[];
	coin: number; // the chest the coin is in
};

function makeRound(): Round {
	const buried = new Set(shuffle([...Array(CHESTS).keys()]).slice(0, BURIED));
	return {
		chests: Array.from({ length: CHESTS }, (_, i) => ({
			digsLeft: buried.has(i) ? DIGS : 0,
			open: false,
		})),
		coin: randomInt(0, CHESTS - 1),
	};
}

// A drawn treasure chest: a lid on a box with a lock, or opened, with the lid
// tipped back.
function ChestPicture({ open }: { open: boolean }) {
	return (
		<svg className={styles.picture} viewBox="0 0 64 56" aria-hidden="true">
			<rect
				x="6"
				y="24"
				width="52"
				height="28"
				rx="3"
				className={styles.wood}
			/>
			<rect x="6" y="32" width="52" height="4" className={styles.band} />
			{open ? (
				<path d="M8 24 L14 6 H50 L56 24 Z" className={styles.lidOpen} />
			) : (
				<>
					<path
						d="M6 24 V16 Q6 6 16 6 H48 Q58 6 58 16 V24 Z"
						className={styles.wood}
					/>
					<rect
						x="27"
						y="20"
						width="10"
						height="12"
						rx="2"
						className={styles.lock}
					/>
				</>
			)}
		</svg>
	);
}

// Find the gold coin hidden in one of the chests. Some chests are buried: dig them out
// with a few clicks before they can be opened. The coin can be in any chest, buried
// ones included. Two rounds; only the time limit can fail it.
export function TreasureStep({ pass, pauseTimer }: StepProps) {
	const [round, setRound] = useState(0);
	const [game, setGame] = useState(makeRound);
	const fieldRef = useKeepFocus<HTMLDivElement>(round);
	const found = game.chests[game.coin].open;

	// Shows the coin for a moment, then the next round or the end.
	useTimeout(
		() => {
			if (round + 1 === ROUNDS) return pass();
			setRound(round + 1);
			setGame(makeRound());
		},
		found ? FOUND_MS : null,
	);

	function click(index: number) {
		if (found) return;
		const chest = game.chests[index];
		if (index === game.coin && chest.digsLeft === 0 && round + 1 === ROUNDS)
			pauseTimer();
		setGame({
			...game,
			chests: game.chests.map((chest, i) => {
				if (i !== index) return chest;
				if (chest.digsLeft > 0)
					return { ...chest, digsLeft: chest.digsLeft - 1 };
				return { ...chest, open: true };
			}),
		});
	}

	function label(chest: Chest, index: number): string {
		if (chest.digsLeft > 0)
			return `Buried chest, ${chest.digsLeft} ${chest.digsLeft === 1 ? "dig" : "digs"} left`;
		if (!chest.open) return "Closed chest";
		return index === game.coin ? "Gold coin!" : "Empty chest";
	}

	return (
		<>
			<p className={shared.instruction}>
				Find the gold coin. Dig out the buried chests first.
			</p>

			<div ref={fieldRef} className={styles.field}>
				{game.chests.map((chest, index) => (
					<button
						// A new round gets new buttons, so nothing carries over.
						key={`${round}-${index}`}
						type="button"
						className={styles.spot}
						data-buried={chest.digsLeft > 0}
						aria-label={label(chest, index)}
						aria-disabled={chest.open}
						onClick={() => !chest.open && click(index)}
					>
						{chest.digsLeft > 0 ? (
							<span
								className={styles.mound}
								// Grows smaller with each dig.
								style={{
									scale: `${0.7 + 0.1 * chest.digsLeft}`,
								}}
							>
								<Shovel
									className={styles.shovel}
									size={18}
									aria-hidden="true"
								/>
							</span>
						) : (
							<span
								className={styles.chest}
								data-open={chest.open}
							>
								<ChestPicture open={chest.open} />
								{chest.open && index === game.coin && (
									<Coins
										className={styles.coin}
										size={26}
										aria-hidden="true"
									/>
								)}
							</span>
						)}
					</button>
				))}
			</div>

			<p className={shared.counter} role="status">
				{found
					? "Found it! 🪙"
					: `Round ${round + 1} of ${ROUNDS} · Chests opened: ${game.chests.filter((chest) => chest.open).length}`}
			</p>
		</>
	);
}

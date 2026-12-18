import { useState } from "react";
import { useTimeout } from "@/hooks/useTimeout";
import type { StepProps } from "@/projects/AreYouHuman/steps";
import { pick, randomInt } from "@/projects/AreYouHuman/random";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/UrinalStep.module.css";
import { useKeepFocus } from "@/projects/AreYouHuman/useKeepFocus";

const ROUNDS = 3;
const MAX_MISSES = 1; // wrong picks allowed; the next one fails the verification
const RESULT_MS = 1100; // how long a pick shows before the next row
const WRONG_REPLIES = [
	"Awkward… 😬",
	"Too close for comfort 😳",
	"Personal space, please 🙃",
];

type Row = {
	taken: boolean[];
	answer: number; // the free urinal farthest from everyone
};

// How far a free urinal is from the nearest person. The walls don't count, only people.
function distance(taken: boolean[], spot: number): number {
	let nearest = Infinity;
	taken.forEach((busy, i) => {
		if (busy) nearest = Math.min(nearest, Math.abs(i - spot));
	});
	return nearest;
}

// A row of 5 to 8 urinals with some people at them, made so exactly one free urinal is
// the farthest from everyone, and never so all of them are right next to someone.
function makeRow(): Row {
	for (;;) {
		const length = randomInt(5, 8);
		const taken = Array.from({ length }, () => Math.random() < 0.4);
		const free = taken.flatMap((busy, i) => (busy ? [] : [i]));
		if (free.length < 3 || free.length === length) continue;
		const distances = free.map((spot) => distance(taken, spot));
		const best = Math.max(...distances);
		if (best < 2 || distances.filter((d) => d === best).length > 1)
			continue;
		return { taken, answer: free[distances.indexOf(best)] };
	}
}

// A urinal on the wall, drawn from the front.
function Urinal() {
	return (
		<svg className={styles.urinal} viewBox="0 0 40 64" aria-hidden="true">
			<rect
				x="17"
				y="2"
				width="6"
				height="8"
				rx="2"
				className={styles.pipe}
			/>
			<path
				d="M6 12 H34 Q36 12 36 15 V38 Q36 54 20 56 Q4 54 4 38 V15 Q4 12 6 12 Z"
				className={styles.porcelain}
			/>
			<path
				d="M10 20 H30 V36 Q30 48 20 49 Q10 48 10 36 Z"
				className={styles.bowl}
			/>
		</svg>
	);
}

// Someone standing at a urinal, seen from behind.
function Person() {
	return (
		<svg className={styles.person} viewBox="0 0 40 80" aria-hidden="true">
			<circle cx="20" cy="12" r="9" className={styles.head} />
			<path
				d="M6 30 Q6 22 14 22 H26 Q34 22 34 30 V56 H6 Z"
				className={styles.shirt}
			/>
			<rect
				x="8"
				y="55"
				width="11"
				height="24"
				rx="3"
				className={styles.legs}
			/>
			<rect
				x="21"
				y="55"
				width="11"
				height="24"
				rx="3"
				className={styles.legs}
			/>
		</svg>
	);
}

// Bathroom etiquette: pick the urinal farthest from everyone already there. Three rows,
// each different. A wrong pick brings a new row, up to MAX_MISSES times.
export function UrinalStep({ pass, fail, pauseTimer }: StepProps) {
	const [round, setRound] = useState(0);
	const [row, setRow] = useState(makeRow);
	const [chosen, setChosen] = useState<number | null>(null);
	const [misses, setMisses] = useState(0);
	const wallRef = useKeepFocus<HTMLDivElement>(`${round}-${misses}`);
	const [reply, setReply] = useState("");
	const right = chosen === row.answer;

	// After a pick shows for a moment: the next row, the end, or a failure.
	useTimeout(
		() => {
			if (right && round + 1 === ROUNDS) return pass();
			if (!right && misses >= MAX_MISSES) return fail();
			if (right) setRound(round + 1);
			else setMisses(misses + 1);
			setRow(makeRow());
			setChosen(null);
		},
		chosen === null ? null : RESULT_MS,
	);

	function choose(spot: number) {
		if (chosen !== null || row.taken[spot]) return;
		setChosen(spot);
		const isRight = spot === row.answer;
		setReply(isRight ? "Respectful choice 👌" : pick(WRONG_REPLIES));
		if (isRight && round + 1 === ROUNDS) pauseTimer();
	}

	return (
		<>
			<p className={shared.instruction}>
				Which urinal do you pick? Keep your distance.
			</p>

			<div
				ref={wallRef}
				className={styles.wall}
				role="group"
				aria-label="Urinals"
			>
				{row.taken.map((busy, spot) => (
					<button
						// A new row gets new buttons.
						key={`${round}-${misses}-${spot}`}
						type="button"
						className={styles.spot}
						data-result={
							chosen === spot
								? right
									? "right"
									: "wrong"
								: undefined
						}
						aria-label={`Urinal ${spot + 1}, ${busy ? "taken" : "free"}`}
						aria-disabled={busy || chosen !== null}
						onClick={() => choose(spot)}
					>
						<Urinal />
						{(busy || chosen === spot) && <Person />}
					</button>
				))}
			</div>

			<p className={shared.counter} role="status">
				{chosen !== null
					? reply
					: `Round ${round + 1} of ${ROUNDS}${misses ? ` · ${misses} of ${MAX_MISSES} misses used` : ""}`}
			</p>
		</>
	);
}

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { BadgeCheck, ShieldCheck, ShieldX, Trophy } from "lucide-react";
import { areYouHumanIntro } from "@/data/pageLeads";
import { useStopwatch } from "@/hooks/useStopwatch";
import { shuffledSteps, steps } from "@/projects/AreYouHuman/steps";
import type { RunResult } from "@/projects/AreYouHuman/steps";
import { CopyResult } from "@/projects/AreYouHuman/CopyResult";
import { LeaderboardView, SaveScore } from "@/projects/AreYouHuman/Leaderboard";
import { finishRun, startRun } from "@/projects/AreYouHuman/leaderboardApi";
import styles from "@/projects/AreYouHuman/AreYouHuman.module.css";

type Phase = "start" | "running" | "passed" | "failed";

// Why a verification failed: a wrong answer, or a check's time ran out.
type FailReason = "answer" | "time";

// The step's countdown: running, stopped, or gone for the rest of the step. The first
// two are named like CSS's animation-play-state, so the bar can use them as they are.
type Timer = "running" | "paused" | "removed";

// A whole verification's time, e.g. "45s" or "3m 07s".
function formatDuration(ms: number): string {
	const total = Math.round(ms / 1000);
	const minutes = Math.floor(total / 60);
	const seconds = total % 60;
	if (minutes === 0) return `${seconds}s`;
	return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

// The project's page. "Try again" after a failure gives a brand new Verification
// (a new key makes React throw the old one away), so nothing from the failed attempt
// is left over: it's back at the start screen, and Start shuffles the checks again.
export function AreYouHuman() {
	const [attempt, setAttempt] = useState(0);
	return (
		<Verification
			key={attempt}
			isRetry={attempt > 0}
			onTryAgain={() => setAttempt((count) => count + 1)}
		/>
	);
}

type VerificationProps = {
	isRetry: boolean; // true after "Try again", which removed the focused button
	onTryAgain: () => void; // starts over with a fresh verification
};

// A row of bot checks, in a new random order on every start. A wrong answer or running
// out of time ends the verification, with a button to try again. Only this card is
// affected: the rest of the site stays usable, and leaving the page simply drops the
// attempt.
function Verification({ isRetry, onTryAgain }: VerificationProps) {
	const [phase, setPhase] = useState<Phase>("start");
	const [failReason, setFailReason] = useState<FailReason>("answer");
	const [order, setOrder] = useState(steps); // shuffled again on every start
	const [index, setIndex] = useState(0);
	const [timer, setTimer] = useState<Timer>("running");
	// Times the whole verification, from Start to the last check. The time is only
	// shown once every check has passed. A failed attempt is replaced by a fresh
	// Verification (see AreYouHuman), so the next one always starts from zero.
	const stopwatch = useStopwatch();
	const headingRef = useRef<HTMLHeadingElement>(null);
	const titleId = useId();
	// What the leaderboard needs from this run: the race's speed and the 3-second hold,
	// reported by the games as they happen.
	const [results, setResults] = useState<RunResult>({});

	// The final screen's two sides: the result, and the leaderboard it flips over to.
	const [side, setSide] = useState<"result" | "leaderboard">("result");
	// The leaderboard's ticket for this run, so Supabase times it itself (see
	// leaderboardApi). Resolves to null if Supabase couldn't be reached.
	const [ticket, setTicket] = useState<Promise<string | null>>();
	const cardRef = useRef<HTMLElement>(null);
	// Set while flipping back from the leaderboard, so focus returns to the heading.
	const returning = useRef(false);

	// Moves keyboard and screen-reader focus to each new check, to the start screen
	// after "Try again", whose button is gone by then, and back to the result after
	// the leaderboard. The leaderboard focuses its own heading.
	useEffect(() => {
		if (side === "leaderboard") return;
		if (phase !== "start" || isRetry || returning.current)
			headingRef.current?.focus();
		returning.current = false;
	}, [phase, index, isRetry, side]);

	function start() {
		stopwatch.start();
		setTicket(startRun());
		setResults({});
		setSide("result");
		setOrder(shuffledSteps());
		setIndex(0);
		setTimer("running");
		setPhase("running");
	}

	function pass() {
		setTimer("running");
		if (index + 1 < order.length) {
			setIndex(index + 1);
		} else {
			stopwatch.stop();
			setTicket((started) =>
				started?.then((id) => (id ? finishRun(id) : null)),
			);
			setPhase("passed");
		}
	}

	function record(result: RunResult) {
		setResults((earlier) => ({ ...earlier, ...result }));
	}

	// Turns the card over like a playing card: the first half turns it edge-on, the
	// side changes, and the second half brings the new side round. Browsers without
	// the Web Animations API just change side.
	function flipTo(next: typeof side) {
		returning.current = next === "result";
		const card = cardRef.current;
		if (!card?.animate) return setSide(next);
		const edgeOn = "perspective(1200px) rotateY(90deg)";
		const away = card.animate(
			[{ transform: "none" }, { transform: edgeOn }],
			{
				duration: 220,
				easing: "cubic-bezier(0.4, 0, 1, 1)",
				fill: "forwards",
			},
		);
		away.finished.then(
			() => {
				setSide(next);
				away.cancel();
				card.animate(
					[
						{ transform: "perspective(1200px) rotateY(-90deg)" },
						{ transform: "none" },
					],
					{ duration: 280, easing: "cubic-bezier(0, 0, 0.2, 1)" },
				);
			},
			() => setSide(next),
		);
	}

	function fail(reason: FailReason) {
		setFailReason(reason);
		setPhase("failed");
	}

	const step = order[index];
	// This run, as the leaderboard needs it.
	const run = {
		totalMs: stopwatch.elapsedMs,
		...results,
	};

	return (
		<div className={styles.stage}>
			<section
				className={styles.card}
				aria-labelledby={titleId}
				ref={cardRef}
			>
				{phase === "start" && (
					<>
						<div className={styles.side} hidden={side !== "result"}>
							<ShieldCheck
								className={styles.stepIcon}
								size={40}
								aria-hidden="true"
							/>
							<h2
								className={styles.heading}
								id={titleId}
								ref={headingRef}
								tabIndex={-1}
							>
								Prove you're human
							</h2>
							<p className={styles.text}>
								{areYouHumanIntro(steps.length)}
							</p>
							<div className={styles.answers}>
								<button
									type="button"
									className={styles.primary}
									onClick={start}
								>
									Start verification
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={() => flipTo("leaderboard")}
								>
									<Trophy size={18} aria-hidden="true" />
									Leaderboard
								</button>
							</div>
						</div>
						{side === "leaderboard" && (
							<div className={styles.side}>
								<LeaderboardView
									run={{}}
									backLabel="Back"
									onBack={() => flipTo("result")}
								/>
							</div>
						)}
					</>
				)}

				{phase === "running" && (
					<>
						<div className={styles.header}>
							<h2
								className={styles.counter}
								id={titleId}
								ref={headingRef}
								tabIndex={-1}
							>
								Check {index + 1} of {order.length}
							</h2>
							{/* The bar empties over the step's time limit; when it's empty, the
							    verification fails, unless the step passes when its time is up. */}
							{timer !== "removed" && (
								<div
									className={styles.timer}
									role="presentation"
								>
									<div
										key={step.id}
										className={styles.timerFill}
										style={{
											animationDuration: `${step.seconds}s`,
											animationPlayState: timer, // "running" or "paused" here
										}}
										// The verification fails when the bar empties, except for a
										// step that passes by itself then (see passesWhenTimeIsUp).
										onAnimationEnd={
											step.passesWhenTimeIsUp
												? undefined
												: () => fail("time")
										}
									/>
								</div>
							)}
						</div>
						{/* The key gives each check a fresh start, even when two checks look alike. */}
						<Fragment key={step.id}>
							{step.render({
								pass,
								fail: () => fail("answer"),
								pauseTimer: () => setTimer("paused"),
								removeTimer: () => setTimer("removed"),
								record,
							})}
						</Fragment>
					</>
				)}

				{phase === "passed" && (
					<>
						{/* The result stays mounted while the leaderboard shows, so a score being
						    saved, or already saved, isn't lost by flipping back and forth. */}
						<div className={styles.side} hidden={side !== "result"}>
							<BadgeCheck
								className={styles.stepIcon}
								size={40}
								aria-hidden="true"
							/>
							<h2
								className={styles.heading}
								id={titleId}
								ref={headingRef}
								tabIndex={-1}
							>
								You're human. Probably.
							</h2>
							<p className={styles.text}>
								All {steps.length} checks passed.
							</p>
							<p className={styles.time}>
								Your time:{" "}
								<strong>
									{formatDuration(stopwatch.elapsedMs)}
								</strong>
							</p>
							<SaveScore run={run} ticket={ticket} />
							<div className={styles.answers}>
								<CopyResult run={run} />
								<button
									type="button"
									className={styles.secondary}
									onClick={() => flipTo("leaderboard")}
								>
									<Trophy size={18} aria-hidden="true" />
									Leaderboard
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={start}
								>
									Verify again
								</button>
							</div>
						</div>
						{side === "leaderboard" && (
							<div className={styles.side}>
								<LeaderboardView
									run={run}
									onBack={() => flipTo("result")}
								/>
							</div>
						)}
					</>
				)}

				{phase === "failed" && (
					<>
						<ShieldX
							className={styles.stepIcon}
							size={40}
							aria-hidden="true"
						/>
						<h2
							className={styles.heading}
							id={titleId}
							ref={headingRef}
							tabIndex={-1}
						>
							Verification failed
						</h2>
						<p className={styles.text}>
							{failReason === "time"
								? "You ran out of time. A human would have been quicker. Probably."
								: "That's not what a human would answer. Probably."}
						</p>
						<div className={styles.answers}>
							<button
								type="button"
								className={styles.primary}
								onClick={onTryAgain}
							>
								Try again
							</button>
						</div>
					</>
				)}
			</section>
		</div>
	);
}

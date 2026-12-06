import { Fragment, useEffect, useId, useRef, useState } from "react";
import { BadgeCheck, ShieldCheck, ShieldX } from "lucide-react";
import { useStopwatch } from "@/hooks/useStopwatch";
import { shuffledSteps, steps } from "@/projects/AreYouHuman/steps";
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

	// Moves keyboard and screen-reader focus to each new check, and to the start screen
	// after "Try again", whose button is gone by then.
	useEffect(() => {
		if (phase !== "start" || isRetry) headingRef.current?.focus();
	}, [phase, index, isRetry]);

	function start() {
		stopwatch.start();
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
			setPhase("passed");
		}
	}

	function fail(reason: FailReason) {
		setFailReason(reason);
		setPhase("failed");
	}

	const step = order[index];

	return (
		<div className={styles.stage}>
			<section className={styles.card} aria-labelledby={titleId}>
				{phase === "start" && (
					<>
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
							There are {steps.length} checks, each with a time
							limit, in a different order every time. Fail one or
							run out of time, and you start over.
						</p>
						<div className={styles.answers}>
							<button
								type="button"
								className={styles.primary}
								onClick={start}
							>
								Start verification
							</button>
						</div>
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
							})}
						</Fragment>
					</>
				)}

				{phase === "passed" && (
					<>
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
						<div className={styles.answers}>
							<button
								type="button"
								className={styles.secondary}
								onClick={start}
							>
								Verify again
							</button>
						</div>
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

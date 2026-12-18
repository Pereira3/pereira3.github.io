import { useState } from "react";
import type { CSSProperties } from "react";
import { useTimeout } from "@/hooks/useTimeout";
import type { StepProps } from "@/projects/AreYouHuman/steps";
import { pick } from "@/projects/AreYouHuman/random";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/FourInARowStep.module.css";
import { useKeepFocus } from "@/projects/AreYouHuman/useKeepFocus";

const COLUMNS = 7;
const ROWS = 6;
const MAX_LOSSES = 1; // games the bot may win; the next one fails the verification
const BOT_MS = 500; // the bot "thinks" for a moment before playing
const END_MS = 1500; // how long a finished game stays on screen
// An easy bot. Simulated against a casual player (takes wins, blocks most threats,
// likes the middle), the player wins about 77% of games.
const WIN_CHANCE = 0.6; // how often it notices it can win
const BLOCK_CHANCE = 0.3; // how often it notices a line it should block

type Disc = "you" | "bot" | null;
// Cells row by row, top row first: cell (row, column) is board[row * COLUMNS + column].
type Board = Disc[];

const EMPTY: Board = Array(COLUMNS * ROWS).fill(null);
const DIRECTIONS = [
	[0, 1],
	[1, 0],
	[1, 1],
	[1, -1],
];

// The lowest free row of a column, or -1 when it's full.
function freeRow(board: Board, column: number): number {
	for (let row = ROWS - 1; row >= 0; row--)
		if (!board[row * COLUMNS + column]) return row;
	return -1;
}

function drop(board: Board, column: number, disc: Disc): Board {
	const next = [...board];
	next[freeRow(board, column) * COLUMNS + column] = disc;
	return next;
}

// The four cells of a finished line, if anyone has one.
function winningLine(board: Board): number[] | null {
	for (let row = 0; row < ROWS; row++)
		for (let column = 0; column < COLUMNS; column++) {
			const disc = board[row * COLUMNS + column];
			if (!disc) continue;
			for (const [dr, dc] of DIRECTIONS) {
				const cells = [0, 1, 2, 3].map((i) => [
					row + dr * i,
					column + dc * i,
				]);
				if (
					cells.every(
						([r, c]) =>
							r >= 0 &&
							r < ROWS &&
							c >= 0 &&
							c < COLUMNS &&
							board[r * COLUMNS + c] === disc,
					)
				)
					return cells.map(([r, c]) => r * COLUMNS + c);
			}
		}
	return null;
}

function openColumns(board: Board): number[] {
	return [...Array(COLUMNS).keys()].filter(
		(column) => freeRow(board, column) >= 0,
	);
}

// A column where `disc` would finish a line, if there is one.
function finishingColumn(board: Board, disc: Disc): number | undefined {
	return openColumns(board).find((column) =>
		winningLine(drop(board, column, disc)),
	);
}

// It takes a win only some of the time, blocks now and then, and otherwise drops a
// disc anywhere, preferring the middle columns.
function botMove(board: Board): number {
	const win = finishingColumn(board, "bot");
	if (win !== undefined && Math.random() < WIN_CHANCE) return win;
	const block = finishingColumn(board, "you");
	if (block !== undefined && Math.random() < BLOCK_CHANCE) return block;
	// Middle columns appear more times, so they're picked more often.
	return pick(
		openColumns(board).flatMap((column) =>
			Array(4 - Math.abs(column - 3)).fill(column),
		),
	);
}

type Result = "won" | "lost" | "draw" | null;

function resultOf(board: Board): Result {
	const line = winningLine(board);
	if (line) return board[line[0]] === "you" ? "won" : "lost";
	return board.every(Boolean) ? "draw" : null;
}

// Four in a row against a bot: drop discs into the columns and line up four, across,
// down or diagonally. The visitor always starts. A draw is replayed; losing more than
// MAX_LOSSES games fails the verification.
export function FourInARowStep({ pass, fail, pauseTimer }: StepProps) {
	const [board, setBoard] = useState<Board>(EMPTY);
	const [losses, setLosses] = useState(0);
	const [game, setGame] = useState(1);
	const boardRef = useKeepFocus<HTMLDivElement>(game);
	const result = resultOf(board);
	const botsTurn = !result && board.filter(Boolean).length % 2 === 1;
	const line = winningLine(board);

	useTimeout(
		() => setBoard(drop(board, botMove(board), "bot")),
		botsTurn ? BOT_MS : null,
		board,
	);

	// After a game ends: the win passes, a loss counts, and a new game starts.
	useTimeout(
		() => {
			if (result === "won") return pass();
			if (result === "lost") {
				if (losses >= MAX_LOSSES) return fail();
				setLosses(losses + 1);
			}
			setBoard(EMPTY);
			setGame(game + 1);
		},
		result ? END_MS : null,
	);

	function play(column: number) {
		if (botsTurn || result || freeRow(board, column) < 0) return;
		const next = drop(board, column, "you");
		setBoard(next);
		if (resultOf(next) === "won") pauseTimer();
	}

	function status(): string {
		if (result === "won") return "You won! 😎";
		if (result === "lost") return "The bot won 🤖";
		if (result === "draw") return "A draw. Again!";
		return botsTurn ? "The bot is thinking…" : "Your turn";
	}

	return (
		<>
			<p className={shared.instruction}>
				Line up four of your discs before the bot does.
			</p>

			<div
				ref={boardRef}
				className={styles.board}
				role="group"
				aria-label="Four in a row board"
			>
				{[...Array(COLUMNS).keys()].map((column) => {
					const full = freeRow(board, column) < 0;
					return (
						<button
							key={`${game}-${column}`}
							type="button"
							className={styles.column}
							aria-label={`Column ${column + 1}${full ? ", full" : ""}`}
							aria-disabled={Boolean(full || result || botsTurn)}
							onClick={() => play(column)}
						>
							{[...Array(ROWS).keys()].map((row) => {
								const cell = row * COLUMNS + column;
								return (
									<span
										key={row}
										className={styles.cell}
										data-disc={board[cell] ?? "none"}
										data-winning={
											line?.includes(cell) ?? false
										}
										// Discs fall further the lower they land.
										style={
											{
												"--fall": row + 1,
											} as CSSProperties
										}
									/>
								);
							})}
						</button>
					);
				})}
			</div>

			<p className={shared.counter} role="status">
				Game {game} · {status()}
				{losses > 0 && ` · ${losses} of ${MAX_LOSSES} losses used`}
			</p>
		</>
	);
}

import { useState } from "react";
import { Circle, X } from "lucide-react";
import { useTimeout } from "@/hooks/useTimeout";
import type { StepProps } from "@/projects/AreYouHuman/steps";
import { pick } from "@/projects/AreYouHuman/random";
import shared from "@/projects/AreYouHuman/AreYouHuman.module.css";
import styles from "@/projects/AreYouHuman/TicTacToeStep.module.css";
import { useKeepFocus } from "@/projects/AreYouHuman/useKeepFocus";

type Mark = "X" | "O" | null;

const LINES = [
	[0, 1, 2],
	[3, 4, 5],
	[6, 7, 8],
	[0, 3, 6],
	[1, 4, 7],
	[2, 5, 8],
	[0, 4, 8],
	[2, 4, 6],
];

const MAX_LOSSES = 1; // games the bot may win; the next one fails the verification
const BOT_MS = 450; // the bot "thinks" for a moment before playing
const END_MS = 1300; // how long a finished game stays on screen
// A fair but beatable bot. Simulated against a player who goes for lines and blocks
// the bot's, the player wins about 64% of games, draws 29% and loses 7%.
const WIN_CHANCE = 0.85; // how often it notices it can win
const BLOCK_CHANCE = 0.5; // how often it notices a line it should block
const CENTRE_CHANCE = 0.3; // how often it grabs the free middle square

// The line a mark has completed, if any.
function winningLine(board: Mark[]): number[] | null {
	return (
		LINES.find(
			([a, b, c]) =>
				board[a] && board[a] === board[b] && board[a] === board[c],
		) ?? null
	);
}

// A square that would complete a line for `mark`, if there is one.
function finishingSquare(board: Mark[], mark: Mark): number | undefined {
	for (const line of LINES) {
		const marks = line.map((square) => board[square]);
		if (
			marks.filter((m) => m === mark).length === 2 &&
			marks.includes(null)
		)
			return line[marks.indexOf(null)];
	}
	return undefined;
}

// It takes a win most of the time, blocks half the time, sometimes grabs the middle,
// and otherwise plays anywhere.
function botMove(board: Mark[]): number {
	const win = finishingSquare(board, "O");
	if (win !== undefined && Math.random() < WIN_CHANCE) return win;
	const block = finishingSquare(board, "X");
	if (block !== undefined && Math.random() < BLOCK_CHANCE) return block;
	if (board[4] === null && Math.random() < CENTRE_CHANCE) return 4;
	const free = board.flatMap((mark, i) => (mark === null ? [i] : []));
	return pick(free);
}

type Result = "won" | "lost" | "draw" | null;

function resultOf(board: Mark[]): Result {
	const line = winningLine(board);
	if (line) return board[line[0]] === "X" ? "won" : "lost";
	return board.every(Boolean) ? "draw" : null;
}

const EMPTY: Mark[] = Array(9).fill(null);

// Beat the bot at tic-tac-toe. The visitor is X and always starts. A draw is replayed;
// losing more than MAX_LOSSES games fails the verification.
export function TicTacToeStep({ pass, fail, pauseTimer }: StepProps) {
	const [board, setBoard] = useState<Mark[]>(EMPTY);
	const [losses, setLosses] = useState(0);
	const [game, setGame] = useState(1);
	const boardRef = useKeepFocus<HTMLDivElement>(game);
	const result = resultOf(board);
	const botsTurn = !result && board.filter(Boolean).length % 2 === 1;
	const line = winningLine(board);

	useTimeout(
		() => {
			const next = [...board];
			next[botMove(board)] = "O";
			setBoard(next);
		},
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

	function play(square: number) {
		if (botsTurn || result || board[square]) return;
		const next = [...board];
		next[square] = "X";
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
			<p className={shared.instruction}>Beat the bot. You're X.</p>

			<div
				ref={boardRef}
				className={styles.board}
				role="group"
				aria-label="Tic-tac-toe board"
			>
				{board.map((mark, square) => (
					<button
						key={`${game}-${square}`}
						type="button"
						className={styles.square}
						data-winning={line?.includes(square) ?? false}
						aria-label={`Square ${square + 1}: ${mark ?? "empty"}`}
						aria-disabled={Boolean(mark || result || botsTurn)}
						onClick={() => play(square)}
					>
						{mark === "X" && (
							<X
								className={styles.x}
								size={40}
								aria-hidden="true"
							/>
						)}
						{mark === "O" && (
							<Circle
								className={styles.o}
								size={34}
								aria-hidden="true"
							/>
						)}
					</button>
				))}
			</div>

			<p className={shared.counter} role="status">
				Game {game} · {status()}
				{losses > 0 && ` · ${losses} of ${MAX_LOSSES} losses used`}
			</p>
		</>
	);
}

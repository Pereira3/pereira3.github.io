import { createClient } from "@supabase/supabase-js";
import type { AuthError } from "@supabase/supabase-js";

// The Are You Human leaderboard, stored with Supabase. Players have an account
// (a username and a password, no email) and save a finished run under it. The public
// lists come from a database function that returns only usernames and scores.
//
// The key below is Supabase's publishable key: it's meant to be public. What protects
// the data are the database's rules: only a signed-in player can save a run, only as
// themselves, and nobody can change or delete runs from the site.

const supabase = createClient(
	"https://rndrcuucwpipdhlzvfpb.supabase.co",
	"sb_publishable_JwEs8TZmAwc7FM9u0u8Kxg_2TRds2vy",
	{
		auth: {
			// The site's routes live after "#", where Supabase would otherwise look for
			// sign-in links. This site has none, so it mustn't read the address.
			detectSessionInUrl: false,
		},
	},
);

// Supabase signs people in with an email, but players only choose a username. Each
// username is turned into a stand-in address that's never written to: the username's
// hash at this site's own domain. No real email is ever collected or sent.
const LOGIN_DOMAIN = "players.pereira3.github.io";

// The same limits as the database's checks. Keep them in step: anything outside them
// would be refused there, so the page doesn't offer to send it.
const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 8;
const TOTAL_MS = [90_000, 1_200_000]; // 1.5 to 20 minutes
const TYPING_WPM = [25, 300]; // passing the race means beating the 25 WPM bot
const HOLD_MS = [2_500, 3_500]; // the range the hold test accepts

export type Run = {
	totalMs: number;
	typingWpm: number;
	holdMs: number;
};

const within = (value: number, [min, max]: number[]) =>
	Number.isFinite(value) && value >= min && value <= max;

// Whether a run can join the leaderboard: every result is there and in range.
export function canSave(run: Partial<Run>): run is Run {
	return (
		within(run.totalMs ?? NaN, TOTAL_MS) &&
		within(run.typingWpm ?? NaN, TYPING_WPM) &&
		within(run.holdMs ?? NaN, HOLD_MS)
	);
}

// Roots of words that aren't welcome in a username, in English and Portuguese. Checked
// against the name in lower case, with accents, spaces, symbols and common number
// swaps (0 for o, 1 for i, 3 for e…) removed, so "F.u_c k" or "sh1t" are caught too.
// Only roots that don't hide inside ordinary names: "dick" (Dickson), "cock" (Hancock)
// or "fag" (Fagundes) would block real people. Basic on purpose: anything it misses
// can be deleted in Supabase.
const BLOCKED = [
	"fuck",
	"shit",
	"bitch",
	"cunt",
	"pussy",
	"whore",
	"slut",
	"nigg",
	"faggot",
	"rapist",
	"hitler",
	"porn",
	"caralh",
	"foda",
	"puta",
	"merda",
	"paneleir",
];

function plainLetters(text: string): string {
	return text
		.toLowerCase()
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/[0@]/g, "o")
		.replace(/[1!|]/g, "i")
		.replace(/3/g, "e")
		.replace(/4/g, "a")
		.replace(/[5$]/g, "s")
		.replace(/7/g, "t")
		.replace(/[^a-z]/g, "");
}

// Letters (any language), digits, spaces, dots, dashes and underscores.
const USERNAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u;

// Why a username can't be used for a new account, or null when it's fine.
export function usernameProblem(username: string): string | null {
	const name = username.trim();
	if (name.length < USERNAME_MIN || name.length > USERNAME_MAX)
		return `Usernames have ${USERNAME_MIN} to ${USERNAME_MAX} characters.`;
	if (!USERNAME_PATTERN.test(name) || /\s{2}/.test(name))
		return "Use letters, numbers, single spaces, dots, dashes or underscores.";
	if (BLOCKED.some((word) => plainLetters(name).includes(word)))
		return "Let's keep it friendly. Try another username.";
	return null;
}

// "Tó", " tó " and "TÓ" are the same player, so they share one stand-in address.
async function loginEmail(username: string): Promise<string> {
	const key = username.trim().normalize("NFC").toLowerCase();
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(key),
	);
	const hex = Array.from(new Uint8Array(digest).slice(0, 16), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
	return `u-${hex}@${LOGIN_DOMAIN}`;
}

// Supabase's messages are written for email accounts, so they're replaced by ones
// that make sense here.
function explain(error: AuthError | Error): Error {
	const code = "code" in error ? error.code : undefined;
	if (code === "user_already_exists")
		return new Error("That username is taken. Try another one.");
	if (code === "invalid_credentials")
		return new Error("Wrong username or password.");
	if (code === "weak_password")
		return new Error(
			`Use a longer password: at least ${PASSWORD_MIN} characters.`,
		);
	if (
		code === "over_request_rate_limit" ||
		code === "over_email_send_rate_limit"
	)
		return new Error("Too many tries. Wait a few minutes and try again.");
	return new Error("Couldn't reach the leaderboard. Try again in a moment.");
}

// The signed-in player's username, or null when nobody is signed in on this browser.
export async function currentPlayer(): Promise<string | null> {
	const { data } = await supabase.auth.getSession();
	if (!data.session) return null;
	const { data: player } = await supabase
		.from("players")
		.select("name")
		.eq("id", data.session.user.id)
		.maybeSingle();
	return player?.name ?? null;
}

export async function createAccount(
	username: string,
	password: string,
): Promise<string> {
	const name = username.trim();
	const { data, error } = await supabase.auth.signUp({
		email: await loginEmail(name),
		password,
	});
	if (error) throw explain(error);
	if (!data.session) {
		// Sign-ups still need a confirmed email in Supabase's settings.
		throw new Error(
			"Accounts can't be created right now. Try again later.",
		);
	}
	const { error: playerError } = await supabase
		.from("players")
		.insert({ name });
	if (playerError) {
		// Should only happen if the name broke a rule the page didn't know about:
		// remove the half-made account so the username stays free.
		await supabase.rpc("delete_my_account");
		await supabase.auth.signOut();
		throw new Error("That username can't be used. Try another one.");
	}
	return name;
}

export async function signIn(
	username: string,
	password: string,
): Promise<string> {
	const { error } = await supabase.auth.signInWithPassword({
		email: await loginEmail(username),
		password,
	});
	if (error) throw explain(error);
	const name = await currentPlayer();
	if (!name) {
		// The account exists but its username was never saved: save it now.
		const { error: playerError } = await supabase
			.from("players")
			.insert({ name: username.trim() });
		if (playerError) throw explain(playerError);
		return username.trim();
	}
	return name;
}

export async function signOut(): Promise<void> {
	await supabase.auth.signOut();
}

// Removes the player's account, username and every run they saved.
export async function deleteAccount(): Promise<void> {
	const { error } = await supabase.rpc("delete_my_account");
	if (error) throw explain(error);
	await supabase.auth.signOut();
}

// Server-timed runs: Start asks Supabase for a ticket, the last check stamps it, and
// saving sends the ticket, so the saved time is the one Supabase measured. A failed
// request just means this run can't be saved: the game itself never waits for it.
export async function startRun(): Promise<string | null> {
	try {
		const { data, error } = await supabase.rpc("start_run");
		return error ? null : (data as string);
	} catch {
		return null;
	}
}

export async function finishRun(ticket: string): Promise<string | null> {
	try {
		const { error } = await supabase.rpc("finish_run", { ticket });
		return error ? null : ticket;
	} catch {
		return null;
	}
}

// What save_run's refusals mean, in the player's words.
const SAVE_PROBLEMS: Record<string, string> = {
	sign_in_first: "Sign in first.",
	too_soon: "You just saved a score. Wait a minute and try again.",
	daily_limit: "That's 20 scores today. Come back tomorrow!",
	unknown_run:
		"This run can't be saved. Start a new one to get on the leaderboard.",
	implausible_run: "These scores don't add up, so this run can't be saved.",
};

// Saves the run under the signed-in player. Supabase uses its own timing for the total.
export async function saveRun(ticket: string | null, run: Run): Promise<void> {
	if (!ticket)
		throw new Error(
			"This run couldn't be timed by the leaderboard, so it can't be saved.",
		);
	const { error } = await supabase.rpc("save_run", {
		ticket,
		typing_wpm: Math.round(run.typingWpm),
		hold_ms: Math.round(run.holdMs),
	});
	if (error) {
		const known = SAVE_PROBLEMS[error.message];
		throw known ? new Error(known) : explain(error);
	}
}

type Entry = { name: string; value: number };

export type Boards = {
	fastest: Entry[]; // shortest verification first, in ms
	typists: Entry[]; // highest WPM first
	holds: Entry[]; // closest to 3 seconds first, the hold in ms
};

// The three top-10 lists, each player's best only.
export async function fetchBoards(): Promise<Boards> {
	const { data, error } = await supabase.rpc("leaderboard");
	if (error || !data) throw explain(error ?? new Error("No leaderboard"));
	return data as Boards;
}

export type Ranks = {
	fastest: number;
	typists: number;
	holds: number;
};

// Where a run would place in each list: one more than the number of other players
// whose best beats it. Works whether or not the run was saved; a signed-in player's
// own earlier runs don't count against them.
export async function fetchRanks(run: Run): Promise<Ranks> {
	const { data, error } = await supabase.rpc("my_ranks", {
		total_ms: Math.round(run.totalMs),
		typing_wpm: Math.round(run.typingWpm),
		hold_ms: Math.round(run.holdMs),
	});
	if (error || !data) throw explain(error ?? new Error("No ranks"));
	return data as Ranks;
}

// Calls `onChange` whenever someone signs in or out, so the account page always shows
// who's signed in. Returns the unsubscribe.
export function onAccountChange(
	onChange: (signedIn: boolean) => void,
): () => void {
	const { data } = supabase.auth.onAuthStateChange((_event, session) =>
		onChange(Boolean(session)),
	);
	return () => data.subscription.unsubscribe();
}

// Whether an account already has this username, so the form can tell signing in from
// creating an account. Only answers yes or no.
export async function usernameTaken(username: string): Promise<boolean> {
	const { data, error } = await supabase.rpc("username_taken", {
		candidate: username.trim(),
	});
	if (error) throw explain(error);
	return Boolean(data);
}

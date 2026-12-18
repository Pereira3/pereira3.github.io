// The sentence under the title of the pages whose text is written in their code, kept
// here so the link preview cards (see pageCards.ts) say exactly what the pages say.
// Pages with text from elsewhere (Home, projects, archive categories) keep it there.

export const notesLead = "Personal notes, knowledge and some IT know-how.";

// "The page you are looking for:" and every reason it might not be here.
export const notFound = {
	lead: "The page you are looking for:",
	reasons: [
		"Doesn't want to show itself",
		"Knows magic",
		"Had its address mistyped",
		"Is playing hide and seek",
		"Does not exist",
	],
};

// Around the link to the game: "Your account for the [Are You Human?] leaderboard. ..."
export const accountLead = {
	before: "Your account for the",
	after: "leaderboard. Only a username and a password, no email.",
};

// Are You Human?'s start screen, under "Prove you're human".
export function areYouHumanIntro(checks: number): string {
	return `There are ${checks} checks, each with a time limit, in a different order every time. Fail one or run out of time, and you start over.`;
}

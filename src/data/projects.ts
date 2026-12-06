// What GitHub can't give the site, written by hand:
// - otherRepos: projects whose repo isn't in your account, like a team project in a
//   teammate's account, whose topics you can't set;
// - projectDetails: the "Show details" content of any project.
// Everything else about a project in your account (its description, technologies,
// status and "Made with AI" label) comes from its GitHub page; see repoTopics.ts.
//
// Relative imports only: vite.config.ts reads this file too, to point out mistakes.
import type { PortfolioRepo } from "./githubRepos.ts";

export type ProjectDetails = {
	// shown in place of the repo's name, when the name doesn't read well as a title
	// (e.g. "React_EPManagement"); otherwise the repo's name is used, with hyphens and
	// underscores read as spaces
	title?: string;
	about?: string; // a longer description; \n starts a new line
	highlights?: string[]; // shown as "What I did"
	facts?: { label: string; value: string }[];
	links?: { label: string; url: string }[];
};

// Projects in someone else's account, written exactly as the site reads a repo of yours
// from GitHub: its name, link, description, topics (the same topics as on GitHub, see
// repoTopics.ts; "portfolio" isn't needed) and last push, to the minute, in UTC. Their "Show details" go in
// projectDetails below, like any other project's.
export const otherRepos: PortfolioRepo[] = [
	{
		name: "Houdina",
		url: "https://github.com/MrBrodinha/Houdina",
		description:
			"Mobile app for buying and renting cars, with Google Maps integration.\nBuilt with Flutter and Firebase.",
		topics: ["archived", "university", "flutter", "dart"],
		pushedAt: "2024-03-08T01:09Z",
	},
];

// The "Show details" content of each project, by its repo's name exactly as on GitHub.
// A project with no entry here simply has no "Show details" button. Every part is optional.
export const projectDetails: Record<string, ProjectDetails> = {
	"pereira3.github.io": {
		title: "Personal Website",
	},
	React_EPManagement: {
		title: "EP Management",
		about: "The app has two views, Employees and Projects.\nEach employee has a name, start date, role and team.\nEach project lists the employees working on it and the share of their time they give it.",
		highlights: [
			"Add, edit and delete employees and projects, with a confirmation before deleting",
			"Assign employees to projects by percentage, without letting anyone go over 100% in total",
			"Validation on every field: name lengths, known roles and teams, and realistic start dates",
			'Duplicate checks that ignore letter case but keep spacing, so "Davide Silva" and "Davi de Silva" stay different people',
			"Shared app state managed with Zustand",
			"43 Jest unit tests for the validation logic and 11 Cypress end-to-end tests",
			"Linting and type checks before every commit, using Husky",
		],
		facts: [
			{ label: "Framework", value: "Next.js" },
			{ label: "Language", value: "TypeScript" },
			{ label: "Interface", value: "Material UI" },
			{ label: "State", value: "Zustand" },
			{ label: "Testing", value: "Jest, Cypress" },
		],
	},
	Unknown: {
		about: "Unknown follows a former army commander in the 1600s who is betrayed by people who want his position. He is arrested, exiled to the poorest part of the kingdom, and dies without anyone knowing his name.\nAfter his death he has lost his memory, and the game takes him back through the places where he spent most of his life, mixing nostalgia with uncertainty.",
		highlights: [
			"Built the 2D platformer movement, taught step by step in an interactive tutorial",
			"Designed five levels whose exit doors open only after collecting enough diamonds",
			"Added levers and locked doors that move the player between rooms",
			"Told the commander's story through memories the player triggers along the way",
			"Added hazards and a game-over screen",
		],
		facts: [
			{ label: "Engine", value: "Unity" },
			{ label: "Genre", value: "2D platformer" },
			{ label: "Levels", value: "Tutorial and 5 levels" },
			{ label: "Controls", value: "Keyboard and mouse" },
		],
		links: [
			{
				label: "Download on itch.io",
				url: "https://pereira3.itch.io/unknown",
			},
		],
	},
	Houdina: {
		about: "Users create an account, browse the available cars, and choose to buy or rent one. A map shows where each car is and draws the route from the user's location. Accounts, cars and bookings are stored in Firebase.",
		highlights: [
			"Sign-up and login with Firebase Authentication, checking that usernames aren't already taken",
			"Screens to browse cars and to rent or schedule one, with a list of the user's rentals",
			"A map with the user's location and the route to the car, using Google Maps",
			"An account page with profile options and file uploads to Firebase Storage",
		],
		facts: [
			{ label: "Platform", value: "Android" },
			{ label: "Framework", value: "Flutter" },
			{ label: "Language", value: "Dart" },
			{
				label: "Backend",
				value: "Firebase: Auth, Firestore, Storage",
			},
		],
	},
	BHSchool: {
		about: "Admins manage courses, teachers and students. Teachers grade the students in their courses, and students follow their own courses and grades. The app enforces the school's rules, such as refusing to delete a course that still has people in it.",
		highlights: [
			"Three roles, admin, teacher and student, each with their own pages",
			"Blocked users from opening another role's pages by changing the address",
			"Admin tools for courses and users, with rules such as unique emails and a minimum age",
			"Refused to delete a course that still has teachers or students in it",
			"Grading for teachers, where the average automatically updates the student's registration status",
		],
		facts: [
			{ label: "Framework", value: "Spring Boot" },
			{ label: "Language", value: "Java" },
			{ label: "Database", value: "MySQL with Spring Data JPA" },
		],
	},
	Gemp: {
		about: "Each company signs up and manages its own projects, with their cost and theme, and its employees, with their age, role and working hours. The admin sees every company in one overview, can remove companies, and can download the overview as a PDF.",
		highlights: [
			"Sign-up and login with separate company and admin profiles",
			"Forms to add, view and remove projects and employees, sent to a PHP API with jQuery",
			"An admin overview of every company, project and employee",
			"One-click PDF export of the overview with html2pdf.js",
		],
		facts: [
			{ label: "Language", value: "PHP" },
			{ label: "Database", value: "MySQL" },
		],
	},
	Wordle: {
		about: "Players sign in, choose a language and a word length from 3 to 7 letters, and try to guess the hidden word. A guessed word is worth 100 points; when the word isn't found, each yellow or green letter still earns 10. Accounts are saved to a file between sessions.",
		highlights: [
			"Sign-in and sign-up screens, with accounts saved to a file",
			"A settings screen to choose the language and the word length",
			"Color feedback for every letter, as in the original game",
			"Scoring of 100 points per word, or 10 per yellow or green letter",
			"A help screen that explains the rules",
		],
		facts: [
			{ label: "Language", value: "Java" },
			{ label: "Interface", value: "JavaFX" },
			{
				label: "Game languages",
				value: "Portuguese, English, French",
			},
			{ label: "Word length", value: "3 to 7 letters" },
		],
	},
};

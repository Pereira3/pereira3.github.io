// Your GitHub username. The build lists this account's public repos (see
// scripts/githubRepos.ts), and the GitHub links below use it.
// Relative imports only in this file: the build scripts read it too.
export const GITHUB_USER = "Pereira3";

type Profile = {
	name: string;
	websiteName: string;
	role: string;
	intro: string; // \n starts a new line, \n\n leaves an empty line
	experience: string; // under "Professional experience" on the Home page; \n\n starts a new paragraph
	githubUrl: string;
	// The MVG button beside the GitHub one on the Home page.
	mvgUrl: string;
};

export const profile: Profile = {
	name: "Ricardo Pereira", // the heading of the Home page
	// Used in every browser tab title (see pageTitle). index.html has its own copy in
	// <title>, shown before React starts, so change both together.
	websiteName: "RP",
	role: "Software Engineer · Cybersecurity",
	intro: "This website is where I collect the things I build, from current experiments to finished personal and university work.\nThe sidebar has projects that run right in the browser, projects I'm working on now, and archived personal and university work.\nThe Explore section below has an overview of each.",
	experience:
		"After graduating, I worked in cybersecurity for about a year, validating and verifying requirements against IEC 62443-2-4 and IEC 62443-3-3, with some work on NERC CIP and other European standards. I then spent about 8 months in frontend development with React and TypeScript. I'm now back in cybersecurity, focused on the Cyber Resilience Act (CRA) and IEC 62443-4-2, where I assess whether software complies with these standards in both documentation and implementation.\n\nI also had a short, two-week experience in penetration testing: using Burp Suite, I re-assessed an earlier security analysis of an application, checking whether the vulnerabilities found before had been fixed or were still present.",
	githubUrl: `https://github.com/${GITHUB_USER}`,
	mvgUrl: "https://mvg-lol.github.io/Hub",
};

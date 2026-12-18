// Your GitHub username. The build lists this account's public repos (see
// scripts/githubRepos.ts), and the GitHub links below use it.
// Relative imports only in this file: the build scripts read it too.
export const GITHUB_USER = "Pereira3";

// The live site's address, for links shared outside it (preview cards, copied results).
export const SITE_URL = `https://${GITHUB_USER.toLowerCase()}.github.io`;

type Profile = {
	name: string;
	websiteName: string;
	role: string;
	intro: string; // \n starts a new line, \n\n leaves an empty line
	experience: string; // under "Professional experience" on the Home page; \n\n starts a new paragraph
	// Shown in place of the name, role and intro by the "Tó" button on the Home page,
	// while the picture beside it becomes a slideshow (see src/data/skelfies.ts).
	aboutMe: {
		name: string;
		role: string;
		text: string; // \n starts a new line, \n\n leaves an empty line
	};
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
	intro: "This website is where I collect the things I build, from current experiments to finished personal and university work. The sidebar has projects that run right in the browser, projects I'm working on now, and archived personal and university work.\n\nThe Explore section below has an overview of each.",
	experience:
		"After graduating, I worked in cybersecurity for about a year, validating and verifying requirements against IEC 62443-2-4 and IEC 62443-3-3, with some work on NERC CIP and other European standards. I then spent about 8 months in frontend development with React and TypeScript. I'm now back in cybersecurity, focused on the Cyber Resilience Act (CRA) and IEC 62443-4-2, where I assess whether software complies with these standards in both documentation and implementation.\n\nI also had a short, two-week experience in penetration testing: using Burp Suite, I re-assessed an earlier security analysis of an application, checking whether the vulnerabilities found before had been fixed or were still present.",
	aboutMe: {
		name: "Tó",
		role: "Full-Skeleton Developer · Cyberskullity",
		text: "Bone Jour folks! 💀\nMy name is Tó and I am a computer engineer.\n\nTibia honest, this wasn't the future I wanted. I wanted to be a gravedigger or a gardener, because I really like bonezai trees, but my parents didn't let me follow my ambitions, so I had to pick a bone. In my journey during university I was bonely but luckily I found a group of friends where I felt like I fit in.\n\nIn my free time I like listening to Bone Jovi and Bone Iver, going to museums to see skulltures.\nMy favorite movie is Thoracic Park, my favorite fruit is spineapple and the spice I use most is cinnabone.\n\nThe main soft skill that I consider having in a group is being a bone leader.",
	},
	githubUrl: `https://github.com/${GITHUB_USER}`,
	mvgUrl: "https://mvg-lol.github.io/Hub",
};

import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { AppWindow, ArrowRight, FolderGit2 } from "lucide-react";
import { FaGithub } from "react-icons/fa6";
import { avatarUrl } from "@/data/avatar";
import { profile } from "@/data/profile";
import { skelfies } from "@/data/skelfies";
import type { Skelfie } from "@/data/skelfies";
import {
	archiveCategoriesInUse,
	getArchivedProjects,
	integratedProjects,
	ongoingProjects,
} from "@/data/catalog";
import { categoryIcons } from "@/data/categoryIcons";
import { pageTitle } from "@/utils/pageTitle";
import styles from "@/pages/Home/Home.module.css";

type Shortcut = {
	to: string;
	title: string;
	summary: string; // a line under the title
	icon: LucideIcon;
};

// "1 Project", "5 Projects"
function summarize(projects: unknown[]): string {
	return projects.length === 1 ? "1 Project" : `${projects.length} Projects`;
}

// One shortcut per kind of project, built from the catalog, so this page stays up to date
// when projects are added or move. Integrated and ongoing projects have no page of their
// own as a group, so their shortcut opens the first project in the group (the newest,
// as in the sidebar). A group with no projects gets no shortcut.
const shortcuts: Shortcut[] = [
	...(integratedProjects.length > 0
		? [
				{
					to: `/projects/${integratedProjects[0].id}`,
					title: "Integrated projects",
					summary: summarize(integratedProjects),
					icon: AppWindow,
				},
			]
		: []),
	...(ongoingProjects.length > 0
		? [
				{
					to: `/projects/${ongoingProjects[0].id}`,
					title: "Ongoing projects",
					summary: summarize(ongoingProjects),
					icon: FolderGit2,
				},
			]
		: []),
	...archiveCategoriesInUse.map((category) => ({
		to: `/archived/${category.id}`,
		title: category.title,
		summary: summarize(getArchivedProjects(category.id)),
		icon: categoryIcons[category.id],
	})),
];

// The pictures "Skelfies" goes through: the profile picture first, so opening
// "Tó" doesn't change it, then the skelfies, then around again.
const slides: Skelfie[] = [
	...(avatarUrl
		? [
				{
					src: avatarUrl,
					alt: "Profile picture: a laptop glowing in a dark room",
				},
			]
		: []),
	...skelfies,
];

export function Home() {
	const exploreId = useId();
	const experienceId = useId();
	const introId = useId();
	// "Tó" swaps the name, role and intro for the ones in profile.aboutMe and turns the
	// picture into a slideshow; "Return" swaps them back.
	const [aboutMe, setAboutMe] = useState(false);
	const [slide, setSlide] = useState(0);
	// Fades in the new text and picture, but only after a click: the page itself
	// shouldn't fade in its intro every time it opens.
	const [clicked, setClicked] = useState(false);
	// The last picture that finished downloading. Until the one on screen has, it stays
	// hidden (its description would otherwise show in its place) behind a spinner.
	const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
	const fade = clicked ? styles.fadeIn : "";
	// What the header shows now; `mode` gives each part a new key when it changes, so
	// it fades in.
	const mode = aboutMe ? "about-me" : "profile";
	const shown = aboutMe
		? profile.aboutMe
		: { name: profile.name, role: profile.role, text: profile.intro };

	// In "Tó", the current slide; otherwise the profile picture, decorative
	// there, since the name is right beside it in the heading.
	const picture: Skelfie | null = aboutMe
		? slides[slide]
		: avatarUrl
			? { src: avatarUrl, alt: "" }
			: null;

	// Downloads the next skelfie ahead of time, so it shows at once when asked for.
	useEffect(() => {
		if (!aboutMe) return;
		new Image().src = slides[(slide + 1) % slides.length].src;
	}, [aboutMe, slide]);

	function toggleAboutMe() {
		setAboutMe((open) => !open);
		setSlide(0);
		setClicked(true);
	}

	function nextSlide() {
		setSlide((current) => (current + 1) % slides.length);
		setClicked(true);
	}

	return (
		<article>
			<title>{pageTitle()}</title>

			{/* The profile picture on the left, the name, introduction and links beside it. */}
			<header className={styles.hero}>
				{picture && (
					<div className={styles.pictureColumn}>
						<div className={styles.frame}>
							{/* A new key for each picture, so each one fades in once it's loaded. */}
							<img
								key={picture.src}
								className={`${styles.avatar} ${
									picture.src === loadedSrc
										? fade
										: styles.loadingPicture
								}`}
								src={picture.src}
								alt={picture.alt}
								width={176}
								height={176}
								onLoad={() => setLoadedSrc(picture.src)}
								// A picture already in the browser's cache can finish before
								// React listens for it: then it's ready as soon as it's drawn.
								ref={(img) => {
									if (img?.complete && img.naturalWidth)
										setLoadedSrc(picture.src);
								}}
								// A picture that fails to load still ends the spinner.
								onError={() => setLoadedSrc(picture.src)}
							/>
							{picture.src !== loadedSrc && (
								<span className={styles.spinner} role="status">
									<span className="visually-hidden">
										Loading picture…
									</span>
								</span>
							)}
						</div>
						{aboutMe && slides.length > 1 && (
							<button
								type="button"
								className={`${styles.iconLink} ${styles.textLink} ${styles.button}`}
								onClick={nextSlide}
							>
								<span className={styles.linkText}>
									Skelfies
								</span>
							</button>
						)}
					</div>
				)}
				<div className={styles.heroText}>
					{/* Announced when it changes, so screen reader users hear the new text. */}
					<div id={introId} aria-live="polite">
						<h1
							key={`${mode}-name`}
							className={`${styles.name} ${fade}`}
						>
							{shown.name}
						</h1>
						<p
							key={`${mode}-role`}
							className={`${styles.role} ${fade}`}
						>
							{shown.role}
						</p>
						<p
							key={`${mode}-text`}
							className={`${styles.intro} ${fade}`}
						>
							{shown.text}
						</p>
					</div>

					<div className={styles.links}>
						<a
							className={styles.iconLink}
							href={profile.githubUrl}
							target="_blank"
							rel="noreferrer"
							aria-label="GitHub (opens in a new tab)"
							title="GitHub"
						>
							<FaGithub size={22} aria-hidden="true" />
						</a>
						<a
							className={`${styles.iconLink} ${styles.textLink}`}
							href={profile.mvgUrl}
							target="_blank"
							rel="noreferrer"
							aria-label="MVG (opens in a new tab)"
							title="MVG"
						>
							<span className={styles.linkText}>MVG</span>
						</a>
						<button
							type="button"
							className={`${styles.iconLink} ${styles.textLink} ${styles.button}`}
							aria-controls={introId}
							onClick={toggleAboutMe}
						>
							<span className={styles.linkText}>
								{aboutMe ? "Return" : "Tó"}
							</span>
						</button>
					</div>
				</div>
			</header>

			{/* Hidden while "Tó" is open, so only Tó's part shows; they fade back in on Return. */}
			{!aboutMe && (
				<div className={fade}>
					<section
						className={styles.section}
						aria-labelledby={experienceId}
					>
						<h2 className={styles.sectionTitle} id={experienceId}>
							Professional experience
						</h2>
						<p className={styles.experience}>
							{profile.experience}
						</p>
					</section>

					<section
						className={styles.section}
						aria-labelledby={exploreId}
					>
						<h2 className={styles.sectionTitle} id={exploreId}>
							Explore
						</h2>
						<ul className={styles.shortcuts}>
							{shortcuts.map(
								({ to, title, summary, icon: Icon }) => (
									<li key={to}>
										<Link
											className={styles.shortcut}
											to={to}
										>
											<Icon
												className={styles.shortcutIcon}
												size={22}
												aria-hidden="true"
											/>
											<span
												className={styles.shortcutText}
											>
												<span
													className={
														styles.shortcutTitle
													}
												>
													{title}
												</span>
												<span
													className={
														styles.shortcutSummary
													}
												>
													{summary}
												</span>
											</span>
											<ArrowRight
												className={styles.shortcutArrow}
												size={18}
												aria-hidden="true"
											/>
										</Link>
									</li>
								),
							)}
						</ul>
					</section>
				</div>
			)}
		</article>
	);
}

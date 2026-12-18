import { useId, useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useMatch } from "react-router";
import { ChevronDown, ChevronsLeft, X } from "lucide-react";
import { categoryIcons } from "@/data/categoryIcons";
import { pageIcons, projectIcon } from "@/data/projectIcons";
import type { ProjectIcon } from "@/data/projectIcons";
import {
	archiveCategoriesInUse,
	integratedProjects,
	ongoingProjects,
} from "@/data/catalog";
import { SettingsMenu } from "@/components/SettingsMenu/SettingsMenu";
import styles from "@/components/Sidebar/Sidebar.module.css";

type SidebarProps = {
	collapsed: boolean;
	onToggleCollapsed: () => void;
	mobileOpen: boolean;
	onCloseMobile: () => void;
};

type NavItemProps = {
	to: string;
	label: string;
	icon: ProjectIcon;
	collapsed: boolean;
	onNavigate: () => void;
	end?: boolean;
	folded?: boolean; // its section is folded: it hides, unless it's the page you're on
};

function NavItem({
	to,
	label,
	icon: Icon,
	collapsed,
	onNavigate,
	end,
	folded = false,
}: NavItemProps) {
	const here = useMatch({ path: to, end: end ?? false }) !== null;
	const hidden = folded && !here;
	return (
		<li
			className={hidden ? `${styles.item} ${styles.hidden}` : styles.item}
			inert={hidden}
		>
			<div className={styles.itemInner}>
				<NavLink
					to={to}
					end={end}
					title={collapsed ? label : undefined}
					onClick={onNavigate}
					className={({ isActive }) =>
						isActive
							? `${styles.link} ${styles.active}`
							: styles.link
					}
				>
					{typeof Icon === "string" ? (
						<span
							className={`${styles.icon} ${styles.logo}`}
							style={{ maskImage: `url("${Icon}")` }}
							aria-hidden="true"
						/>
					) : (
						<Icon
							className={styles.icon}
							size={20}
							aria-hidden="true"
						/>
					)}
					<span className={styles.label}>{label}</span>
				</NavLink>
			</div>
		</li>
	);
}

type GroupId = "integrated" | "ongoing" | "archived";

// The sections the visitor folded away, remembered in their browser.
const FOLDED_KEY = "sidebar-folded";

function savedFolded(): GroupId[] {
	try {
		const saved: unknown = JSON.parse(
			localStorage.getItem(FOLDED_KEY) ?? "[]",
		);
		return Array.isArray(saved)
			? saved.filter((id): id is GroupId =>
					["integrated", "ongoing", "archived"].includes(id),
				)
			: [];
	} catch {
		return [];
	}
}

type NavGroupProps = {
	title: string;
	isEmpty: boolean;
	open: boolean;
	onToggle: () => void;
	children: ReactNode;
};

// A titled section of the sidebar, separated from the one above by a line. Its title
// folds the list away and back; the link of the page you're on stays while folded. In the narrow rail only the arrow shows, with the
// title as its tooltip. The title is a button rather than a heading, so headings start
// with the page's own <h1> instead of the sidebar, which comes first in the page.
function NavGroup({ title, isEmpty, open, onToggle, children }: NavGroupProps) {
	const id = useId();
	return (
		<div className={styles.group}>
			<button
				type="button"
				className={styles.groupTitle}
				id={id}
				onClick={onToggle}
				aria-expanded={open}
				aria-controls={`${id}-list`}
				title={
					open
						? `Fold ${title.toLowerCase()}`
						: `Show ${title.toLowerCase()}`
				}
			>
				<span className={styles.groupName}>{title}</span>
				<ChevronDown
					className={styles.chevron}
					size={16}
					aria-hidden="true"
				/>
			</button>
			{isEmpty ? (
				open && <p className={styles.empty}>None right now</p>
			) : (
				<ul
					id={`${id}-list`}
					className={styles.list}
					aria-labelledby={id}
				>
					{children}
				</ul>
			)}
		</div>
	);
}

export function Sidebar({
	collapsed,
	onToggleCollapsed,
	mobileOpen,
	onCloseMobile,
}: SidebarProps) {
	const [folded, setFolded] = useState(savedFolded);
	const isOpen = (group: GroupId) => !folded.includes(group);

	function toggle(group: GroupId) {
		const next = folded.includes(group)
			? folded.filter((id) => id !== group)
			: [...folded, group];
		setFolded(next);
		try {
			localStorage.setItem(FOLDED_KEY, JSON.stringify(next));
		} catch {
			// Storage unavailable: it still folds, it just won't be remembered.
		}
	}

	const classes = [
		styles.sidebar,
		collapsed && styles.collapsed,
		mobileOpen && styles.mobileOpen,
	]
		.filter(Boolean)
		.join(" ");

	return (
		<aside id="sidebar" className={classes}>
			<button
				type="button"
				className={`${styles.iconButton} ${styles.closeMobile}`}
				onClick={onCloseMobile}
				aria-label="Close menu"
			>
				<X size={22} aria-hidden="true" />
			</button>

			<nav className={styles.nav} aria-label="Main">
				<ul className={styles.list}>
					<NavItem
						to="/"
						end
						label="Home"
						icon={pageIcons.home}
						collapsed={collapsed}
						onNavigate={onCloseMobile}
					/>
					<NavItem
						to="/notes"
						label="Personal Notes"
						icon={pageIcons.notes}
						collapsed={collapsed}
						onNavigate={onCloseMobile}
					/>
				</ul>

				<NavGroup
					title="Integrated projects"
					open={isOpen("integrated")}
					onToggle={() => toggle("integrated")}
					isEmpty={integratedProjects.length === 0}
				>
					{integratedProjects.map((project) => (
						<NavItem
							key={project.id}
							to={`/${project.slug}`}
							label={project.title}
							icon={projectIcon(project.id, "integrated")}
							collapsed={collapsed}
							onNavigate={onCloseMobile}
							folded={!isOpen("integrated")}
						/>
					))}
				</NavGroup>

				<NavGroup
					title="Ongoing projects"
					open={isOpen("ongoing")}
					onToggle={() => toggle("ongoing")}
					isEmpty={ongoingProjects.length === 0}
				>
					{ongoingProjects.map((project) => (
						<NavItem
							key={project.id}
							to={`/${project.slug}`}
							label={project.title}
							icon={projectIcon(project.id, "ongoing")}
							collapsed={collapsed}
							onNavigate={onCloseMobile}
							folded={!isOpen("ongoing")}
						/>
					))}
				</NavGroup>

				<NavGroup
					title="Archived projects"
					open={isOpen("archived")}
					onToggle={() => toggle("archived")}
					isEmpty={archiveCategoriesInUse.length === 0}
				>
					{archiveCategoriesInUse.map((category) => (
						<NavItem
							key={category.id}
							to={`/${category.id}`}
							label={category.title}
							icon={categoryIcons[category.id]}
							collapsed={collapsed}
							onNavigate={onCloseMobile}
							folded={!isOpen("archived")}
						/>
					))}
				</NavGroup>
			</nav>

			<div className={styles.footer}>
				<div className={styles.footerButtons}>
					<SettingsMenu className={styles.iconButton} />
					<NavLink
						to="/account"
						className={styles.iconButton}
						aria-label="Account"
						title="Account"
						onClick={onCloseMobile}
					>
						<pageIcons.account size={20} aria-hidden="true" />
					</NavLink>
				</div>
				<button
					type="button"
					className={`${styles.iconButton} ${styles.collapseButton}`}
					onClick={onToggleCollapsed}
					aria-controls="sidebar"
					aria-expanded={!collapsed}
					aria-label={
						collapsed ? "Expand sidebar" : "Collapse sidebar"
					}
					title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
				>
					<ChevronsLeft size={20} aria-hidden="true" />
				</button>
			</div>
		</aside>
	);
}

import type { ReactNode } from "react";
import styles from "@/components/Tag/Tag.module.css";

type TagProps = {
	children: ReactNode;
	className?: string; // for the places that restyle it, like a project card on hover
};

// A small pill with a word or two, such as one of a project's technologies.
export function Tag({ children, className }: TagProps) {
	const classes = className ? `${styles.tag} ${className}` : styles.tag;
	return <span className={classes}>{children}</span>;
}

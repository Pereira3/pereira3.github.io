import { Link } from "react-router";
import { Search } from "lucide-react";
import { notFound } from "@/data/pageLeads";
import { pageTitle } from "@/utils/pageTitle";
import page from "@/styles/Page.module.css";
import styles from "@/pages/NotFound/NotFound.module.css";

export function NotFound() {
	return (
		<article>
			<title>{pageTitle("Page not found")}</title>

			<h1 className={page.title}>
				Page not found{" "}
				<Search
					className={styles.icon}
					strokeWidth={3}
					aria-hidden="true"
				/>
			</h1>
			<p className={page.lead}>{notFound.lead}</p>
			<ul className={styles.reasons}>
				{notFound.reasons.map((reason) => (
					<li key={reason}>{reason}</li>
				))}
			</ul>
			<p className={page.actions}>
				<Link className={page.textLink} to="/">
					Go to Home
				</Link>
			</p>
		</article>
	);
}

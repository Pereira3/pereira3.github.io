import { Component, type ReactNode } from "react";
import page from "@/styles/Page.module.css";

// Catches a page that failed to show (its code couldn't be downloaded, or it threw)
// so that the menu stays and the visitor is told, instead of the whole site going
// blank. Layout gives it the address: going to another one clears the failure. (Not as
// a key, which would rebuild a page that only changes its address, like Notes.)
export class PageError extends Component<
	{ at: string; children: ReactNode },
	{ failed: boolean; at: string }
> {
	state = { failed: false, at: this.props.at };

	static getDerivedStateFromProps(
		props: { at: string },
		state: { at: string },
	) {
		return props.at === state.at ? null : { failed: false, at: props.at };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		if (!this.state.failed) return this.props.children;
		return (
			<article role="alert">
				<h1 className={page.title}>This page couldn&apos;t be shown</h1>
				<p className={page.lead}>
					Something went wrong while loading it. Check your connection
					and reload the page.
				</p>
				<p className={page.actions}>
					<button
						type="button"
						className={page.textLink}
						onClick={() => location.reload()}
					>
						Reload
					</button>
				</p>
			</article>
		);
	}
}

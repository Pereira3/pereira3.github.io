import { Suspense } from "react";
import { Navigate, Route, Routes, useParams } from "react-router";
import { Loading } from "@/components/Loading/Loading";
import { Layout } from "@/components/Layout/Layout";
import { WelcomeScreen } from "@/components/WelcomeScreen/WelcomeScreen";
import { Home } from "@/pages/Home/Home";
import { NotFound } from "@/pages/NotFound/NotFound";
import { isPlainName } from "@/utils/plainName";
import { TopLevelPage } from "@/pages/TopLevelPage";
import { projects } from "@/data/catalog";
import { AccountPage, Notes } from "@/pages/lazyPages";

// WelcomeScreen plays the welcome over the site when a visitor arrives.
// Every route renders inside Layout, which draws the sidebar.
// The matching page appears in the right-hand panel through <Outlet />.
// Most pages are small and ship in one file. Notes, Account and the integrated projects
// download separately and are fetched early, so none waits (see src/pages/lazyPages.ts).
// /projects/<repo> and /archived/<category>, the addresses before they were shortened
// (still in links shared with a "#"), go to where the page is now: a project's may have
// changed (see catalog.ts), a category's is its id.
function OldProjectAddress() {
	const { id = "" } = useParams();
	// An address can hold an encoded "/": only a plain name is sent on.
	if (!isPlainName(id)) return <NotFound />;
	const slug = projects.find((project) => project.id === id)?.slug ?? id;
	return <Navigate to={`/${slug}`} replace />;
}

function OldCategoryAddress() {
	const { id = "" } = useParams();
	if (!isPlainName(id)) return <NotFound />;
	return <Navigate to={`/${id}`} replace />;
}

export default function App() {
	return (
		<WelcomeScreen>
			<Routes>
				<Route element={<Layout />}>
					<Route index element={<Home />} />
					{/* Projects and archive categories, e.g. /locruss, /university. */}
					<Route path=":name" element={<TopLevelPage />} />
					{/* Their addresses before they were shortened. */}
					<Route
						path="projects/:id"
						element={<OldProjectAddress />}
					/>
					<Route
						path="archived/:id"
						element={<OldCategoryAddress />}
					/>
					{/* /notes/<id> opens that note, so a link to it shares just that note. One
					    route for both, so opening a note doesn't rebuild the page. */}
					<Route
						path="notes/:noteId?"
						element={
							<Suspense fallback={<Loading />}>
								<Notes />
							</Suspense>
						}
					/>
					<Route
						path="account"
						element={
							<Suspense fallback={<Loading />}>
								<AccountPage />
							</Suspense>
						}
					/>
					<Route path="*" element={<NotFound />} />
				</Route>
			</Routes>
		</WelcomeScreen>
	);
}

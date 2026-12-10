import { Suspense } from "react";
import { Route, Routes } from "react-router";
import { Loading } from "@/components/Loading/Loading";
import { Layout } from "@/components/Layout/Layout";
import { WelcomeScreen } from "@/components/WelcomeScreen/WelcomeScreen";
import { ArchivedProjects } from "@/pages/ArchivedProjects/ArchivedProjects";
import { Home } from "@/pages/Home/Home";
import { NotFound } from "@/pages/NotFound/NotFound";
import { ProjectPage } from "@/pages/ProjectPage/ProjectPage";
import { lazyNamed } from "@/utils/lazyNamed";

// The account page brings Supabase's sign-in library, so it downloads only when opened.
const AccountPage = lazyNamed(
	() => import("@/projects/AreYouHuman/AccountPage"),
	"AccountPage",
);

// WelcomeScreen plays the welcome over the site when a visitor arrives.
// Every route renders inside Layout, which draws the sidebar.
// The matching page appears in the right-hand panel through <Outlet />.
// The pages are small, so they all ship in one file: none waits on a download.
// Integrated projects are bigger and download only when opened (src/projects/registry.ts).
export default function App() {
	return (
		<WelcomeScreen>
			<Routes>
				<Route element={<Layout />}>
					<Route index element={<Home />} />
					<Route
						path="projects/:projectId"
						element={<ProjectPage />}
					/>
					<Route
						path="archived/:categoryId"
						element={<ArchivedProjects />}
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

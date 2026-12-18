import { projectAt } from "@/data/catalog";
import { integratedProjects } from "@/projects/registry";
import { lazyNamed } from "@/utils/lazyNamed";

// The pages whose code downloads separately (integrated projects are in registry.ts).

// The account page brings Supabase's sign-in library, so it downloads separately, after
// the rest of the site, to keep the first load small.
export const AccountPage = lazyNamed(
	() => import("@/projects/AreYouHuman/AccountPage"),
	"AccountPage",
);

// The notes ship with their page, so they download separately too.
export const Notes = lazyNamed(() => import("@/pages/Notes/Notes"), "Notes");

// Fetches the code of the page at this address, if it downloads separately, so it can
// draw straight away rather than show "Loading…" (see lazyNamed).
export async function preloadPage(pathname: string): Promise<void> {
	const [name] = pathname.split("/").filter(Boolean);
	if (name === "notes") return Notes.preload();
	if (name === "account") return AccountPage.preload();
	// An address that isn't valid percent-encoding (like /%) throws here; being async,
	// that rejects, and main.tsx draws the page anyway (Page not found).
	const project = name && projectAt(decodeURIComponent(name));
	if (project) await integratedProjects[project.id]?.component.preload();
}

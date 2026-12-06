import { Sparkles } from "lucide-react";
import { Tag } from "@/components/Tag/Tag";

// Marks a project made with AI tools: its repo has the topic "made-with-ai" on GitHub
// (or madeWithAi in src/projects/registry.ts, for an integrated project with no repo).
export function MadeWithAiBadge() {
	return (
		<Tag accent icon={Sparkles} title="Made with the help of AI tools">
			Made with AI
		</Tag>
	);
}

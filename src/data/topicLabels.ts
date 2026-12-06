// How each GitHub topic is shown as a technology label on the site.
// GitHub only allows lowercase letters, numbers and hyphens in topics, so names like
// "C#", "Next.js" or "Spring Boot" are written there as below, and shown as written here.
//
// To add one: put the topic on the left, exactly as on GitHub, and its label on the right.
// A topic missing from this list still shows, with each word capitalized
// ("my-tool" -> "My Tool"), and the build lists it in its output as a reminder to add it.
export const topicLabels: Record<string, string> = {
	// Languages
	c: "C",
	cpp: "C++",
	csharp: "C#",
	css: "CSS",
	dart: "Dart",
	go: "Go",
	html: "HTML",
	java: "Java",
	javascript: "JavaScript",
	kotlin: "Kotlin",
	ocaml: "OCaml",
	php: "PHP",
	python: "Python",
	rust: "Rust",
	sql: "SQL",
	swift: "Swift",
	typescript: "TypeScript",

	// Frameworks and libraries
	angular: "Angular",
	dotnet: ".NET",
	express: "Express",
	flutter: "Flutter",
	javafx: "JavaFX",
	"material-ui": "Material UI",
	nextjs: "Next.js",
	nodejs: "Node.js",
	react: "React",
	"spring-boot": "Spring Boot",
	svelte: "Svelte",
	tailwindcss: "Tailwind CSS",
	tauri: "Tauri",
	unity: "Unity",
	vite: "Vite",
	vue: "Vue",
	webassembly: "WebAssembly",
	zustand: "Zustand",

	// Data and services
	firebase: "Firebase",
	mongodb: "MongoDB",
	mysql: "MySQL",
	postgresql: "PostgreSQL",
	sqlite: "SQLite",

	// Tools and platforms
	cypress: "Cypress",
	docker: "Docker",
	"github-actions": "GitHub Actions",
	"github-pages": "GitHub Pages",
	jest: "Jest",
	llm: "LLM",
	"llama-cpp": "llama.cpp",
	windows: "Windows",
};

// The label for a topic: from the list above, or the topic with each word capitalized.
export function topicLabel(topic: string): string {
	return (
		topicLabels[topic] ??
		topic
			.split("-")
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(" ")
	);
}

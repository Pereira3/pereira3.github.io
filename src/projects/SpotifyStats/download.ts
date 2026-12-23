// Files the page makes for the visitor to keep: built in memory and handed to the
// browser's own "save" through a link. Nothing is sent anywhere.

// Offers `blob` as a download named `name` (a fixed name: never text from an export).
export function download(name: string, blob: Blob): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
	// After the browser has started the download.
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// A spreadsheet runs a cell that starts with one of these as a formula. Names come
// from an export, so such a cell gets an apostrophe in front: it then opens as text.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: string | number): string {
	let text = String(value);
	if (typeof value === "string" && FORMULA_START.test(text))
		text = `'${text}`;
	return `"${text.replaceAll('"', '""')}"`;
}

// A CSV file: every cell quoted, lines ended as the format asks, and marked as UTF-8
// so that spreadsheets read accented names right.
export function csv(header: string[], rows: (string | number)[][]): Blob {
	const lines = [header, ...rows].map((row) => row.map(cell).join(","));
	return new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], {
		type: "text/csv;charset=utf-8",
	});
}

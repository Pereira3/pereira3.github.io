// How Spotify Stats writes numbers, durations and dates, the same everywhere.
// Everything is written by hand rather than with Intl, so a figure reads the same on
// every device and a day never shifts with the browser's own time zone.
import type { ViewInfo } from "@/projects/SpotifyStats/types";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAYS_LONG = [
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
	"Sunday",
];
export const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];
export const MONTHS_LONG = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];
// "00" to "23", the hour labels of the charts.
export const HOURS = Array.from({ length: 24 }, (_, hour) =>
	String(hour).padStart(2, "0"),
);

// What stands in for a value the export doesn't have.
export const NONE = "–";

const HOUR_MS = 3_600_000;

// 1234567 -> "1,234,567". Fractions are rounded away.
export function num(n: number): string {
	return Math.round(n)
		.toString()
		.replace(/\B(?=(\d{3})+$)/g, ",");
}

// 3 -> "3 plays", 1 -> "1 play": count(3, "play"). Give the plural when it isn't
// the word with an "s".
export function count(n: number, one: string, many = `${one}s`): string {
	return `${num(n)} ${n === 1 ? one : many}`;
}

// A time as hours, for totals: "1,234 h", "12.5 h", "45 min".
export function hours(ms: number): string {
	const h = ms / HOUR_MS;
	// By the rounded figure, so 59.8 min is "1.0 h" and not "60 min".
	if (h >= 99.95) return `${num(h)} h`;
	if (Math.round(h * 60) >= 60) return `${h.toFixed(1)} h`;
	return `${Math.round(h * 60)} min`;
}

// A time in full, for one day, session or track: "3 h 12 min", "12 min", "45 s".
export function dur(ms: number): string {
	const s = Math.floor(ms / 1000);
	if (s >= 3600)
		return `${num(Math.floor(s / 3600))} h ${Math.floor((s % 3600) / 60)} min`;
	if (s >= 60) return `${Math.floor(s / 60)} min`;
	return `${s} s`;
}

// A share or rate from 0 to 1 -> "12.3%".
export function pct(rate: number): string {
	return `${(rate * 100).toFixed(1)}%`;
}

// part / whole as "12.3%", and "0.0%" when there's no whole.
export function share(part: number, whole: number): string {
	return pct(whole > 0 ? part / whole : 0);
}

// "2021-03-04" -> "4 Mar 2021". Null (no such day) gives "–"; text that isn't a day
// (the library's dates are as Spotify wrote them) is returned as it is.
export function date(day: string | null | undefined): string {
	if (!day) return NONE;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
	if (!match) return day;
	const month = MONTHS[Number(match[2]) - 1];
	return month ? `${Number(match[3])} ${month} ${match[1]}` : day;
}

// "2021-03" -> "Mar 2021".
export function month(yearMonth: string): string {
	const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
	const name = match && MONTHS[Number(match[2]) - 1];
	return name ? `${name} ${match[1]}` : yearMonth;
}

// "2021-03-04 18:30" -> "4 Mar 2021, 18:30".
export function dateTime(text: string | null | undefined): string {
	if (!text) return NONE;
	const [day, time] = text.split(" ");
	return time ? `${date(day)}, ${time}` : date(day);
}

// 8 -> "08:00–09:00", an hour of the day as the span it covers.
export function hourSpan(hour: number): string {
	return `${HOURS[hour]}:00–${HOURS[(hour + 1) % 24]}:00`;
}

// A file's size: "1.2 MB", "340 KB", "12 B".
export function bytes(n: number): string {
	// By the rounded figure, so 1,048,500 is "1.0 MB" and not "1024 KB".
	if (Math.round(n / 1024) >= 1024) return `${(n / (1 << 20)).toFixed(1)} MB`;
	if (n >= 1024) return `${Math.round(n / 1024)} KB`;
	return `${n} B`;
}

// ---- Days as "YYYY-MM-DD" text -----------------------------------------------------
// Counted in UTC so no day is ever skipped or repeated by a clock change.

const DAY_MS = 86_400_000;

// The day as a count of days since 1970, or NaN when the text isn't a day.
export function dayNumber(day: string): number {
	return Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
}

// The opposite: a count of days since 1970 -> "YYYY-MM-DD".
function dayText(dayNumber: number): string {
	return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

// The day `days` after this one (before it, when negative).
export function addDays(day: string, days: number): string {
	return dayText(dayNumber(day) + days);
}

// A day's weekday, Monday = 0 to Sunday = 6, as the engine numbers them.
export function weekdayOf(day: string): number {
	// 1 January 1970 was a Thursday (3).
	return (((dayNumber(day) + 3) % 7) + 7) % 7;
}

// Why a view can't be opened with this export.
export function reason(view: ViewInfo): string {
	return view.needsExtended
		? "Needs the extended streaming history"
		: "Not in this export";
}

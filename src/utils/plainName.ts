// Whether a part of an address is a plain page name: letters, digits, dots, dashes and
// underscores. An address can carry an encoded "/" or "\\", and a redirect built from
// one would point outside the site, which the router refuses by throwing.
export function isPlainName(name: string): boolean {
	return /^[A-Za-z0-9._-]+$/.test(name);
}

// A line-based reader of `look.css`'s token blocks: which custom property each of the brand's scheme selectors
// declares, with its value. Enough for the tests' two rules (every colour and shadow key declared in the light is
// declared in the dark, every dark key exists in the light) and for the contrast check, which reads the colours.

/** What `blocks` read: the names each scheme declares, and every declaration's value by name and scheme. */
export type Blocks = {
	/** Declared under a plain `:root`: the same in both schemes. */
	readonly root: Set<string>;
	/** Declared under the brand's light selectors (`:root[data-color-scheme="light"]`, with `:root`). */
	readonly light: Set<string>;
	/** Declared under the brand's dark selectors. */
	readonly dark: Set<string>;
	readonly values: Record<"root" | "light" | "dark", Map<string, string>>;
};

type Scheme = keyof Blocks["values"];

const DECLARATION = /^\s*(--[\w-]+):\s*(.*);\s*$/;
const OPENS = /(.*)\{\s*$/;

/** The scheme a style rule's selector declares, or null for an at-rule. */
function schemeOf(selector: string): Scheme | null {
	if (selector.startsWith("@")) return null;
	if (selector.includes('data-color-scheme="dark"') || selector.includes(":not([data-color-scheme])")) return "dark";
	if (selector.includes('data-color-scheme="light"')) return "light";
	return "root";
}

/** Whether an at-rule is a fallback query whose declarations are not the scheme's own. */
function isFallbackQuery(selector: string): boolean {
	return selector.startsWith("@") && !selector.includes("prefers-color-scheme");
}

/**
 * Reads the blocks of `css`: a line ending in `{` opens one (its selector is what precedes the brace), a `--name: value;`
 * line inside declares, a line that is only `}` closes it. A block nested in another (inside `@media`) is judged by its
 * own selector: dark when it names `data-color-scheme="dark"` or `:not([data-color-scheme])`, light otherwise.
 */
export function blocks(css: string): Blocks {
	const root = new Set<string>();
	const light = new Set<string>();
	const dark = new Set<string>();
	const values = {
		root: new Map<string, string>(),
		light: new Map<string, string>(),
		dark: new Map<string, string>(),
	};
	// Each open block: the scheme it declares for, and whether it is an at-rule that changes nothing (a query for
	// reduced transparency or support, whose declarations are not the scheme's own).
	const stack: { scheme: Scheme | null; query: boolean }[] = [];
	// A declaration may wrap over lines (the formatter breaks long values): its lines are joined until one ends in `;`.
	let pending = "";
	for (const line of css.split("\n")) {
		const text = pending === "" ? line : `${pending} ${line.trim()}`;
		const opens = OPENS.exec(text);
		if (opens !== null) {
			pending = "";
			const selector = opens[1] ?? "";
			stack.push({ scheme: schemeOf(selector), query: isFallbackQuery(selector) });
			continue;
		}
		if (text.trim() === "}") {
			pending = "";
			stack.pop();
			continue;
		}
		if (text.trim().startsWith("--") && !text.trim().endsWith(";")) {
			pending = text;
			continue;
		}
		pending = "";
		const declaration = DECLARATION.exec(text);
		// Inside a query that is not the scheme's own (reduced transparency, support), a declaration is a fallback, not
		// the scheme's value: skipped.
		const scheme = stack.some((frame) => frame.query)
			? null
			: stack.findLast((frame) => frame.scheme !== null)?.scheme;
		if (declaration === null || scheme === undefined || scheme === null) continue;
		({ root, light, dark })[scheme].add(declaration[1] ?? "");
		values[scheme].set(declaration[1] ?? "", (declaration[2] ?? "").replace(/\s+/g, " "));
	}
	return { root, light, dark, values };
}

// Lookie, checked without a browser: what the plugin declares, ships and writes. Its effect on Pi Roam's pages is
// checked by `look.browser.test.ts` on the test server; these tests read the folder, so they run everywhere `npm test` does.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { it } from "node:test";
import { blocks } from "./css.ts";

/** A file of the plugin's folder, as text. */
const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
/** The manifest, parsed. */
const manifest = () => JSON.parse(read("plugin.json"));

it("is Lookie, on by default, drawing its styles and a customizer page", () => {
	assert.equal(manifest().name, "sagmans.lookie");
	assert.equal(manifest().title, "Lookie");
	assert.equal(manifest().icon, "auto_awesome");
	assert.equal(manifest().default, "on");
	const web = read("web.tsx");
	assert.match(web, /import "\.\/look\.css"/);
	assert.match(web, /useLayoutEffect\(\(\) => applySavedLook\(\), \[\]\)/);
	assert.match(web, /pageHold\(self, LookieLookHold\)/);
	assert.match(web, /self\.contribute\(Translations, lookieMessages\.translations\)/);
	assert.match(web, /appView\(self, \{[^}]*id: LookieApp, title: lookieMessages\.message\("app"\)/);
	assert.doesNotMatch(web, /self\.contribute\((PageRoot|Components)/);
	assert.match(read("plugin.ts"), /lookiePlugin = plugin\("sagmans\.lookie"\)/);
	for (const file of ["customize.ts", "customizer.tsx", "customizer.css"]) {
		assert.ok(JSON.parse(read("package.json")).files.includes(file), `package.json ships ${file}`);
	}
});

it("look.css has its six sections in order", () => {
	const css = read("look.css");
	const markers = [
		"/* fonts */",
		"/* tokens: light */",
		"/* tokens: dark */",
		"/* materials */",
		"/* controls */",
		"/* fallbacks */",
	];
	const at = markers.map((marker) => css.indexOf(marker));
	assert.ok(
		at.every((index) => index >= 0),
		"every section marker present",
	);
	assert.deepEqual(
		at,
		[...at].sort((a, b) => a - b),
		"sections in order",
	);
});

it("ships four OpenMono faces, each declared and small, with the licence", () => {
	const files = readdirSync(new URL("../fonts/", import.meta.url))
		.filter((name) => name.endsWith(".woff2"))
		.sort();
	assert.deepEqual(files, [
		"openmono-400-italic.woff2",
		"openmono-400-upright.woff2",
		"openmono-500-upright.woff2",
		"openmono-600-upright.woff2",
	]);
	assert.ok(existsSync(new URL("../fonts/OFL.txt", import.meta.url)), "OFL.txt beside the fonts");
	let total = 0;
	for (const name of files) {
		const size = statSync(new URL(`../fonts/${name}`, import.meta.url)).size;
		assert.ok(size > 20_000 && size < 60_000, `${name} between 20 and 60 KB, got ${size}`);
		total += size;
	}
	assert.ok(total < 220_000, `four files under 220 KB together, got ${total}`);
	const faces = [...read("look.css").matchAll(/@font-face\s*\{([^}]*)\}/g)].map((match) => match[1]);
	assert.equal(faces.length, 4, "four @font-face rules");
	for (const face of faces) {
		assert.match(face, /font-family:\s*"OpenMono"/);
		assert.match(face, /font-stretch:\s*100%/);
		assert.match(face, /font-display:\s*swap/);
		const src = /url\("\.\/fonts\/([^"]+)"\)/.exec(face)?.[1];
		assert.ok(src !== undefined && files.includes(src), `src is a shipped file: ${src}`);
	}
});

/** Whether `look.css` declares the custom property `name` as `value` (whitespace between them free). */
const declares = (css: string, name: string, value: string) =>
	new RegExp(`${name.replace(/[-]/g, "\\-")}:\\s*${value.replace(/[()*]/g, "\\$&")};`).test(css);

it("sets the interface and code in OpenMono, with no tracking and heavier headings", () => {
	const css = read("look.css");
	const stack = '"OpenMono", ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
	assert.ok(
		declares(css, "--primitive-font-family-sans-serif", stack),
		"the sans-serif primitive is the OpenMono stack",
	);
	assert.ok(declares(css, "--semantic-font-family-ui", "var(--primitive-font-family-sans-serif)"), "UI family");
	assert.ok(
		declares(css, "--primitive-font-family-mono", "var(--primitive-font-family-sans-serif)"),
		"mono primitive",
	);
	assert.ok(declares(css, "--semantic-font-family-code", "var(--primitive-font-family-mono)"), "code family");
	for (const token of [
		"ui-primary",
		"ui-secondary",
		"ui-tertiary",
		"ui-label",
		"ui-lead",
		"code-primary",
		"code-secondary",
		...[1, 2, 3, 4, 5, 6].map((level) => `heading-app-${level}`),
	]) {
		assert.ok(declares(css, `--semantic-typography-${token}-letter-spacing`, "0"), `${token} untracked`);
	}
	for (const level of [1, 2, 3, 4, 5, 6]) {
		assert.ok(
			declares(css, `--semantic-typography-heading-app-${level}-font-weight`, "600"),
			`heading ${level} at 600`,
		);
	}
	assert.ok(declares(css, "-webkit-font-smoothing", "antialiased"), "the body is antialiased");
});

it("moves every spacing and radius token one step up, and the backdrop blur to 16px", () => {
	const css = read("look.css");
	// Token -> value in rem, as Lookie's Balanced strength sets it (design §7.3).
	const expected: Record<string, string> = {
		"radius-small": "0.625",
		"radius-medium": "0.875",
		"radius-large": "1.25",
		"space-padding-x-small": "0.375",
		"space-padding-small": "0.5",
		"space-padding-medium": "0.75",
		"space-padding-large": "1",
		"space-padding-x-large": "1.5",
		"space-padding-xx-large": "2",
		"space-padding-xxx-large": "3",
		"space-padding-xxxx-large": "4",
		"space-control-padding-inline-x-small": "0.375",
		"space-control-padding-inline-small": "0.625",
		"space-control-padding-inline-medium": "0.875",
		"space-control-padding-inline-large": "1.25",
		"space-control-padding-block-small": "0.375",
		"space-control-padding-block-medium": "0.5",
		"space-control-padding-block-large": "0.625",
		"space-gap-x-small": "0.375",
		"space-gap-small": "0.625",
		"space-gap-medium": "1.25",
		"space-gap-large": "1.75",
		"space-gap-x-large": "2.5",
		"space-flow-x-small": "0.75",
		"space-flow-small": "1.5",
		"space-flow-medium": "2",
		"space-flow-large": "3",
		"space-flow-x-large": "4",
		"blur-backdrop": "1",
	};
	for (const [token, value] of Object.entries(expected)) {
		assert.ok(declares(css, `--semantic-dimension-${token}`, `${value}rem`), `${token} is ${value}rem`);
	}
	assert.ok(
		declares(css, "--semantic-dimension-radius-default", "var(--semantic-dimension-radius-medium)"),
		"the default radius follows the medium",
	);
});

/** The token sections of `look.css`: everything before the materials, where the scheme blocks live. */
const tokenSections = () => read("look.css").slice(0, read("look.css").indexOf("/* materials */"));

it("out-specifies the brand's own token blocks, so nothing depends on the order of stylesheets", () => {
	// The brand declares its defaults under a single `:root`; every token block here doubles it. The rules that target
	// an element below the root (`:root header`, `:root [class*=…]`) already outrank a class.
	// A token block's selector line names the root alone (no descendant): `:root… {` or `:root…,` at the line's end.
	const selectors = read("look.css")
		.split("\n")
		.filter((line) => /^\s*:root\S*(?: \{|,)$/.test(line));
	assert.ok(selectors.length >= 6, `the token block selectors are found (${selectors.length})`);
	assert.deepEqual(
		selectors.filter((line) => !/^\s*:root:root/.test(line)),
		[],
		"every token block's selector starts with the doubled :root",
	);
});

it("declares every colour and shadow key in both schemes, with the materials of the Balanced strength", () => {
	const { light, dark, values } = blocks(tokenSections());
	// The light colour block declares colour, shadow and material keys only, and the dark blocks declare the same keys.
	assert.ok(
		[...light].every((key) => /^--(semantic-(color|shadow)-|look-)/.test(key)),
		"the light colour block holds colour, shadow and material keys only",
	);
	assert.deepEqual(
		[...light].filter((key) => !dark.has(key)),
		[],
		"every key of the light colour block is in the dark",
	);
	assert.deepEqual(
		[...dark].filter((key) => !light.has(key)),
		[],
		"every dark key is also declared in the light",
	);
	// Materials: 85 % glass for the window sheet and chrome, near-opaque for what floats.
	assert.equal(values.light.get("--look-alpha-chrome"), "0.85");
	assert.equal(values.light.get("--look-alpha-float"), "0.94");
	assert.equal(values.dark.get("--look-alpha-chrome"), "0.85");
	// Dark floats are as opaque as light ones: the contrast check (scripts/contrast.ts) needs 4.5:1 for secondary
	// text over white content seen through the material.
	assert.equal(values.dark.get("--look-alpha-float"), "0.94");
	assert.deepEqual(
		[values.light.get("--look-wallpaper"), values.dark.get("--look-wallpaper")],
		['url("./images/wallpaper-light.svg")', 'url("./images/wallpaper-dark.svg")'],
		"a wallpaper per scheme",
	);
	for (const scheme of ["light", "dark"] as const) {
		const file = /url\("\.\/images\/([^"]+)"\)/.exec(values[scheme].get("--look-wallpaper") ?? "")?.[1];
		assert.ok(
			file !== undefined && existsSync(new URL(`../images/${file}`, import.meta.url)),
			`${scheme} wallpaper ships`,
		);
	}
	assert.equal(values.root.get("--look-blur"), "24px");
	// The surfaces are the materials: the chrome's alpha and the shared hue, never literals beside them.
	assert.equal(
		values.light.get("--semantic-color-background-surface"),
		"oklch(100% var(--look-chroma) var(--look-hue) / var(--look-alpha-chrome))",
	);
	assert.equal(
		values.dark.get("--semantic-color-background-surface"),
		"oklch(27% var(--look-chroma) var(--look-hue) / var(--look-alpha-chrome))",
	);
	assert.match(values.dark.get("--semantic-shadow-popup") ?? "", /0 12px 32px/);
});

it("names only tokens that exist, so no declaration silently falls back to its initial value", () => {
	// A `var()` that names nothing makes its declaration invalid at computed-value time: the property becomes `unset`,
	// quietly (a padding of 0 where 8 px was meant). Every name Lookie uses is declared by Lookie or by the brand.
	const lookie = blocks(read("look.css"));
	const brand = blocks(read("node_modules/@earendil-works/design-tokens/dist/pi/tokens.css"));
	const declared = new Set([
		...lookie.root,
		...lookie.light,
		...lookie.dark,
		...brand.root,
		...brand.light,
		...brand.dark,
	]);
	const used = new Set([...read("look.css").matchAll(/var\((--[\w-]+)/g)].map((match) => match[1] ?? ""));
	assert.deepEqual([...used].filter((name) => !declared.has(name)).sort(), [], "every var() names a declared token");
});

it("names only real tokens in the customizer stylesheet", () => {
	// The customizer page may use Lookie's tokens, the brand's tokens and Elanor's own semantic tokens; nothing else.
	const css = read("customizer.css");
	const sources = [
		read("look.css"),
		css,
		read("node_modules/@earendil-works/design-tokens/dist/pi/tokens.css"),
		read("node_modules/@earendil-works/elanor-react/dist/elanor.min.css"),
	];
	const declared = new Set(
		sources.flatMap((text) => [...text.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1] ?? "")),
	);
	const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1] ?? ""));
	assert.deepEqual([...used].filter((name) => !declared.has(name)).sort(), [], "every var() names a declared token");
});

it("gives every material an opaque fallback, twice, by re-valuing tokens only", () => {
	// Comments stripped first: a comment before a rule would otherwise read as part of its selector.
	const css = read("look.css").replace(/\/\*[\s\S]*?\*\//g, "");
	assert.match(css, /:root \[data-frame\] > header\[data-title-bar\]:not\(\[data-top-bar="row"\]\) \{/);
	assert.match(css, /:root \[data-frame\] > main \{\n\tbackground: var\(--look-material\);\n\tbox-shadow:/);
	assert.doesNotMatch(
		/:root \[data-frame\] > main \{[^}]*\}/.exec(css)?.[0] ?? "",
		/backdrop-filter/,
		"the window sheet carries no backdrop-filter, so fixed descendants stay viewport-positioned",
	);
	assert.match(
		css,
		/:root \[data-tour-frame\],\s*:root \[data-tour-away\] \{\n\tbackground-color: var\(--semantic-color-background-canvas\);/,
		"onboarding and Away keep an opaque canvas under the transparent frame",
	);
	for (const [name, opening] of [
		["reduced transparency", "@media (prefers-reduced-transparency: reduce) {"],
		["no backdrop-filter", "@supports not (backdrop-filter: blur(1px)) {"],
	] as const) {
		const start = css.indexOf(opening);
		assert.ok(start >= 0, `${name}: the block is there`);
		const block = css.slice(start + opening.length, css.indexOf("\n}\n", start));
		assert.ok(block.length > 0, `${name}: the block has a body`);
		// Every fallback re-values the same tokens on all four colour-scheme roots, so every surface built from them
		// (sheet, title bar, rail, composer, floats, footer pills, meter, Elanor's own fills) goes solid at once.
		assert.match(
			block,
			/:root:root,\s*:root:root\[data-color-scheme="light"\],\s*:root:root\[data-color-scheme="dark"\],\s*:root:root:not\(\[data-color-scheme\]\) \{/,
			`${name}: all four scheme roots are covered`,
		);
		const expected: Record<string, string> = {
			"--look-backdrop": "none",
			"--look-material": "var(--look-material-opaque)",
			"--look-material-float": "var(--look-material-float-opaque)",
			"--look-rail-tint": "transparent",
			"--look-chip": "var(--look-chip-opaque)",
			"--look-chip-hover": "var(--look-chip-hover-opaque)",
			"--look-field": "var(--look-field-opaque)",
			"--look-field-hover": "var(--look-field-hover-opaque)",
			"--look-track": "var(--look-track-opaque)",
			"--semantic-color-background-surface": "var(--look-material-opaque)",
			"--semantic-color-background-fill-secondary": "var(--look-fill-opaque)",
			"--semantic-color-background-fill-secondary-hover": "var(--look-fill-hover-opaque)",
			"--semantic-color-background-fill-secondary-active": "var(--look-fill-active-opaque)",
		};
		for (const [token, value] of Object.entries(expected)) {
			assert.ok(block.includes(`${token}: ${value};`), `${name}: ${token} is ${value}`);
		}
		assert.doesNotMatch(
			block,
			/\[data-frame\]|\[class\*=|background:/,
			`${name}: only tokens, no restated surface rules`,
		);
	}
});

it("declares the dark tokens once, in two identical blocks", () => {
	// The brand declares dark twice (a page that names its scheme, a page that follows the system's); so does Lookie,
	// and the two must not drift. `blocks` reads them as one set, so the text is compared directly.
	const css = tokenSections();
	const bodies = [
		...css.matchAll(/:root:root(?:\[data-color-scheme="dark"\]|:not\(\[data-color-scheme\]\)) \{\n([^}]*)\}/g),
	].map((match) => (match[1] ?? "").replaceAll(/^\s+/gm, ""));
	assert.equal(bodies.length, 2, "two dark blocks");
	assert.equal(bodies[0], bodies[1], "the two dark blocks declare the same, in the same order");
});

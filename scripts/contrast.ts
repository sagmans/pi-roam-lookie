// Lookie's contrast check: WCAG 2.x contrast ratios for the colour pairs the look creates, computed from the token
// values rather than measured in a browser, so `npm test` can run it without Chromium. The colour math is written out
// (the oklab matrices, the sRGB transfer, source-over) to keep the plugin free of a colour-math dependency.
//
// Colours enter as `oklch(L C H / A)` (lightness in percent or 0..1, optional alpha) or `#rgb`/`#rrggbb`, and live as
// `{ l, c, h, a }`. Compositing follows the browser: translucent colours are blended in gamma-encoded sRGB, the space
// an 8-bit sRGB page is painted in, so each ratio is the one a person sees. Run directly (`node scripts/contrast.ts`)
// it prints the table of pairs for both schemes.

import { pathToFileURL } from "node:url";
import { type Blocks, blocks } from "../test/css.ts";

/** A colour in oklch: lightness 0..1, chroma, hue in degrees, alpha 0..1. */
export type Color = { l: number; c: number; h: number; a: number };

/** Gamma-encoded sRGB, each channel 0..1. */
type Rgb = { r: number; g: number; b: number };

export type Scheme = "light" | "dark";

/** Token name → raw value, as a stylesheet declares it (`var()` references unresolved). */
export type Declarations = Record<string, string>;

/**
 * A pair the look is held to; `over` is the content composited beneath a translucent `bg` before the ratio, and
 * `under` lists further layers nearest-first (panel, sheet, backdrop) beneath `bg` for a stack of translucent glass.
 */
export type Pair = { name: string; fg: string; bg: string; over?: string; under?: readonly string[]; min: number };

/** One pair's result: `fg` and `bg` as written (token names), the ratio, and whether it clears `min`. */
export type Row = { name: string; scheme: Scheme; fg: string; bg: string; min: number; ratio: number; pass: boolean };

const OKLCH = /^oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** A number that may be a percentage, as 0..1. */
const fraction = (digits: string) => clamp01(Number(digits.replace("%", "")) / (digits.endsWith("%") ? 100 : 1));

/** Parses an `oklch()` or hex colour; percentages (lightness, alpha) become 0..1. */
export function parse(input: string): Color {
	const source = input.trim();
	const hex = HEX.exec(source);
	if (hex !== null) {
		const short = hex[1] ?? "";
		const digits = short.length === 3 ? [...short].map((d) => d + d).join("") : short;
		const channel = (at: number) => Number.parseInt(digits.slice(at, at + 2), 16) / 255;
		return toOklch({ r: channel(0), g: channel(2), b: channel(4) });
	}
	const oklch = OKLCH.exec(source);
	if (oklch === null) throw new TypeError(`not a colour: ${source}`);
	return {
		l: source.includes("%") ? fraction(`${oklch[1] ?? ""}%`) : clamp01(Number(oklch[1])),
		c: Number(oklch[2]),
		h: Number(oklch[3]),
		a: oklch[4] === undefined ? 1 : fraction(oklch[4]),
	};
}

/** Linear sRGB from oklch through oklab: Björn Ottosson's reference matrices. Channels may leave 0..1 (out of gamut). */
export function toLinearSrgb({ l, c, h }: Color): Rgb {
	const radians = (h * Math.PI) / 180;
	const a = c * Math.cos(radians);
	const b = c * Math.sin(radians);
	const ll = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const mm = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const ss = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return {
		r: 4.0767416621 * ll - 3.3077115913 * mm + 0.2309699292 * ss,
		g: -1.2684380046 * ll + 2.6097574011 * mm - 0.3413193965 * ss,
		b: -0.0041960863 * ll - 0.7034186147 * mm + 1.707614701 * ss,
	};
}

/** Oklch from gamma-encoded sRGB: the inverse of `toLinearSrgb` (linear light, LMS, oklab). Opaque. */
export function toOklch({ r, g, b }: Rgb): Color {
	const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
	const [rr, gg, bb] = [decode(r), decode(g), decode(b)];
	const l_ = Math.cbrt(0.4122214708 * rr + 0.5363325363 * gg + 0.0514459929 * bb);
	const m_ = Math.cbrt(0.2119034982 * rr + 0.6806995451 * gg + 0.1073969566 * bb);
	const s_ = Math.cbrt(0.0883024619 * rr + 0.2817188376 * gg + 0.6299787005 * bb);
	const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
	const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
	const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
	return { l, c: Math.hypot(a, okB), h: ((Math.atan2(okB, a) * 180) / Math.PI + 360) % 360, a: 1 };
}

const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** A colour as a screen shows it: gamma-encoded sRGB, each channel clamped to the display's gamut. */
function shown(color: Color): Rgb {
	const { r, g, b } = toLinearSrgb(color);
	return { r: encode(clamp01(r)), g: encode(clamp01(g)), b: encode(clamp01(b)) };
}

/** Source-over: `top` at its alpha over `under`, blended in gamma-encoded sRGB as an 8-bit page is painted. */
export function composite(top: Color, under: Color): Color {
	const t = shown(top);
	const u = shown(under);
	const mix = (x: number, y: number) => x * top.a + y * (1 - top.a);
	return toOklch({ r: mix(t.r, u.r), g: mix(t.g, u.g), b: mix(t.b, u.b) });
}

/** WCAG 2.x relative luminance of a colour (out-of-gamut channels clamped). */
export function luminance(color: Color): number {
	const { r, g, b } = toLinearSrgb(color);
	return 0.2126 * clamp01(r) + 0.7152 * clamp01(g) + 0.0722 * clamp01(b);
}

/** The WCAG 2.x contrast ratio of two opaque colours, 1..21. */
export function contrast(fg: Color, bg: Color): number {
	const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

/** A `var(--name)` reference inside a value; its fallback, if any, is ignored (neither stylesheet declares one). */
const REFERENCE = /var\((--[\w-]+)(?:,[^()]*)?\)/g;

/**
 * A token's value for a scheme with every `var()` reference replaced, read through the declaration maps in order
 * (the first that declares a token wins: Lookie's scheme block, Lookie's root block, then the brand's).
 */
export function resolve(name: string, maps: readonly Declarations[]): string {
	const seen = new Set<string>();
	const valueFor = (token: string): string => {
		if (seen.has(token)) throw new Error(`circular token ${token}`);
		seen.add(token);
		const raw = maps.map((declarations) => declarations[token]).find((value) => value !== undefined);
		if (raw === undefined) throw new Error(`no value for ${token}`);
		return raw.trim().replace(REFERENCE, (_match, inner: string) => valueFor(inner));
	};
	return valueFor(name);
}

/** The declaration maps a scheme reads through, from the two stylesheets' blocks. */
export function mapsFrom(lookie: Blocks, brand: Blocks, scheme: Scheme): Declarations[] {
	return [
		Object.fromEntries(lookie.values[scheme]),
		Object.fromEntries(lookie.values.root),
		Object.fromEntries(brand.values[scheme]),
		Object.fromEntries(brand.values.root),
	];
}

const TOKENS = {
	canvas: "--semantic-color-background-canvas",
	surface: "--semantic-color-background-surface",
	fill: "--semantic-color-background-fill-secondary",
	float: "--look-material-float",
	chip: "--look-chip",
	chipHover: "--look-chip-hover",
	field: "--look-field",
	fieldHover: "--look-field-hover",
	track: "--look-track",
	wallpaperBase: "--look-wallpaper-base",
	meterFill: "--semantic-color-background-fill-primary",
	meterWarning: "--semantic-color-border-warning",
	meterNegative: "--semantic-color-border-negative",
	text: "--semantic-color-text-primary",
	textSecondary: "--semantic-color-text-secondary",
	link: "--semantic-color-text-link",
	border: "--semantic-color-border-primary",
} as const;

/** The layers under a footer control: the composer panel on the window sheet, over a worst-case white backdrop. */
const FOOTER_ON_WHITE = [TOKENS.surface, TOKENS.surface, "#fff"] as const;
/** The same stack over the scheme's canvas, the other bound a translucent control can sit on. */
const FOOTER_ON_CANVAS = [TOKENS.surface, TOKENS.surface, TOKENS.canvas] as const;
/** The context meter's groove sits on its glass pill, on the composer panel, on the window sheet, over the wallpaper. */
const METER_STACK = [TOKENS.chip, TOKENS.surface, TOKENS.surface, TOKENS.wallpaperBase] as const;

/**
 * The pairs the look is held to. Text needs 4.5:1 (AA for body text); a border that alone carries meaning, 3:1.
 * Hairlines (`border-secondary`) are decoration (the brand's own are fainter) and are not listed. `over` takes the
 * ratio against the worst case: black and white content beneath a floating surface, the canvas beneath the surfaces.
 */
export const PAIRS: readonly Pair[] = [
	{ name: "text on canvas", fg: TOKENS.text, bg: TOKENS.canvas, min: 4.5 },
	{ name: "secondary text on canvas", fg: TOKENS.textSecondary, bg: TOKENS.canvas, min: 4.5 },
	{ name: "text on surface over canvas", fg: TOKENS.text, bg: TOKENS.surface, over: TOKENS.canvas, min: 4.5 },
	{
		name: "secondary text on surface over canvas",
		fg: TOKENS.textSecondary,
		bg: TOKENS.surface,
		over: TOKENS.canvas,
		min: 4.5,
	},
	{ name: "text on fill-secondary over canvas", fg: TOKENS.text, bg: TOKENS.fill, over: TOKENS.canvas, min: 4.5 },
	{
		name: "secondary text on fill-secondary over canvas",
		fg: TOKENS.textSecondary,
		bg: TOKENS.fill,
		over: TOKENS.canvas,
		min: 4.5,
	},
	{ name: "text on float over black", fg: TOKENS.text, bg: TOKENS.float, over: "#000", min: 4.5 },
	{ name: "text on float over white", fg: TOKENS.text, bg: TOKENS.float, over: "#fff", min: 4.5 },
	{ name: "secondary text on float over black", fg: TOKENS.textSecondary, bg: TOKENS.float, over: "#000", min: 4.5 },
	{ name: "secondary text on float over white", fg: TOKENS.textSecondary, bg: TOKENS.float, over: "#fff", min: 4.5 },
	{ name: "link on surface over canvas", fg: TOKENS.link, bg: TOKENS.surface, over: TOKENS.canvas, min: 4.5 },
	{ name: "border on canvas", fg: TOKENS.border, bg: TOKENS.canvas, min: 3 },
	{ name: "border on surface over canvas", fg: TOKENS.border, bg: TOKENS.surface, over: TOKENS.canvas, min: 3 },
	{ name: "text on chip over white", fg: TOKENS.text, bg: TOKENS.chip, under: FOOTER_ON_WHITE, min: 4.5 },
	{
		name: "secondary text on chip over white",
		fg: TOKENS.textSecondary,
		bg: TOKENS.chip,
		under: FOOTER_ON_WHITE,
		min: 4.5,
	},
	{ name: "text on chip over canvas", fg: TOKENS.text, bg: TOKENS.chip, under: FOOTER_ON_CANVAS, min: 4.5 },
	{
		name: "secondary text on chip over canvas",
		fg: TOKENS.textSecondary,
		bg: TOKENS.chip,
		under: FOOTER_ON_CANVAS,
		min: 4.5,
	},
	{ name: "text on hovered chip over white", fg: TOKENS.text, bg: TOKENS.chipHover, under: FOOTER_ON_WHITE, min: 4.5 },
	{
		name: "secondary text on hovered chip over white",
		fg: TOKENS.textSecondary,
		bg: TOKENS.chipHover,
		under: FOOTER_ON_WHITE,
		min: 4.5,
	},
	{
		name: "text on hovered chip over canvas",
		fg: TOKENS.text,
		bg: TOKENS.chipHover,
		under: FOOTER_ON_CANVAS,
		min: 4.5,
	},
	{
		name: "secondary text on hovered chip over canvas",
		fg: TOKENS.textSecondary,
		bg: TOKENS.chipHover,
		under: FOOTER_ON_CANVAS,
		min: 4.5,
	},
	{ name: "text on field over white", fg: TOKENS.text, bg: TOKENS.field, under: FOOTER_ON_WHITE, min: 4.5 },
	{
		name: "secondary text on field over white",
		fg: TOKENS.textSecondary,
		bg: TOKENS.field,
		under: FOOTER_ON_WHITE,
		min: 4.5,
	},
	{
		name: "text on hovered field over white",
		fg: TOKENS.text,
		bg: TOKENS.fieldHover,
		under: FOOTER_ON_WHITE,
		min: 4.5,
	},
	{
		name: "secondary text on hovered field over white",
		fg: TOKENS.textSecondary,
		bg: TOKENS.fieldHover,
		under: FOOTER_ON_WHITE,
		min: 4.5,
	},
	{ name: "text on field over canvas", fg: TOKENS.text, bg: TOKENS.field, under: FOOTER_ON_CANVAS, min: 4.5 },
	{
		name: "secondary text on field over canvas",
		fg: TOKENS.textSecondary,
		bg: TOKENS.field,
		under: FOOTER_ON_CANVAS,
		min: 4.5,
	},
	{
		name: "text on hovered field over canvas",
		fg: TOKENS.text,
		bg: TOKENS.fieldHover,
		under: FOOTER_ON_CANVAS,
		min: 4.5,
	},
	{
		name: "secondary text on hovered field over canvas",
		fg: TOKENS.textSecondary,
		bg: TOKENS.fieldHover,
		under: FOOTER_ON_CANVAS,
		min: 4.5,
	},
	// WCAG 1.4.11: the meter's fill against its groove must be 3:1; on a narrow composer it is the only readout.
	{ name: "context meter fill on track", fg: TOKENS.meterFill, bg: TOKENS.track, under: METER_STACK, min: 3 },
	{ name: "context meter warning on track", fg: TOKENS.meterWarning, bg: TOKENS.track, under: METER_STACK, min: 3 },
	{ name: "context meter negative on track", fg: TOKENS.meterNegative, bg: TOKENS.track, under: METER_STACK, min: 3 },
];

/** A pair's colour: a token name is resolved through the maps, anything else is a literal colour. */
const colourOf = (name: string, maps: readonly Declarations[]) =>
	parse(name.startsWith("--") ? resolve(name, maps) : name);

/** Every pair's ratio for a scheme. */
export function report(scheme: Scheme, maps: readonly Declarations[]): Row[] {
	return PAIRS.map((pair) => {
		const fg = colourOf(pair.fg, maps);
		// Composite bottom-up: the farthest opaque layer first, then each translucent layer above it, then the
		// pair's own background on top. `composite(top, under)` paints `top` over an opaque `under`.
		let bg = colourOf(pair.bg, maps);
		const layers = [...(pair.over === undefined ? [] : [pair.over]), ...(pair.under ?? [])];
		if (pair.over !== undefined) {
			bg = composite(bg, colourOf(pair.over, maps));
		} else if (pair.under !== undefined && pair.under.length > 0) {
			const bottom = pair.under.at(-1) ?? pair.under[0] ?? "";
			let stack = colourOf(bottom, maps);
			for (let i = pair.under.length - 2; i >= 0; i--) {
				const layer = pair.under[i] ?? "";
				stack = composite(colourOf(layer, maps), stack);
			}
			bg = composite(bg, stack);
		}
		const ratio = contrast(fg, bg);
		return {
			name: pair.name,
			scheme,
			fg: pair.fg,
			bg: layers.length === 0 ? pair.bg : `${pair.bg} over ${layers.join(" over ")}`,
			min: pair.min,
			ratio,
			pass: ratio >= pair.min,
		};
	});
}

// Run directly, it prints the table of pairs for both schemes, reading the values from the two stylesheets.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const { readFileSync } = await import("node:fs");
	const here = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
	const lookie = blocks(here("../look.css"));
	const brand = blocks(here("../node_modules/@earendil-works/design-tokens/dist/pi/tokens.css"));
	console.log("| pair | scheme | fg | bg | min | ratio |");
	console.log("| --- | --- | --- | --- | --- | --- |");
	for (const scheme of ["light", "dark"] as const) {
		for (const row of report(scheme, mapsFrom(lookie, brand, scheme))) {
			console.log(
				`| ${row.name} | ${scheme} | \`${row.fg}\` | \`${row.bg}\` | ${row.min} | ${row.ratio.toFixed(2)} ${row.pass ? "✓" : "✗"} |`,
			);
		}
	}
}

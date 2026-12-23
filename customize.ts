// The saved Lookie look: what the customizer page writes and every page reads on load. Kept in the browser's
// localStorage (one key, one JSON value) because a look is personal to this browser and the uploaded wallpaper can be
// large; applying it sets only Lookie's own custom properties on the root, so turning the plugin off or resetting
// leaves Pi Roam's own stylesheet untouched. Every value read back is validated here: storage is untrusted input.

/** How the wallpaper behind the glass is painted: the bundled scheme wallpaper, a colour, a soft radial gradient, an
 * uploaded image, or four corner colours blended across the rectangle. */
export type LookMode = "default" | "solid" | "gradient" | "image" | "corners";

/** Every wallpaper mode, in the order the customizer lists them. */
export const LOOK_MODES: readonly LookMode[] = ["default", "solid", "gradient", "image", "corners"];

/** A corner-blend palette in reading order: top left, top right, bottom left, bottom right. */
export type CornerColors = readonly [topLeft: string, topRight: string, bottomLeft: string, bottomRight: string];

/** The index of one corner colour in a corner-blend palette. */
export type CornerIndex = 0 | 1 | 2 | 3;

/** The whole saved look. `base` is the solid colour, gradient centre, corner-blend fallback or image fallback;
 * `corner` is the radial gradient's outer colour; `corners` are the four corner-blend colours; `image` is a
 * validated raster data URL. */
export type LookieLook = {
	readonly mode: LookMode;
	readonly base: string;
	readonly corner: string;
	readonly corners: CornerColors;
	readonly image: string | null;
	readonly alpha: number;
};

/** The custom properties a look overrides on the root. */
export type LookStyle = {
	readonly wallpaper: string | null;
	readonly size: string | null;
	readonly base: string | null;
	readonly alpha: string;
};

/** The key in localStorage; namespaced by the plugin so nothing else collides. */
export const LOOK_STORAGE_KEY = "sagmans.lookie.look";

/** The built-in look: bundled wallpaper, 85 % glass. Chosen colours are a starting palette for the pickers. */
export const DEFAULT_LOOK: LookieLook = {
	mode: "default",
	base: "#24345f",
	corner: "#b44d8a",
	corners: ["#1b2a5e", "#2b6f86", "#5b3c9e", "#b44d8a"],
	image: null,
	alpha: 0.85,
};

const COLOR = /^#[0-9a-fA-F]{6}$/;
// Only raster images: an SVG data URL could carry script and is never worth the risk in a CSS url().
const IMAGE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
// The stored data URL is bounded so one wallpaper cannot exhaust the shared origin storage quota.
export const IMAGE_MAX_CHARS = 2_000_000;
export const ALPHA_MIN = 0.5;
export const ALPHA_MAX = 1;
// The corner blend is a 100x100 SVG stretched to the wallpaper rectangle; other modes keep `cover` from look.css.
export const CORNER_WALLPAPER_SIZE = "100% 100%";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The radial gradient recipe shared by the root wallpaper and the page's preview swatch. */
export const gradientOf = (base: string, corner: string) =>
	`radial-gradient(circle at 50% 50%, ${base} 0%, ${corner} 100%)`;

/** The four-corner bilinear blend as an SVG data URL: horizontal gradients for the top and bottom rows, the top row
 * masked vertically over the bottom row, so all four picked colours meet without a seam. */
export const cornerBlendOf = (corners: CornerColors) => {
	const [topLeft, topRight, bottomLeft, bottomRight] = corners;
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">' +
		"<defs>" +
		`<linearGradient id="t" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${topLeft}"/><stop offset="1" stop-color="${topRight}"/></linearGradient>` +
		`<linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${bottomLeft}"/><stop offset="1" stop-color="${bottomRight}"/></linearGradient>` +
		'<linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>' +
		'<mask id="m"><rect width="100" height="100" fill="url(#v)"/></mask>' +
		"</defs>" +
		'<rect width="100" height="100" fill="url(#b)"/>' +
		'<rect width="100" height="100" fill="url(#t)" mask="url(#m)"/>' +
		"</svg>";
	return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/** The average of the four corner colours, used as the solid base while the gradient image paints. */
const averageOf = (corners: CornerColors) => {
	let red = 0;
	let green = 0;
	let blue = 0;
	for (const color of corners) {
		red += Number.parseInt(color.slice(1, 3), 16);
		green += Number.parseInt(color.slice(3, 5), 16);
		blue += Number.parseInt(color.slice(5, 7), 16);
	}
	const byte = (value: number) =>
		Math.round(value / corners.length)
			.toString(16)
			.padStart(2, "0");
	return `#${byte(red)}${byte(green)}${byte(blue)}`;
};

/** A colour from storage, or the fallback when it is not a six-digit hex colour. */
const colorOr = (value: unknown, fallback: string) =>
	typeof value === "string" && COLOR.test(value) ? value : fallback;

/** Reads a stored JSON value back into a safe look; anything missing or malformed falls back per field. */
export function readLook(raw: string | null): LookieLook {
	if (raw === null) return DEFAULT_LOOK;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return DEFAULT_LOOK;
	}
	if (typeof data !== "object" || data === null) return DEFAULT_LOOK;
	const record = data as Record<string, unknown>;
	const mode = LOOK_MODES.includes(record.mode as LookMode) ? (record.mode as LookMode) : DEFAULT_LOOK.mode;
	const base = colorOr(record.base, DEFAULT_LOOK.base);
	const corner = colorOr(record.corner, DEFAULT_LOOK.corner);
	const storedCorners = Array.isArray(record.corners) ? record.corners : [];
	const [defaultTopLeft, defaultTopRight, defaultBottomLeft, defaultBottomRight] = DEFAULT_LOOK.corners;
	const corners: CornerColors = [
		colorOr(storedCorners[0], defaultTopLeft),
		colorOr(storedCorners[1], defaultTopRight),
		colorOr(storedCorners[2], defaultBottomLeft),
		colorOr(storedCorners[3], defaultBottomRight),
	];
	const image =
		typeof record.image === "string" && record.image.length <= IMAGE_MAX_CHARS && IMAGE.test(record.image)
			? record.image
			: null;
	const rawAlpha =
		typeof record.alpha === "number" && Number.isFinite(record.alpha) ? record.alpha : DEFAULT_LOOK.alpha;
	const alpha = clamp(rawAlpha, ALPHA_MIN, ALPHA_MAX);
	return { mode, base, corner, corners, image, alpha };
}

/** Whether two corner palettes carry the same four colours in the same order. */
const sameCorners = (checked: CornerColors, corners: CornerColors) =>
	checked.every((color, index) => color === corners[index]);

/** Whether `checked` carries the exact same fields as `look`. */
const sameLook = (checked: LookieLook, look: LookieLook) =>
	checked.mode === look.mode &&
	checked.base === look.base &&
	checked.corner === look.corner &&
	sameCorners(checked.corners, look.corners) &&
	checked.image === look.image &&
	checked.alpha === look.alpha;

/** Reads the saved look from this browser; storage can be unavailable (private mode), so failures mean defaults. */
export function loadLook(): LookieLook {
	try {
		const storage = globalThis.localStorage;
		return readLook(storage?.getItem(LOOK_STORAGE_KEY) ?? null);
	} catch {
		return DEFAULT_LOOK;
	}
}

/** Saves a valid look; returns false when storage is absent, refused it (quota) or the look is invalid. */
export function saveLook(look: LookieLook): boolean {
	const raw = JSON.stringify(look);
	if (!sameLook(readLook(raw), look)) return false;
	try {
		const storage = globalThis.localStorage;
		if (storage === undefined) return false;
		storage.setItem(LOOK_STORAGE_KEY, raw);
		return true;
	} catch {
		return false;
	}
}

/** Clears the saved look; returns false when storage is absent or refused the removal. */
export function clearLook(): boolean {
	try {
		const storage = globalThis.localStorage;
		if (storage === undefined) return false;
		storage.removeItem(LOOK_STORAGE_KEY);
		return true;
	} catch {
		return false;
	}
}

/** The custom properties a look writes on the root; `null` means the exact built-in look, so inline values are removed. */
export function styleOf(look: LookieLook): LookStyle | null {
	const alphaValue = clamp(look.alpha, ALPHA_MIN, ALPHA_MAX);
	const alpha = String(alphaValue);
	if (look.mode === "default" || (look.mode === "image" && look.image === null)) {
		return alphaValue === DEFAULT_LOOK.alpha ? null : { wallpaper: null, size: null, base: null, alpha };
	}
	if (look.mode === "solid") return { wallpaper: "none", size: null, base: look.base, alpha };
	if (look.mode === "gradient") {
		return { wallpaper: gradientOf(look.base, look.corner), size: null, base: look.corner, alpha };
	}
	if (look.mode === "corners") {
		return {
			wallpaper: cornerBlendOf(look.corners),
			size: CORNER_WALLPAPER_SIZE,
			base: averageOf(look.corners),
			alpha,
		};
	}
	return { wallpaper: `url("${look.image}")`, size: null, base: look.base, alpha };
}

const CUSTOM_PROPERTIES = [
	"--look-wallpaper",
	"--look-wallpaper-size",
	"--look-wallpaper-base",
	"--look-ambient",
	"--look-alpha-chrome",
] as const;

/** Removes every inline property Lookie can set on `root`, returning it to the stylesheet's own tokens. */
export function clearAppliedLook(
	root: HTMLElement | null = typeof document === "undefined" ? null : document.documentElement,
): void {
	if (root === null) return;
	for (const property of CUSTOM_PROPERTIES) {
		if (root.style.getPropertyValue(property) !== "") root.style.removeProperty(property);
	}
}

/** Applies a look live to the document root, changing only properties whose value actually differs. */
export function applyLook(
	look: LookieLook,
	root: HTMLElement | null = typeof document === "undefined" ? null : document.documentElement,
): void {
	if (root === null) return;
	const style = styleOf(look);
	const values: Record<(typeof CUSTOM_PROPERTIES)[number], string | null> = {
		"--look-wallpaper": style?.wallpaper ?? null,
		"--look-wallpaper-size": style?.size ?? null,
		"--look-wallpaper-base": style?.base ?? null,
		"--look-ambient": style?.wallpaper === null || style?.wallpaper === undefined ? null : "none",
		"--look-alpha-chrome": style?.alpha ?? null,
	};
	for (const property of CUSTOM_PROPERTIES) {
		const value = values[property];
		if (value === null) {
			if (root.style.getPropertyValue(property) !== "") root.style.removeProperty(property);
		} else if (root.style.getPropertyValue(property) !== value) {
			root.style.setProperty(property, value);
		}
	}
}

const isLookStorageEvent = (key: string | null) => key === LOOK_STORAGE_KEY || key === null;

/** Applies the saved look and follows other tabs' changes; returns the cleanup for the page hold's unmount. */
export function applySavedLook(): () => void {
	const root = typeof document === "undefined" ? null : document.documentElement;
	applyLook(loadLook(), root);
	if (typeof window === "undefined") return () => clearAppliedLook(root);
	const onStorage = (event: StorageEvent) => {
		if (isLookStorageEvent(event.key)) applyLook(loadLook(), root);
	};
	window.addEventListener("storage", onStorage);
	return () => {
		window.removeEventListener("storage", onStorage);
		clearAppliedLook(root);
	};
}

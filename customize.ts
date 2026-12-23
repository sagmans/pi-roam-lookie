// The saved Lookie look: what the customizer page writes and every page reads on load. Kept in the browser's
// localStorage (one key, one JSON value) because a look is personal to this browser and the uploaded wallpaper can be
// large; applying it sets only Lookie's own custom properties on the root, so turning the plugin off or resetting
// leaves Pi Roam's own stylesheet untouched. Every value read back is validated here: storage is untrusted input.

/** How the wallpaper behind the glass is painted: the bundled scheme wallpaper, a colour, a soft radial gradient, or
 * an uploaded image. */
export type LookMode = "default" | "solid" | "gradient" | "image";

/** Every wallpaper mode, in the order the customizer lists them. */
export const LOOK_MODES: readonly LookMode[] = ["default", "solid", "gradient", "image"];

/** The whole saved look. `base` is the solid colour or the gradient centre and image fallback; `corner` is the
 * gradient's outer colour; `image` is a validated raster data URL. */
export type LookieLook = {
	readonly mode: LookMode;
	readonly base: string;
	readonly corner: string;
	readonly image: string | null;
	readonly alpha: number;
};

/** The custom properties a look overrides on the root. */
export type LookStyle = {
	readonly wallpaper: string | null;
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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The radial gradient recipe shared by the root wallpaper and the page's preview swatch. */
export const gradientOf = (base: string, corner: string) =>
	`radial-gradient(circle at 50% 50%, ${base} 0%, ${corner} 100%)`;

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
	const image =
		typeof record.image === "string" && record.image.length <= IMAGE_MAX_CHARS && IMAGE.test(record.image)
			? record.image
			: null;
	const rawAlpha =
		typeof record.alpha === "number" && Number.isFinite(record.alpha) ? record.alpha : DEFAULT_LOOK.alpha;
	const alpha = clamp(rawAlpha, ALPHA_MIN, ALPHA_MAX);
	return { mode, base, corner, image, alpha };
}

/** Whether `checked` carries the exact same fields as `look`. */
const sameLook = (checked: LookieLook, look: LookieLook) =>
	checked.mode === look.mode &&
	checked.base === look.base &&
	checked.corner === look.corner &&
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
		return alphaValue === DEFAULT_LOOK.alpha ? null : { wallpaper: null, base: null, alpha };
	}
	if (look.mode === "solid") return { wallpaper: "none", base: look.base, alpha };
	if (look.mode === "gradient") return { wallpaper: gradientOf(look.base, look.corner), base: look.corner, alpha };
	return { wallpaper: `url("${look.image}")`, base: look.base, alpha };
}

const CUSTOM_PROPERTIES = [
	"--look-wallpaper",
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

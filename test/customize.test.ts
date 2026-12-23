// The saved-look module, checked without a browser: storage is untrusted, so every field read back is validated and
// the applied inline properties are only Lookie's own. The page's live controls are exercised in the app itself.
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
	applyLook,
	applySavedLook,
	type CornerColors,
	clearLook,
	cornerBlendOf,
	DEFAULT_LOOK,
	gradientOf,
	IMAGE_MAX_CHARS,
	LOOK_MODES,
	LOOK_STORAGE_KEY,
	type LookieLook,
	loadLook,
	readLook,
	saveLook,
	styleOf,
} from "../customize.ts";

/** A minimal localStorage stand-in, with an optional write failure for quota tests. */
function fakeStorage(options: { failWrites?: boolean } = {}) {
	const values = new Map<string, string>();
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			if (options.failWrites) throw new Error("QuotaExceededError");
			values.set(key, value);
		},
		removeItem: (key: string) => {
			if (options.failWrites) throw new Error("StorageError");
			values.delete(key);
		},
	};
}

/** A root whose inline style is enough to see what applyLook writes and removes. */
function fakeRoot() {
	const properties = new Map<string, string>();
	return {
		properties,
		style: {
			getPropertyValue: (name: string) => properties.get(name) ?? "",
			setProperty: (name: string, value: string) => properties.set(name, value),
			removeProperty: (name: string) => properties.delete(name),
		} as unknown as CSSStyleDeclaration,
	};
}

/** Installs a fake window that records storage listeners, for the hold's mount and cleanup tests. */
function installFakeWindow() {
	const listeners = new Set<(event: { key: string | null }) => void>();
	const removed: unknown[] = [];
	Object.defineProperty(globalThis, "window", {
		value: {
			addEventListener: (type: string, listener: (event: { key: string | null }) => void) => {
				if (type === "storage") listeners.add(listener);
			},
			removeEventListener: (type: string, listener: (event: { key: string | null }) => void) => {
				if (type === "storage") {
					listeners.delete(listener);
					removed.push(listener);
				}
			},
		},
		configurable: true,
	});
	return { listeners, removed };
}

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

/** Installs a storage stand-in for one test, removed afterwards. */
function withStorage(storage: ReturnType<typeof fakeStorage> | undefined) {
	if (storage === undefined) {
		Reflect.deleteProperty(globalThis, "localStorage");
		return;
	}
	Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
}

afterEach(() => {
	if (originalStorage === undefined) Reflect.deleteProperty(globalThis, "localStorage");
	else Object.defineProperty(globalThis, "localStorage", originalStorage);
	if (originalWindow === undefined) Reflect.deleteProperty(globalThis, "window");
	else Object.defineProperty(globalThis, "window", originalWindow);
});

const RASTER = "data:image/png;base64,iVBORw0KGgo=";

describe("readLook", () => {
	it("returns the default for missing, malformed or non-object values", () => {
		assert.deepEqual(readLook(null), DEFAULT_LOOK);
		assert.deepEqual(readLook("not json"), DEFAULT_LOOK);
		assert.deepEqual(readLook("42"), DEFAULT_LOOK);
		assert.deepEqual(readLook("null"), DEFAULT_LOOK);
		assert.deepEqual(readLook("[]"), DEFAULT_LOOK);
	});

	it("keeps valid fields and falls back per malformed field", () => {
		const mixed = JSON.stringify({
			mode: "gradient",
			base: "#112233",
			corner: "pink",
			image: "javascript:alert(1)",
			alpha: 0.7,
		});
		assert.deepEqual(readLook(mixed), {
			mode: "gradient",
			base: "#112233",
			corner: DEFAULT_LOOK.corner,
			corners: DEFAULT_LOOK.corners,
			image: null,
			alpha: 0.7,
		});
	});

	it("rejects unknown modes and non-hex colours", () => {
		const look = readLook(JSON.stringify({ mode: "video", base: "red", corner: "#abcd", alpha: "0.5" }));
		assert.equal(look.mode, "default");
		assert.equal(look.base, DEFAULT_LOOK.base);
		assert.equal(look.corner, DEFAULT_LOOK.corner);
		assert.equal(look.alpha, DEFAULT_LOOK.alpha);
	});

	it("defaults missing or malformed corner colours per corner", () => {
		const missing = readLook(JSON.stringify({ mode: "corners" }));
		assert.equal(missing.mode, "corners");
		assert.deepEqual(missing.corners, DEFAULT_LOOK.corners);
		const mixed = readLook(JSON.stringify({ corners: ["#112233", "red", "#445566"] }));
		assert.deepEqual(mixed.corners, ["#112233", DEFAULT_LOOK.corners[1], "#445566", DEFAULT_LOOK.corners[3]]);
		assert.deepEqual(readLook(JSON.stringify({ corners: "#112233" })).corners, DEFAULT_LOOK.corners);
	});

	it("accepts only bounded raster data URLs and clamps opacity", () => {
		const valid = readLook(JSON.stringify({ mode: "image", image: RASTER, alpha: 0 }));
		assert.equal(valid.mode, "image");
		assert.equal(valid.image, RASTER);
		assert.equal(valid.alpha, 0.5);
		const svg = readLook(JSON.stringify({ mode: "image", image: "data:image/svg+xml;base64,PHN2Zz4=" }));
		assert.equal(svg.mode, "image");
		assert.equal(svg.image, null);
		const atBound = readLook(
			JSON.stringify({ mode: "image", image: `data:image/png;base64,${"A".repeat(IMAGE_MAX_CHARS)}` }),
		);
		assert.equal(atBound.image, null, "the bound counts the whole data URL");
		const oversized = readLook(
			JSON.stringify({ mode: "image", image: `data:image/png;base64,${"A".repeat(IMAGE_MAX_CHARS + 1)}` }),
		);
		assert.equal(oversized.image, null);
		assert.equal(readLook(JSON.stringify({ alpha: 4 })).alpha, 1);
		assert.equal(readLook(JSON.stringify({ alpha: Number.NaN })).alpha, DEFAULT_LOOK.alpha);
	});
});

describe("modes and corner blend", () => {
	it("lists five modes with corner blend last", () => {
		assert.deepEqual(LOOK_MODES, ["default", "solid", "gradient", "image", "corners"]);
	});

	it("builds a seamless four-corner gradient using only the picked colours", () => {
		const corners: CornerColors = ["#112233", "#445566", "#778899", "#aabbcc"];
		const value = cornerBlendOf(corners);
		assert.match(value, /^url\("data:image\/svg\+xml,/);
		const encoded = /^url\("data:image\/svg\+xml,([^"]+)"\)$/.exec(value)?.[1] ?? "";
		const svg = decodeURIComponent(encoded);
		assert.match(svg, /preserveAspectRatio="none"/, "the SVG stretches to its rectangle");
		assert.equal((svg.match(/stop-color=/g) ?? []).length, 6, "four corner stops plus the mask gradient");
		for (const color of corners) assert.ok(svg.includes(`stop-color="${color}"`), `${color} is in the gradient`);
		assert.doesNotMatch(svg, /<script|href=/i);
	});
});

describe("styleOf", () => {
	it("removes overrides for the exact built-in look", () => {
		assert.equal(styleOf(DEFAULT_LOOK), null);
	});

	it("applies opacity to the bundled wallpaper when it differs from the default", () => {
		assert.deepEqual(styleOf({ ...DEFAULT_LOOK, alpha: 0.7 }), {
			wallpaper: null,
			size: null,
			base: null,
			alpha: "0.7",
		});
		assert.deepEqual(styleOf({ ...DEFAULT_LOOK, mode: "image", image: null, alpha: 0.7 }), {
			wallpaper: null,
			size: null,
			base: null,
			alpha: "0.7",
		});
		assert.equal(styleOf({ ...DEFAULT_LOOK, mode: "image", image: null }), null);
	});

	it("paints solid, radial gradient, uploaded image and corner blend backgrounds", () => {
		assert.deepEqual(styleOf({ ...DEFAULT_LOOK, mode: "solid", base: "#123456", alpha: 0.7 }), {
			wallpaper: "none",
			size: null,
			base: "#123456",
			alpha: "0.7",
		});
		assert.deepEqual(styleOf({ ...DEFAULT_LOOK, mode: "gradient", base: "#000000", corner: "#ffffff" }), {
			wallpaper: gradientOf("#000000", "#ffffff"),
			size: null,
			base: "#ffffff",
			alpha: "0.85",
		});
		assert.deepEqual(styleOf({ ...DEFAULT_LOOK, mode: "image", image: RASTER, base: "#222222" }), {
			wallpaper: `url("${RASTER}")`,
			size: null,
			base: "#222222",
			alpha: "0.85",
		});
		const corners: CornerColors = ["#000000", "#ff0000", "#00ff00", "#0000ff"];
		assert.deepEqual(styleOf({ ...DEFAULT_LOOK, mode: "corners", corners }), {
			wallpaper: cornerBlendOf(corners),
			size: "100% 100%",
			base: "#404040",
			alpha: "0.85",
		});
	});

	it("clamps alpha", () => {
		assert.equal(styleOf({ ...DEFAULT_LOOK, mode: "solid", alpha: 0.1 })?.alpha, "0.5");
		assert.equal(styleOf({ ...DEFAULT_LOOK, alpha: 4 })?.alpha, "1");
	});
});

describe("saving and applying", () => {
	it("round-trips through storage and clears", () => {
		const storage = fakeStorage();
		withStorage(storage);
		const look: LookieLook = {
			...DEFAULT_LOOK,
			mode: "corners",
			corners: ["#102030", "#203040", "#304050", "#405060"],
			alpha: 0.65,
		};
		assert.equal(saveLook(look), true);
		assert.deepEqual(loadLook(), look);
		assert.ok(storage.values.has(LOOK_STORAGE_KEY));
		assert.equal(clearLook(), true);
		assert.deepEqual(loadLook(), DEFAULT_LOOK);
	});

	it("refuses invalid looks and reports failed writes or missing storage", () => {
		const storage = fakeStorage();
		withStorage(storage);
		assert.equal(saveLook({ ...DEFAULT_LOOK, base: "red" }), false);
		assert.equal(saveLook({ ...DEFAULT_LOOK, corners: ["#000000", "#111111", "#222222", "#33333"] }), false);
		assert.equal(saveLook({ ...DEFAULT_LOOK, alpha: 0.2 }), false);
		assert.equal(storage.values.size, 0, "invalid looks are never written");
		withStorage(fakeStorage({ failWrites: true }));
		assert.equal(saveLook(DEFAULT_LOOK), false);
		assert.equal(clearLook(), false);
		assert.deepEqual(loadLook(), DEFAULT_LOOK);
		withStorage(undefined);
		assert.deepEqual(loadLook(), DEFAULT_LOOK);
		assert.equal(saveLook(DEFAULT_LOOK), false);
		assert.equal(clearLook(), false);
	});
});

describe("applying inline properties", () => {
	it("writes only Lookie's own properties and removes them on default", () => {
		const root = fakeRoot();
		const look: LookieLook = { ...DEFAULT_LOOK, mode: "solid", base: "#123456", alpha: 0.75 };
		applyLook(look, root as unknown as HTMLElement);
		assert.deepEqual(Object.fromEntries(root.properties), {
			"--look-wallpaper": "none",
			"--look-wallpaper-base": "#123456",
			"--look-ambient": "none",
			"--look-alpha-chrome": "0.75",
		});
		applyLook(DEFAULT_LOOK, root as unknown as HTMLElement);
		assert.equal(root.properties.size, 0);
		const corners: LookieLook = {
			...DEFAULT_LOOK,
			mode: "corners",
			corners: ["#112233", "#445566", "#778899", "#aabbcc"],
		};
		applyLook(corners, root as unknown as HTMLElement);
		assert.deepEqual(Object.fromEntries(root.properties), {
			"--look-wallpaper": cornerBlendOf(corners.corners),
			"--look-wallpaper-size": "100% 100%",
			"--look-wallpaper-base": "#5e6f80",
			"--look-ambient": "none",
			"--look-alpha-chrome": "0.85",
		});
		applyLook(DEFAULT_LOOK, root as unknown as HTMLElement);
		assert.equal(root.properties.size, 0);
	});

	it("applies opacity alone over the bundled wallpaper and removes it at the default", () => {
		const root = fakeRoot();
		applyLook({ ...DEFAULT_LOOK, alpha: 0.7 }, root as unknown as HTMLElement);
		assert.deepEqual(Object.fromEntries(root.properties), { "--look-alpha-chrome": "0.7" });
		applyLook({ ...DEFAULT_LOOK, mode: "solid", base: "#123456" }, root as unknown as HTMLElement);
		applyLook({ ...DEFAULT_LOOK, alpha: 0.7 }, root as unknown as HTMLElement);
		assert.deepEqual(Object.fromEntries(root.properties), { "--look-alpha-chrome": "0.7" });
		applyLook(DEFAULT_LOOK, root as unknown as HTMLElement);
		assert.equal(root.properties.size, 0);
	});

	it("re-applies stored changes, follows a storage clear, and cleans up on unmount", () => {
		const root = fakeRoot();
		Object.defineProperty(globalThis, "document", { value: { documentElement: root }, configurable: true });
		const { listeners, removed } = installFakeWindow();
		withStorage(fakeStorage());
		try {
			const cleanup = applySavedLook();
			assert.equal(root.properties.size, 0);
			const send = (key: string | null) => {
				for (const listener of listeners) listener({ key });
			};
			const saved: LookieLook = { ...DEFAULT_LOOK, mode: "gradient", base: "#111111", corner: "#222222" };
			assert.equal(saveLook(saved), true);
			send(LOOK_STORAGE_KEY);
			assert.equal(root.properties.get("--look-wallpaper-base"), "#222222");
			send("another.key");
			assert.equal(root.properties.get("--look-wallpaper-base"), "#222222");
			assert.equal(clearLook(), true);
			send(null);
			assert.equal(root.properties.size, 0, "localStorage.clear() in another tab removes the overrides");
			assert.equal(saveLook(saved), true);
			send(LOOK_STORAGE_KEY);
			assert.equal(root.properties.get("--look-wallpaper-base"), "#222222");
			cleanup();
			assert.equal(listeners.size, 0);
			assert.equal(removed.length, 1);
			assert.equal(root.properties.size, 0, "unmounting the hold removes every Lookie override");
		} finally {
			Reflect.deleteProperty(globalThis, "document");
		}
	});
});

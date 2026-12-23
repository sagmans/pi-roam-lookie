// Lookie on real pages: Pi Roam's test server with the built-ins and Lookie loaded, in headless Chromium, signed in as
// the owner. Each case opens its page(s) through `withPage`, which ends them with `finish`, so a refused stylesheet, a
// font that never arrives or a warning the page writes fails the case. Skipped unless `PI_ROAM_BROWSER_TESTS=1` names a
// Chromium (`npm run test:browser` sets both).
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP, type OpenedPage, PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	A_PI_IN_USE,
	alphaOf,
	computed,
	emulatedMedia,
	framed,
	outline,
	overflowX,
	rootToken,
	shot,
	withPage,
	workspaceBelowPi,
} from "./browser.ts";

/** The pages every look is checked on: Home, the Plugins page, the Settings modal and a workspace's settings. */
export const PAGES = [
	{ name: "home", path: "/" },
	{ name: "plugins", path: "/?app=pi.chrome.plugins" },
	{ name: "settings", path: "/?modal=pi.chrome.me" },
	{ name: "workspace", path: "/w/<pi>/<team>/settings" },
] as const;

/** The looks: a desktop page in both schemes, and a phone page in light. */
export const LOOKS = [
	{ name: "desktop-light", viewport: DESKTOP, colorScheme: "light" },
	{ name: "desktop-dark", viewport: DESKTOP, colorScheme: "dark" },
	{ name: "phone-light", viewport: PHONE, colorScheme: "light" },
] as const;

/** The title bar's height, and whether each of its controls lies inside the viewport. */
const titleBar = (page: OpenedPage) =>
	page.browser.evaluate<{ height: number; inside: boolean }>(
		`(() => {
			const header = document.querySelector("[data-frame] > header");
			const controls = [...header.querySelectorAll("button, a")];
			return {
				height: header.getBoundingClientRect().height,
				inside: controls.every((el) => {
					const box = el.getBoundingClientRect();
					return box.right <= window.innerWidth + 0.5 && box.left >= -0.5;
				}),
			};
		})()`,
	);

it("renders the interface in OpenMono, and non-Latin text in a mono fallback", { skip: BROWSER_SKIP }, async () => {
	await withPage({ viewport: DESKTOP, colorScheme: "light" }, async (page) => {
		await page.open("/");
		await shot(page, "home-desktop-light-type");
		await page.browser.wait("document.fonts.status === 'loaded'");
		// A face loads lazily, when something is set in it: force the load, so the check below is about the file and
		// not about whether the first layout needed it yet.
		const faces = await page.browser.evaluate<{ family: string; status: string }[]>(
			"document.fonts.load('400 16px OpenMono').then((faces) => faces.map(({ family, status }) => ({ family, status })))",
		);
		assert.deepEqual(
			faces.map(({ family, status }) => `${family}:${status}`).sort(),
			["OpenMono:loaded"],
			"the OpenMono face loads and decodes",
		);
		assert.equal(await page.browser.evaluate("document.fonts.check('16px OpenMono')"), true, "OpenMono is loaded");
		const firstText =
			"[...document.querySelectorAll('button, h1, h2, h3, a, span, label')].find((el) => el.textContent.trim() !== '')";
		assert.match(
			await page.browser.evaluate<string>(`getComputedStyle(${firstText}).fontFamily`),
			/^"?OpenMono"?/,
			"a text element on the page is set in OpenMono",
		);
		assert.match(await rootToken(page, "--semantic-font-family-code"), /OpenMono/, "code too");
		const width = await page.browser.evaluate<number>(`(() => {
				const span = document.createElement("span");
				span.textContent = "Привет 中文 😀";
				span.style.cssText = "position:absolute;visibility:hidden;font:16px OpenMono, ui-monospace, monospace";
				document.body.append(span);
				const width = span.getBoundingClientRect().width;
				span.remove();
				return width;
			})()`);
		assert.ok(width > 40, `non-Latin text renders (${width}px)`);
	});
});

for (const [look, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const) {
	it(
		`is roomier at ${look} without leaving the viewport, and shifts the title bar by a hair at most`,
		{ skip: BROWSER_SKIP },
		async () => {
			const withLookie = await withPage({ viewport, colorScheme: "light" }, async (page) => {
				await page.open("/");
				await shot(page, `home-${look}-light-spacing`);
				assert.equal(
					Number.parseFloat(await rootToken(page, "--semantic-dimension-radius-medium")),
					0.875,
					"the radius token moved",
				);
				assert.ok((await overflowX(page)) <= 0, `nothing overflows horizontally (${await overflowX(page)}px)`);
				const bar = await titleBar(page);
				assert.ok(bar.inside, "every title bar control is inside the viewport");
				await page.browser.evaluate("document.documentElement.style.fontSize = '200%'");
				await new Promise((resolve) => setTimeout(resolve, 500));
				const doubled = await titleBar(page);
				assert.ok(
					(await overflowX(page)) <= 0,
					`nothing overflows at double text size (${await overflowX(page)}px)`,
				);
				assert.ok(doubled.inside, "every title bar control is inside the viewport at double text size");
				if (look === "phone") await shot(page, "home-phone-light-text200");
				// The other pages too, at double text size: nothing leaves the viewport on any of them.
				await page.browser.evaluate("document.documentElement.style.fontSize = ''");
				const { pi, team } = await workspaceBelowPi(page, "Team");
				for (const each of PAGES) {
					if (each.name === "home") continue;
					await page.open(each.path.replace("<pi>", pi).replace("<team>", team));
					await framed(page);
					await page.browser.evaluate("document.documentElement.style.fontSize = '200%'");
					await new Promise((resolve) => setTimeout(resolve, 500));
					assert.ok(
						(await overflowX(page)) <= 0,
						`${each.name}: nothing overflows at double text size (${await overflowX(page)}px)`,
					);
				}
				return bar;
			});
			const plain = await withPage({ viewport, colorScheme: "light", plugins: [...A_PI_IN_USE] }, async (page) => {
				await page.open("/");
				await framed(page);
				return titleBar(page);
			});
			// The look wins over pixel parity (the design's rule): the phone bar is as tall as its controls, and roomier
			// controls are the point. The shift is measured and printed, and bounded so a broken bar shows.
			const shift = withLookie.height - plain.height;
			console.log(
				`title bar at ${look}: ${plain.height}px without Lookie, ${withLookie.height}px with (${shift >= 0 ? "+" : ""}${shift}px)`,
			);
			assert.ok(Math.abs(shift) <= 6, `the title bar's height shifts by a hair, not more (${shift}px)`);
		},
	);
}

it("reports where the title bar folds, with and without Lookie", { skip: BROWSER_SKIP }, async () => {
	const folds: Record<string, string> = {};
	for (const [name, plugins] of [
		["with", undefined],
		["without", [...A_PI_IN_USE]],
	] as const) {
		folds[name] = await withPage({ viewport: DESKTOP, colorScheme: "light", plugins }, async (page) => {
			// A workspace's settings page: its title bar carries a title, so it has something to fold.
			const { pi, team } = await workspaceBelowPi(page, "Team");
			await page.open(`/w/${pi}/${team}/settings`);
			await framed(page);
			const report: string[] = [];
			for (const width of [1280, 1100, 900, 760, 620]) {
				await page.browser.size({ width, height: 900, phone: false });
				await new Promise((resolve) => setTimeout(resolve, 400));
				const slots = await page.browser.evaluate<number>(
					"[...document.querySelectorAll('[data-title-bar-slot]')].filter((el) => el.getBoundingClientRect().width > 0).length",
				);
				const more = await page.browser.evaluate<number>(
					"(() => { const el = document.querySelector('[data-title-bar-more]'); return el ? el.getBoundingClientRect().width : 0; })()",
				);
				report.push(`${width}:${slots} slots,⋯ ${Math.round(more)}px`);
			}
			return report.join(" · ");
		});
	}
	console.log(`title bar by width — with Lookie: ${folds.with}\n                    without:   ${folds.without}`);
	assert.ok(folds.with !== undefined && folds.without !== undefined, "both reports made");
});

/** Reads a page as the parity case needs it: its structure fingerprint, whether Lookie's stylesheet is linked, a shot. */
const readForParity = async (page: OpenedPage, path: string, stem: string) => {
	await page.open(path);
	await framed(page);
	// Folds are measured, not gated (the design's rule: the look wins): which labels ellipsis clips, with and without
	// Lookie. Read once OpenMono is in, since the fallback mono is narrower and clips nothing.
	await page.browser.wait("document.fonts.status === 'loaded'");
	const [structure, clipped, linked, rows] = await Promise.all([
		outline(page),
		page.browser.evaluate<string[]>(
			'[...document.querySelectorAll("[data-frame] *")].filter((el) => el.children.length === 0 && el.textContent.trim() !== "" && getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim())',
		),
		// The stylesheet's address carries the plugin's source id, which is its folder's name (`pi-roam-lookie-<suffix>`).
		page.browser.evaluate<boolean>("document.querySelector('link[href*=\"pi-roam-lookie\"]') !== null"),
		page.browser.evaluate<string[]>(
			"[...document.querySelectorAll('[data-chrome-plugin]')].map((el) => el.getAttribute('data-chrome-plugin') ?? '')",
		),
	]);
	await shot(page, stem);
	return { structure, linked, rows, clipped };
};

for (const [scheme, alpha] of [
	["light", 0.85],
	["dark", 0.85],
] as const) {
	it(`makes the surfaces translucent in ${scheme}`, { skip: BROWSER_SKIP }, async () => {
		await withPage({ viewport: DESKTOP, colorScheme: scheme }, async (page) => {
			await page.open("/");
			await framed(page);
			const surface = await rootToken(page, "--semantic-color-background-surface");
			const opacity = Number(/\/\s*([\d.]+)\s*\)$/.exec(surface)?.[1]);
			assert.equal(opacity, alpha, `the surface material is ${alpha} opaque in ${scheme} (${surface})`);
			assert.match(
				await rootToken(page, "--semantic-color-background-canvas"),
				/^oklch\(/,
				"the canvas token is still the brand's",
			);
		});
	});
}

/** The hooks the materials target, as README lists them. */
export const MATERIALS = {
	titleBar: ':root [data-frame] > header[data-title-bar]:not([data-top-bar="row"])',
	floats: [
		'[class*="popover-module_popup"]',
		'[class*="menu-module_popup"]',
		'[class*="dropdown-module_popup"]',
		'[class*="tooltip-module_popup"]',
		'[class*="modal-module_popup"]',
		'[class*="drawer-module_popup"]',
		'dialog[class*="search-dialog-module_popup"]',
	],
} as const;

it("glass on the title bar, computed: blurred, translucent, with the light edge", { skip: BROWSER_SKIP }, async () => {
	for (const [look, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const) {
		await withPage({ viewport, colorScheme: "light" }, async (page) => {
			await page.open("/");
			await framed(page);
			const header = await computed(page, "[data-frame] > header[data-title-bar]", [
				"backdropFilter",
				"backgroundColor",
				"boxShadow",
			]);
			assert.match(
				header.backdropFilter ?? "",
				/blur\(24px\) saturate\(1\.6\)|blur\(24px\) saturate\(160%\)/,
				`${look}: blurred and saturated`,
			);
			assert.equal(alphaOf(header.backgroundColor ?? ""), 0.85, `${look}: the chrome material's opacity`);
			assert.match(header.boxShadow ?? "", /inset/, `${look}: the light edge is an inset shadow`);
			// The window sheet is glass over the already-blurred wallpaper, with no backdrop-filter of its own: that
			// filter would become the containing block of fixed descendants (the pane-drag ghost, fixed toolbars).
			const main = await computed(page, "[data-frame] > main", ["backdropFilter", "backgroundColor"]);
			assert.equal(main.backdropFilter, "none", `${look}: the sheet traps no fixed descendants`);
			assert.equal(alphaOf(main.backgroundColor ?? ""), 0.85, `${look}: the sheet's opacity`);
			await shot(page, `home-${look}-light-glass`);
		});
	}
});

it("stretches the corner blend to fill both the preview and the wallpaper", { skip: BROWSER_SKIP }, async () => {
	await withPage({ viewport: DESKTOP, colorScheme: "light" }, async (page) => {
		await page.open("/?app=sagmans.lookie.app");
		await framed(page);
		await page.browser.click('[data-lookie-mode="corners"]');
		await page.browser.wait("document.querySelectorAll('input[data-lookie-color^=\"corner-\"]').length === 4");
		const blend = await page.browser.evaluate<Record<string, string>>(
			`(() => {
				const preview = document.querySelector("[data-lookie-preview]");
				const previewStyle = getComputedStyle(preview);
				const wallpaperStyle = getComputedStyle(document.body, "::before");
				const box = preview.getBoundingClientRect();
				return {
					previewSize: previewStyle.backgroundSize,
					previewImage: previewStyle.backgroundImage.slice(0, 32),
					rootSize: wallpaperStyle.backgroundSize,
					rootImage: wallpaperStyle.backgroundImage,
					previewRatio: String(box.width / box.height),
				};
			})()`,
		);
		assert.equal(blend.previewSize, "100% 100%", "the preview stretches the SVG to its rectangle");
		assert.equal(blend.rootSize, "100% 100%", "the wallpaper stretches the SVG to the viewport");
		assert.match(blend.previewImage ?? "", /^url\("data:image\/svg\+xml,/, "the preview paints the blend");
		assert.match(blend.rootImage ?? "", /url\("data:image\/svg\+xml,/, "the wallpaper paints the blend");
		assert.notEqual(blend.previewRatio, "1", "the preview rectangle is not square");
		await page.browser.click('[data-lookie-mode="default"]');
		const restored = await page.browser.evaluate<string>(
			'getComputedStyle(document.body, "::before").backgroundSize',
		);
		assert.equal(restored, "cover", "other wallpaper modes keep cover");
	});
});

it("paints a blurred wallpaper behind the page, still letting hits through", { skip: BROWSER_SKIP }, async () => {
	await withPage({ viewport: DESKTOP, colorScheme: "light" }, async (page) => {
		await page.open("/");
		await framed(page);
		const before = await page.browser.evaluate<Record<string, string>>(
			'(() => { const s = getComputedStyle(document.body, "::before"); return { backgroundImage: s.backgroundImage, filter: s.filter, position: s.position, zIndex: s.zIndex, pointerEvents: s.pointerEvents }; })()',
		);
		assert.match(before.backgroundImage ?? "", /gradient\(/, "the ambient overlay");
		assert.match(before.backgroundImage ?? "", /url\(.*wallpaper-light[^")]*\.svg/, "the light wallpaper image");
		assert.match(before.filter ?? "", /blur\(28px\)/, "the wallpaper is blurred");
		assert.equal(before.position, "fixed", "fixed to the viewport");
		assert.equal(before.zIndex, "-1", "behind the page");
		assert.equal(before.pointerEvents, "none", "transparent to hits");
	});
});

it(
	"floating surfaces are near-opaque and blurred, and opaque when transparency is reduced",
	{ skip: BROWSER_SKIP },
	async () => {
		await withPage({ viewport: DESKTOP, colorScheme: "light" }, async (page) => {
			await page.open("/?modal=pi.chrome.me");
			await framed(page);
			await page.browser.wait("document.querySelector('[class*=\"modal-module_popup\"]') !== null");
			const dialog = await computed(page, '[class*="modal-module_popup"]', ["backdropFilter", "backgroundColor"]);
			assert.match(dialog.backdropFilter ?? "", /blur\(24px\)/, "the modal is blurred");
			assert.ok(
				alphaOf(dialog.backgroundColor ?? "") >= 0.9,
				`the modal is near-opaque (${dialog.backgroundColor})`,
			);
			// Nothing in the modal clips its label: the roomier padding once cut "Sign-ins and security" by 4 px. Measured
			// once OpenMono is in (faces load lazily; the fallback mono is narrower and clips nothing).
			await page.browser.wait("document.fonts.status === 'loaded'");
			const clipped = await page.browser.evaluate<string>(
				'[...document.querySelectorAll(\'[class*="modal-module_popup"] *\')].filter((el) => el.children.length === 0 && getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim() + " (" + el.clientWidth + "/" + el.scrollWidth + ")").join(", ")',
			);
			assert.equal(clipped, "", "no label in the Settings modal is clipped");
			await shot(page, "settings-desktop-light-float");
			await emulatedMedia(page, { "prefers-reduced-transparency": "reduce" });
			const reduced = await computed(page, '[class*="modal-module_popup"]', ["backdropFilter", "backgroundColor"]);
			assert.equal(reduced.backdropFilter, "none", "no blur under reduced transparency");
			assert.equal(
				alphaOf(reduced.backgroundColor ?? ""),
				1,
				`opaque under reduced transparency (${reduced.backgroundColor})`,
			);
			const header = await computed(page, "[data-frame] > header[data-title-bar]", [
				"backdropFilter",
				"backgroundColor",
			]);
			assert.equal(header.backdropFilter, "none", "the title bar neither");
			assert.equal(alphaOf(header.backgroundColor ?? ""), 1, "the title bar opaque under reduced transparency");
			const main = await computed(page, "[data-frame] > main", ["backdropFilter", "backgroundColor"]);
			assert.equal(main.backdropFilter, "none", "the sheet neither");
			assert.equal(alphaOf(main.backgroundColor ?? ""), 1, "the sheet opaque under reduced transparency");
			for (const token of [
				"--look-chip",
				"--look-chip-hover",
				"--look-field",
				"--look-field-hover",
				"--look-track",
			]) {
				assert.equal(alphaOf(await rootToken(page, token)), 1, `${token} opaque under reduced transparency`);
			}
			assert.equal(await rootToken(page, "--look-backdrop"), "none", "the backdrop token is off");
		});
	},
);

// One case per look, two servers and pages each: the parity that takes minutes, split so a harness failure costs one
// look's retry, not the whole set.
for (const look of LOOKS) {
	it(
		`keeps the structure of every page at ${look.name}, on and off, and loads nothing when off`,
		{ skip: BROWSER_SKIP, timeout: 300_000 },
		async () => {
			// The workspace page needs a workspace: made on each server, so each run opens its own address.
			const read = (plugins: readonly string[] | undefined) =>
				withPage(
					{ viewport: look.viewport, colorScheme: look.colorScheme, plugins },
					async (page) => {
						const { pi, team } = await workspaceBelowPi(page, "Team");
						const pages: Record<string, Awaited<ReturnType<typeof readForParity>>> = {};
						for (const each of PAGES) {
							pages[each.name] = await readForParity(
								page,
								each.path.replace("<pi>", pi).replace("<team>", team),
								`${each.name}-${look.name}-${plugins === undefined ? "on" : "off"}`,
							);
						}
						return pages;
					},
					280_000,
				);
			const on = await read(undefined);
			const off = await read([...A_PI_IN_USE]);
			for (const each of PAGES) {
				if (on[each.name]?.clipped.join("|") !== off[each.name]?.clipped.join("|")) {
					console.log(
						`clipped labels at ${look.name} ${each.name}: without Lookie [${off[each.name]?.clipped.join(" | ") ?? ""}], with [${on[each.name]?.clipped.join(" | ") ?? ""}]`,
					);
				}
				assert.equal(on[each.name]?.linked, true, `${each.name}: Lookie's stylesheet is linked`);
				assert.equal(off[each.name]?.linked, false, `${each.name}: no stylesheet of Lookie's when off`);
				if (each.name === "plugins") {
					// The Plugins page lists Lookie itself when it is installed: that row is the one difference allowed. Its
					// id carries the plugin's package name and a hash of its root, not the plugin's name.
					const added = on.plugins.rows.filter((row) => !off.plugins.rows.includes(row));
					assert.equal(added.length, 1, "only Lookie's own row is added");
					assert.match(added[0] ?? "", /lookie/, `the added row is Lookie's: ${added[0]}`);
					assert.deepEqual(
						off.plugins.rows.filter((row) => !on.plugins.rows.includes(row)),
						[],
						"no row is lost",
					);
				} else {
					assert.deepEqual(
						on[each.name]?.structure,
						off[each.name]?.structure,
						`${each.name}: the same structure`,
					);
				}
			}
		},
	);
}

// The hooks Lookie's rules hang on, gated twice. Statically: every class prefix or attribute a selector of `look.css`
// names still exists where it is defined (a renamed module fails here, named). In a browser: on the pages the test
// server reaches, each hook the page carries is counted and must be there at least once. The hooks only a session
// page or an interaction shows (the rail, the composer, the popups) cannot be reached offline; the static check is
// their gate, and the browser case prints their counts as the inventory. Skipped without a Chromium, like every
// browser case.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { finish, framed, openLook, workspaceBelowPi } from "./browser.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const ELANOR = "node_modules/@earendil-works/elanor-react/dist/elanor.min.css";
const CHROME = "node_modules/@earendil-works/pi-roam/plugins/chrome";

/** A hook: the selector as `look.css` writes it, what still defines what it matches, and the page that carries it. */
type Hook = {
	readonly selector: string;
	/** The stylesheet or source file that defines the class or attribute. */
	readonly definedIn: string;
	/** An Elanor class module, matched by its unhashed prefix (the hash after `__` changes every build). */
	readonly classPrefix?: string;
	/** A `data-*` attribute Pi Roam's own pages set. */
	readonly attribute?: string;
	/** The page of the test server that shows it; left out when only a session page or an interaction does. */
	readonly page?: string;
};

const TITLE_BAR = ':root [data-frame] > header[data-title-bar]:not([data-top-bar="row"])';
const POPUPS = ':root [class*="-module_popup"]:not([class*="image-viewer-module_popup"])';
const GROUP_LABEL = ':root [class*="side-navigation-module_groupLabel"]';

const HOOKS: readonly Hook[] = [
	{ selector: TITLE_BAR, definedIn: `${CHROME}/title-bar-view.tsx`, attribute: "data-title-bar", page: "every page" },
	{ selector: TITLE_BAR, definedIn: `${CHROME}/frame.tsx`, attribute: "data-frame", page: "every page" },
	{ selector: ':root [class*="sidebar-module_root"]', definedIn: ELANOR, classPrefix: ".sidebar-module_root" },
	{ selector: ':root [class*="composer-module_panel"]', definedIn: ELANOR, classPrefix: ".composer-module_panel" },
	{ selector: ':root [class*="card-module_root"]', definedIn: ELANOR, classPrefix: ".card-module_root" },
	{ selector: POPUPS, definedIn: ELANOR, classPrefix: ".modal-module_popup", page: "the Settings modal" },
	{ selector: POPUPS, definedIn: ELANOR, classPrefix: ".popover-module_popup" },
	{ selector: POPUPS, definedIn: ELANOR, classPrefix: ".suggestions-module_popup" },
	{
		selector: GROUP_LABEL,
		definedIn: ELANOR,
		classPrefix: ".side-navigation-module_groupLabel",
		page: "the Settings modal",
	},
];

it("names only hooks their stylesheet or page still defines", () => {
	const css = read("look.css");
	const missing: string[] = [];
	for (const hook of HOOKS) {
		assert.ok(css.includes(hook.selector), `look.css uses ${hook.selector}`);
		const source = read(hook.definedIn);
		const defined =
			hook.classPrefix !== undefined
				? source.includes(`${hook.classPrefix}__`) ||
					source.includes(`${hook.classPrefix}{`) ||
					source.includes(`${hook.classPrefix},`)
				: hook.attribute !== undefined
					? source.includes(hook.attribute)
					: false;
		if (!defined) missing.push(`${hook.selector} (${hook.classPrefix ?? hook.attribute} not in ${hook.definedIn})`);
	}
	assert.deepEqual(missing, [], "every hook matches a class or attribute still defined");
});

it("counts its hooks on the pages the test server reaches", { skip: BROWSER_SKIP }, async () => {
	const page = await openLook({ viewport: DESKTOP });
	try {
		const { pi, team } = await workspaceBelowPi(page, "Team");
		const pages: { path: string; carries: string[] }[] = [
			{ path: "/", carries: [TITLE_BAR] },
			{ path: "/?app=pi.chrome.plugins", carries: [TITLE_BAR] },
			{ path: "/?modal=pi.chrome.me", carries: [TITLE_BAR, POPUPS, GROUP_LABEL] },
			{ path: `/w/${pi}/${team}/settings`, carries: [TITLE_BAR] },
		];
		const selectors = [...new Set(HOOKS.map((hook) => hook.selector))];
		for (const { path, carries } of pages) {
			await page.open(path);
			await framed(page);
			const counts = await page.browser.evaluate<Record<string, number>>(
				`Object.fromEntries(${JSON.stringify(selectors)}.map((selector) => [selector, document.querySelectorAll(selector).length]))`,
			);
			console.log(
				`hooks at ${path}: ${selectors.map((selector) => `${selector}×${counts[selector] ?? 0}`).join("  ")}`,
			);
			for (const selector of carries) {
				assert.ok((counts[selector] ?? 0) >= 1, `${path}: ${selector} is there at least once`);
			}
		}
	} finally {
		await finish(page);
	}
});

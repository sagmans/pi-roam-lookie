// What every browser case of Lookie shares: one way to open a page with the plugin (or without, for the baseline), one
// way to end it (no errors on the page or the server), the small page readings the cases repeat, and a retry for the
// harness's own failures. Kept out of the `*.test.ts` glob on purpose: a helper, not a case.
//
// Pages are slow to open (a server each, the built-ins built), so a case opens as few as it can, and the harness's
// Chromium is unreliable after a few pages in one process: a page now and then stays on its splash, or the browser dies
// after a navigation. `withPage` retries such a failure once on a fresh page and says so.
import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT, type Context } from "@earendil-works/pi-roam/v1";
import {
	BROWSER_SKIP,
	Browser,
	DESKTOP,
	ids,
	type OpenedPage,
	type OpenPageOptions,
	openPage,
	owner,
	Place,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";

/** The plugin's folder. */
export const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** The context every case's server and browser live in. */
export const CONTEXT: Context = BACKGROUND_CONTEXT;
/** How long a page gets to draw its frame before `framed` gives up (a harness failure, retried). */
const FRAMED_DEADLINE_MS = 15_000;
/** How long `quiet` lets the page's animations finish before a screenshot. */
const QUIET_MS = 5_000;
/** How long a case's body may take before the harness gives up on the browser and starts over: a call that never
 * answers is a harness failure too, and only a deadline can tell it from a slow page. Below a case's own timeout
 * (120 s by default), so the retry and not the runner's timeout answers it; a case with a longer timeout passes its own. */
const BODY_DEADLINE_MS = 110_000;
/** The errors of the harness itself, not of the page: a Chromium that died, or a page that stayed on its splash. */
const HARNESS_FAILURE = /the DevTools socket closed|the frame did not draw/;
/** The plugins a page needs to look like a Pi in use: a model provider (past onboarding) and the places kind (a workspace). */
export const A_PI_IN_USE = [TEST_MODEL_PROVIDER, TEST_PLACES];

// One blank page open from before the first case to after the last, so the process's Chromium never exits between
// cases (it exits with its last page, and a start that meets it dying loses its first call).
let keeper: Browser | undefined;
before(async () => {
	if (!BROWSER_SKIP) keeper = await Browser.start();
});
after(async () => {
	await keeper?.close();
	keeper = undefined;
});

/** The copy of the folder each page tests, removed by `finish`. */
const copies = new WeakMap<OpenedPage, string>();

/**
 * A copy of the plugin's folder without `node_modules`: the test server refuses a plugin that contains the built-in
 * plugins' root, and a plugin's `node_modules` holds exactly that (Pi Roam's package, its `plugins/` inside).
 */
export async function copyOfPlugin(): Promise<string> {
	const copy = await mkdtemp(join(tmpdir(), "pi-roam-lookie-"));
	await cp(ROOT, copy, { recursive: true, filter: (source) => !source.split("/").includes("node_modules") });
	return copy;
}

/** Pi's workspace id on `page`'s server, and a workspace named `name` right below it, made as server code would. */
export async function workspaceBelowPi(
	page: OpenedPage,
	name: string,
): Promise<{ readonly pi: string; readonly team: string }> {
	const store = await thingsStore(page.server.host, CONTEXT);
	const by = { kind: "plugin", plugin: ids.plugin("test.maker") } as const;
	const team = await store.makeWorkspace({ kind: Place.name, workspace: store.pi, name, input: {}, by }, CONTEXT);
	return { pi: store.pi, team };
}

type LookOptions = Partial<Pick<OpenPageOptions, "viewport" | "colorScheme" | "plugins">>;

/** A page with Lookie loaded beside Pi Roam's own, on a Pi in use; `plugins: []` is the bare page, without either. */
export async function openLook(options: LookOptions = {}): Promise<OpenedPage> {
	// The copy is removed here when the page never opens (a harness failure the caller retries): registered with the
	// page only once it exists, it would otherwise outlive the run.
	const copy = options.plugins === undefined ? await copyOfPlugin() : undefined;
	try {
		const page = await openPage(
			{
				plugins: options.plugins ?? [copy as string, ...A_PI_IN_USE],
				as: owner,
				viewport: options.viewport ?? DESKTOP,
				colorScheme: options.colorScheme,
			},
			CONTEXT,
		);
		if (copy !== undefined) copies.set(page, copy);
		return page;
	} catch (error) {
		if (copy !== undefined) await rm(copy, { recursive: true, force: true });
		throw error;
	}
}

/** The same page without Lookie: the baseline a case compares against. */
export const openBaseline = (options: LookOptions = {}) => openLook({ ...options, plugins: [...A_PI_IN_USE] });

/**
 * Ends a case: the page's errors, the server's errors and the pages' errors must all be empty (a stylesheet the CSP
 * refused, a failed font or a thrown facet shows here), then the browser and the server close, also when the check
 * threw. `tolerant` skips the checks, for a page the harness lost: nothing it logged is the case's to answer for.
 */
export async function finish(page: OpenedPage, options: { readonly tolerant?: boolean } = {}): Promise<void> {
	try {
		if (options.tolerant !== true) {
			assert.deepEqual([...page.browser.errors], [], "the page logged no error or warning");
			assert.deepEqual([...page.server.errors], [], "the server logged no error");
			assert.deepEqual([...page.server.pageErrors], [], "no page error reached the server");
		}
	} finally {
		try {
			await page.close(CONTEXT);
		} finally {
			const copy = copies.get(page);
			if (copy !== undefined) await rm(copy, { recursive: true, force: true });
		}
	}
}

/**
 * Waits for the frame to be drawn: the page's shell (`[data-frame]`) is in the DOM with text in it, past the splash
 * the first document shows while the app mounts. A page that never draws throws a harness failure, which `withPage`
 * retries.
 */
export async function framed(page: OpenedPage): Promise<void> {
	// Polled rather than `wait`ed: a wait the deadline abandons would go on into the page's close and be described
	// as a failure of the case, which it is not.
	const ready =
		"(() => { const frame = document.querySelector('[data-frame]'); return frame !== null && frame.innerText.trim().length > 40; })()";
	const deadline = Date.now() + FRAMED_DEADLINE_MS;
	while (Date.now() < deadline) {
		if (await page.browser.evaluate<boolean>(ready)) return;
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`the frame did not draw within ${FRAMED_DEADLINE_MS}ms`);
}

/**
 * Lets the page's finite animations (entrances, fades) run to their end before a screenshot, for up to five seconds;
 * the ones that loop for good (the home's wire map) are left alone. Best effort: a shot is evidence, not a check.
 */
export async function quiet(page: OpenedPage): Promise<void> {
	const still =
		"document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)";
	const deadline = Date.now() + QUIET_MS;
	while (Date.now() < deadline) {
		if (await page.browser.evaluate<boolean>(still)) return;
		await new Promise((resolve) => setTimeout(resolve, 200));
	}
}

/**
 * A screenshot of the viewport, under the shots folder as `<name>.png`, once the frame is drawn and the page is
 * quiet. Nothing is "settled": a modal over the title bar would never settle it.
 */
export async function shot(page: OpenedPage, name: string): Promise<string> {
	await framed(page);
	await quiet(page);
	const path = `${SHOTS}/${name}.png`;
	await page.browser.screenshot(path);
	return path;
}

/** The computed value of a custom property on the root, trimmed. */
export const rootToken = (page: OpenedPage, name: string) =>
	page.browser.evaluate<string>(`getComputedStyle(document.documentElement).getPropertyValue("${name}").trim()`);

/** The computed values of `properties` (camelCase) on the first element `selector` matches, as the browser serialises them. */
export const computed = (page: OpenedPage, selector: string, properties: readonly string[]) =>
	page.browser.evaluate<Record<string, string>>(
		`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el === null) return { missing: selector }; const style = getComputedStyle(el); return Object.fromEntries(${JSON.stringify(properties)}.map((name) => [name, style[name]])); })()`,
	);

/** The alpha of a computed colour's `/ <alpha>` part (`1` when it has none). */
export const alphaOf = (color: string) => Number(/\/\s*([\d.]+)\s*\)$/.exec(color)?.[1] ?? 1);

/** Emulates a media feature for the page (`prefers-reduced-transparency: reduce`, say); `undefined` resets it. */
export const emulatedMedia = (page: OpenedPage, features?: Record<string, string>) =>
	page.browser.call("Emulation.setEmulatedMedia", {
		features: Object.entries(features ?? {}).map(([name, value]) => ({ name, value })),
	});

/** How much the page overflows horizontally, in px (0 or less when nothing does). */
export const overflowX = (page: OpenedPage) =>
	page.browser.evaluate<number>("document.documentElement.scrollWidth - document.documentElement.clientWidth");

/**
 * The structure fingerprint of a page: every interactive element and everything with a role, as
 * `tag|role|data-* names`, in document order. Two pages with the same outline have the same things in the same order,
 * whatever they look like. The state attributes a page changes as it runs are left out.
 */
export const outline = (page: OpenedPage) =>
	page.browser.evaluate<string[]>(
		`[...document.querySelectorAll('button, a, input, textarea, select, [role]')].map((el) => [el.tagName.toLowerCase(), el.getAttribute('role') ?? '', ...[...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-') && n !== 'data-state' && n !== 'data-light' && n !== 'data-semantic').sort()].join('|'))`,
	);

/**
 * Runs `body` on a page opened for it, and ends the page whichever way it went (errors checked, then closed). The
 * harness's Chromium now and then dies or leaves a page on its splash, after a few pages in one process; such a
 * failure is retried once on a fresh page, and said aloud. Any other failure is the case's.
 */
export async function withPage<T>(
	options: LookOptions,
	body: (page: OpenedPage) => Promise<T>,
	deadlineMs: number = BODY_DEADLINE_MS,
): Promise<T> {
	for (let attempt = 1; ; attempt++) {
		let page: OpenedPage;
		try {
			page = await openLook(options);
		} catch (error) {
			if (attempt < 2 && HARNESS_FAILURE.test(String((error as Error)?.message ?? error))) {
				console.log(`harness: ${(error as Error).message} while opening; retrying`);
				continue;
			}
			throw error;
		}
		const isHarness = (error: unknown) => HARNESS_FAILURE.test(String((error as Error)?.message ?? error));
		let result: T;
		try {
			let giveUp: ((reason: Error) => void) | undefined;
			const deadline = new Promise<never>((_resolve, reject) => {
				giveUp = reject;
			});
			const timer = setTimeout(
				() => giveUp?.(new Error(`the frame did not draw: the browser did not answer within ${deadlineMs} ms`)),
				deadlineMs,
			);
			result = await Promise.race([body(page), deadline]).finally(() => clearTimeout(timer));
		} catch (error) {
			// The body's error is the case's answer. What closing the page then finds (its own errors, or a harness that
			// fails) is printed beside it, never thrown in its place.
			await finish(page, { tolerant: isHarness(error) }).catch((closeError: unknown) => {
				console.error(`while closing after "${(error as Error).message}": ${(closeError as Error).message}`);
			});
			if (isHarness(error) && attempt < 2) {
				console.log(`harness: ${(error as Error).message}; retrying on a fresh page`);
				continue;
			}
			throw error;
		}
		// A harness that fails while closing a page whose body passed says nothing about the case: once more.
		try {
			await finish(page);
		} catch (error) {
			if (attempt < 2 && isHarness(error)) {
				console.log(`harness: ${(error as Error).message} while closing; retrying`);
				continue;
			}
			throw error;
		}
		return result;
	}
}

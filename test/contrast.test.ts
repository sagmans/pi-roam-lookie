import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { composite, contrast, mapsFrom, parse, report } from "../scripts/contrast.ts";
import { blocks } from "./css.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

it("measures contrast as WCAG does, and blends translucent colours as a page is painted", () => {
	assert.equal(contrast(parse("#000"), parse("#fff")).toFixed(2), "21.00");
	assert.equal(contrast(parse("#000"), parse("#000")).toFixed(2), "1.00");
	// #767676 on white is the well-known 4.54:1 grey, just over AA.
	assert.ok(Math.abs(contrast(parse("#767676"), parse("#fff")) - 4.54) < 0.01, "the 4.54:1 grey");
	// The brand's text colour over a canvas, read from oklch, round-trips: parse → sRGB → oklch keeps the colour.
	const brand = parse("oklch(48.15% 0.075 231.49)");
	const again = composite(brand, parse("#000"));
	assert.ok(
		Math.abs(again.l - brand.l) < 0.002 && Math.abs(again.c - brand.c) < 0.002,
		"an opaque colour survives compositing",
	);
	// An opaque top hides what is under it; a clear top shows it.
	assert.equal(composite(parse("#f00"), parse("#00f")).a, 1);
	assert.ok(Math.abs(composite(parse("oklch(100% 0 0 / 1)"), parse("#000")).l - parse("#fff").l) < 1e-6);
});

it("every text and border pair passes AA in both schemes", () => {
	const lookie = blocks(read("look.css"));
	const brand = blocks(read("node_modules/@earendil-works/design-tokens/dist/pi/tokens.css"));
	const lines: string[] = [];
	for (const scheme of ["light", "dark"] as const) {
		for (const row of report(scheme, mapsFrom(lookie, brand, scheme))) {
			lines.push(`${row.pass ? "✓" : "✗"} ${row.scheme} ${row.name}: ${row.ratio.toFixed(2)} (min ${row.min})`);
		}
	}
	const failing = lines.filter((line) => line.startsWith("✗"));
	assert.deepEqual(failing, [], `contrast pairs:\n${lines.join("\n")}`);
});

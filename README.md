# Lookie

A new look for Pi Roam: glass on the chrome, the OpenMono typeface, softer
corners and roomier spacing, on every page, with the layout as it is. Switch
the plugin off and Pi Roam is exactly as it was.

- Plugin: `sagmans.lookie` (package `sagmans-pi-roam-lookie`)
- On by default. Off, nothing of it loads: no stylesheet, no fonts.

## Install

Requires Pi Roam `^1.10.0` and `git` on the machine running Pi Roam.
No npm package is published; install the pinned GitHub release (omit
`@v0.1.1` to follow `main`):

```sh
pi-roam plugin install git:github.com/sagmans/pi-roam-lookie@v0.1.1 --yes
```

The same source can be added on the Plugins page.

## What it adds

Lookie is one stylesheet, `look.css`, and four font files. It changes no
component and adds no element to the page: everything is custom-property
tokens and rules on the selectors Pi Roam and its design system already use.

| Aspect | What changes |
| --- | --- |
| Type | The interface and code are set in OpenMono (one mono family, weights 400, 500 and 600), with no letter spacing and heavier headings. Markdown documents keep their serif. |
| Spacing | Padding, control padding and flow move one step up; gaps open a little at the dense end so lists stay dense. The radius steps go from 3/6/12 to 10/14/20 px. Size tokens stay, so the bars keep their rows. |
| Colour | Surfaces become translucent materials over a faint cool ambient, in light and in dark. The canvas stays the brand's, so the browser bar and the splash still match. |
| Materials | The title bar and the side panels are glass: a 24 px blur with 160 % saturation, a light edge and a hairline. Everything that floats (menus, popovers, dialogs, tooltips, drawers) is near-opaque (.92) with a layered popup shadow. Cards get the light edge. |
| Corners | Where the browser supports `corner-shape`, the title bar, the rail, the cards and everything that floats get continuous (squircle) corners. |

The contrast of every text and border pair is checked against WCAG AA in both
schemes (`npm test`, the table from `node scripts/contrast.ts`). Hairlines are
decoration (the brand's own are fainter) and are outside that set.

## Use

- The Plugins page: switch **Lookie** off or on, then Apply.
- The command line: `pi-roam plugin off sagmans.lookie` and
  `pi-roam plugin on sagmans.lookie`.
- The agents' switch tool, or the Pi's `pi.json` (`plugins.off`), as for any
  plugin.

No restart is needed. Off, nothing of Lookie's is loaded and the page is the
classic look.

## Hooks

The rules target these selectors. Stable ones are attributes Pi Roam's own
pages set; the others match a module's hashed class by its prefix, which
breaks if the design system renames the module.

| Selector | Stable? | Used for |
| --- | --- | --- |
| `[data-frame] > header[data-title-bar]:not([data-top-bar="row"])` | Yes (`data-frame`, `data-title-bar` from Pi Roam's chrome) | The title bar's glass; the shared row form (`row`, the Radius shell's bar) is left alone. |
| `[class*="sidebar-module_root"]` | Prefix (Elanor) | The side rail's glass. |
| `[class*="composer-module_panel"]` | Prefix (Elanor) | The composer panel's glass. |
| `[class*="card-module_root"]` | Prefix (Elanor; also matches `file-card-module_root`) | The cards' light edge and shadow. |
| `[class*="-module_popup"]:not([class*="image-viewer-module_popup"])` | Suffix (Elanor: `popover`, `menu`, `dropdown`, `tooltip`, `modal`, `drawer`, `search-dialog`, `suggestions`, `navigation-menu`, `searchable-dropdown`) | The near-opaque floating surfaces and their shadow. The image viewer is a full-screen stage and is left alone. |
| `[class*="side-navigation-module_groupLabel"]` | Prefix (Elanor) | The Settings modal's group labels keep the brand's 8 px inline padding, so the longest one fits. |
| `body::before` | The one element Lookie adds | The ambient canvas behind the page (`position: fixed`, `pointer-events: none`). |
| `:root:root`, `:root:root[data-color-scheme="light"]`, `:root:root[data-color-scheme="dark"]`, `:root:root:not([data-color-scheme])` (in `prefers-color-scheme: dark`) | The brand's own scheme selectors, doubled | The token blocks. Doubled so they outrank the brand's single `:root` whatever the stylesheet order. |

`test/hooks.browser.test.ts` gates them twice. Statically, every class
prefix or attribute must still exist in the stylesheet or source file that
defines it: a renamed module fails here, named. In the browser, on the pages
the test server reaches (Home, Plugins, the Settings modal, a workspace's
settings), each hook the page carries is counted. The rail, the composer, the
cards and the popups other than the modal show only on a session page or on an
interaction, which the test server cannot reach: for them the static check is
the gate, and their look is for a live review.

## Fallbacks

- `prefers-reduced-transparency: reduce`: the chrome and the floats get opaque
  backgrounds and no blur, and the surface and fill tokens turn opaque too
  (Elanor paints them on its own: keys, inputs, quotes).
- No `backdrop-filter` support: opaque backgrounds, nothing else changes.
- Fonts load with `font-display: swap`; non-Latin text falls back to the
  system mono font.

## Fonts

`fonts/` holds OpenMono 1.002 (SIL Open Font License, `fonts/OFL.txt`),
SemiCondensed width declared at `font-stretch: 100%`: 400 upright, 400 italic,
500, 600. Each file is a Latin + UI-symbol subset of about 48 KB, with the
license records kept inside.
`fonts/README.md` records the source, the version and the exact command. To
rebuild them:

```sh
npm run fonts:subset
```

## Develop

Run `scripts/setup-hooks` once after cloning to enable the Git hooks.

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:browser
```

`npm run check` needs Node 26.15.1 or newer (Pi Roam's `plugin check`).
`npm run test:browser` starts a test server and drives Chrome; set
`CHROMIUM_BIN` if Chrome is not at the default path, and `PI_ROAM_SHOTS` for
where the screenshots go (by default `$TMPDIR/lookie-shots`). `npm test` alone
needs no browser.

## After a Pi Roam update

```sh
npm install --ignore-scripts
npm run check
npm run check:look
```

`check:look` is `test:browser`: it fails on a missing hook, an overflowing
page, a clipped label, a structure that differs from the baseline, or a
contrast pair under AA. Fix the token or the selector it names; the thresholds
do not move.

## Contributing

Public bug reports are welcome; external contributions are not accepted. See
[CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately per
[SECURITY.md](SECURITY.md).

## License

MIT No-Claude License (MIT-NC), see [LICENSE](LICENSE).

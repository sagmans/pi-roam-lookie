# Lookie

A liquid-glass look for Pi Roam: a blurred wallpaper behind 85 % glass, the
OpenMono typeface, softer corners, roomier spacing and one family of composer
controls, on every page, with the layout as it is. Switch the plugin off and
Pi Roam is exactly as it was.

- Plugin: `sagmans.lookie` (package `sagmans-pi-roam-lookie`)
- On by default. Off, nothing of it loads: no stylesheet, no fonts, no
  customizer page, and every inline custom property it set is removed.

## Install

Requires Pi Roam `^1.10.0` and `git` on the machine running Pi Roam.
No npm package is published; install the pinned GitHub release (omit
`@v0.4.0` to follow `main`):

```sh
pi-roam plugin install git:github.com/sagmans/pi-roam-lookie@v0.4.0 --yes
```

The same source can be added on the Plugins page.

## What it adds

Lookie is a stylesheet (`look.css`), a saved-look module
(`customize.ts`), a small customizer page, two wallpaper images and four
font files. It changes no Pi Roam component and, outside its own Lookie page,
adds no DOM node to the page: everything is custom-property tokens and rules
on the selectors Pi Roam and its design system already use, plus the
`body::before` pseudo-element for the wallpaper and inline values for
Lookie's own custom properties on the document root. The Lookie page is an
app view registered with Pi Roam's app API, so it opens from the app switcher
like any built-in page.

| Aspect | What changes |
| --- | --- |
| Type | The interface and code are set in OpenMono (one mono family, weights 400, 500 and 600), with no letter spacing and heavier headings. Markdown documents keep their serif. |
| Spacing | Padding, control padding and flow move one step up; gaps open a little at the dense end so lists stay dense. The radius steps go from 3/6/12 to 10/14/20 px. Size tokens stay, so the bars keep their rows. |
| Wallpaper | A bundled colour-field wallpaper per scheme (light and dark) sits behind the whole page, blurred 28 px and saturated 160 %, so the glass has something to bend. The Canvas board's pane paints its opaque board over the sheet; the onboarding tour and the Away screen paint the canvas opaquely. |
| Materials | The page below the title bar is one 85 % glass sheet by default over the already-blurred wallpaper, with a light edge and a hairline; it carries no `backdrop-filter` of its own, so fixed descendants such as the pane-drag ghost and fixed toolbars keep the viewport as their containing block. The title bar and composer panel are the same glass with a live 24 px blur (160 % saturation) of what scrolls beneath them, and the rail adds a faint tint over the sheet. The Lookie page's opacity slider sets that glass from 50 % to 100 % (85 % by default) for the window sheet, title bar, composer panel and semantic surfaces. Everything that floats (menus, popovers, dialogs, tooltips, drawers) is near-opaque (.94) with a layered popup shadow; all but the image viewer and the drawer take the medium radius. Cards get the light edge. |
| Controls | The composer field is inset glass, and the footer's model and thinking pickers, location icon and three figures (context meter, cache hit rate, cost) are one family of 30 px glass pills with matching radius, border, inset edge, type and gaps. The context track is a rounded bar. |
| Corners | Where the browser supports `corner-shape`, the title bar, the composer's panel and field, the cards and everything that floats get continuous (squircle) corners. |
| Customize | The Lookie page edits the background and the glass live: the bundled light/dark wallpaper, a solid colour, a radial gradient from a centre to a corner colour, a four-corner blend whose top-left, top-right, bottom-left and bottom-right colours are combined by two horizontal linear gradients masked vertically into one seamless blend stretched to fill the wallpaper rectangle, or an uploaded raster image (PNG, JPEG, WebP or GIF up to 15 MB, scaled to at most 1920 px on the longest edge, re-encoded as JPEG and lowered in quality and then edge length until its data URL fits 2,000,000 characters), plus window-glass opacity from 50 % to 100 % (85 % by default) that applies in every wallpaper mode. Reset removes every override and restores the bundled wallpapers. The look is stored in this browser's `localStorage` under `sagmans.lookie.look`; every field is validated on both save and read, and the page only writes Lookie's own properties (`--look-wallpaper`, `--look-wallpaper-size`, `--look-wallpaper-base`, `--look-ambient`, `--look-alpha-chrome`). Another tab updates when storage changes or is cleared. |

The contrast of every text and border pair, including the footer chips and
composer fields in rest and hover states over white and canvas backdrops, is
checked against WCAG AA in both schemes; the context meter's fill, warning and
negative indicators against its groove are held to 3:1 (`npm test`, the table
from `node scripts/contrast.ts`). Hairlines are decoration (the brand's own
are fainter) and are outside that set.

## Use

- The Lookie app (open it from the app switcher): change the wallpaper
  colour, gradient, four-corner blend, image or glass opacity; change applies
  everywhere at once and is remembered in this browser.
- The Plugins page: switch **Lookie** off or on, then Apply.
- The command line: `pi-roam plugin off sagmans.lookie` and
  `pi-roam plugin on sagmans.lookie`.
- The agents' switch tool, or the Pi's `pi.json` (`plugins.off`), as for any
  plugin.

No restart is needed. Off, nothing of Lookie's is loaded (no stylesheet,
fonts, saved look or customizer page), the page hold's cleanup removes its
inline custom properties, and the page is the classic look.

## Hooks

The rules target these selectors. Stable ones are attributes Pi Roam's own
pages set; the others match a module's hashed class by its prefix, which
breaks if the design system renames the module.

| Selector | Stable? | Used for |
| --- | --- | --- |
| `[data-frame] > header[data-title-bar]:not([data-top-bar="row"])` | Yes (`data-frame`, `data-title-bar` from Pi Roam's chrome) | The title bar's glass; the shared row form (`row`, the Radius shell's bar) is left alone. |
| `[data-frame] > main` | Yes (`data-frame`, `<main>`) | The 85 % window sheet below the title bar (opacity adjustable in Lookie). |
| `[data-tour-frame]`, `[data-tour-away]` | Yes (Pi Roam's onboarding) | Opaque canvas behind the onboarding tour and the Away screen, so their text never sits on the wallpaper. |
| `[class*="sidebar-module_root"]` | Prefix (Elanor) | The rail's tint over the window sheet, without a second glass sheet. |
| `[class*="composer-module_panel"]` | Prefix (Elanor) | The composer panel's glass, radius and shadow. |
| `[class*="composer-module_inputGroup"]` | Prefix (Elanor) | The composer field's inset glass and focus edge. |
| `[data-composer-footer]` | Yes (Pi Roam's transcript composer) | The footer row: centred, flush with the field's edges. |
| `[data-providers-picker]` (`pick` styled) | Yes (Pi Roam's model picker) | The model and thinking triggers as 30 px pills; the read-only text form stays the built-in's. |
| `[data-composer-figures]`, `[data-figure]`, `[data-figure-value]`, `[data-figure-loading]` | Yes (Pi Roam's transcript figures) | The figures group and its three pill buttons; the narrow-composer hiding of the context token count is kept. |
| `[data-sessions-location]` | Yes (Pi Roam's location picker) | The location icon as a 30 px round pill; its Elanor `::before` fill is cleared on the pseudo-element, and the read-only words form stays the built-in's. |
| `[data-disabled]`, `[data-pressed]`, `[data-popup-open]`, `[data-hierarchy]` (`primary`, `secondary`, `tertiary`) | Yes (Elanor) | The field's press state, the open and active pill states, and the round send controls (Elanor's IconButton defaults to `tertiary`). |
| `[class*="composer-module_controls"]` | Prefix (Elanor) | The send button and other round action controls. |
| `[class*="meter-module_root"]`, `[class*="meter-module_track"]`, `[class*="meter-module_indicator"]` | Prefix (Elanor) | The context meter's rounded groove and indicator inside its pill. |
| `[class*="card-module_root"]` | Prefix (Elanor; also matches `file-card-module_root`) | The cards' light edge and shadow. |
| `[class*="-module_popup"]:not([class*="image-viewer-module_popup"])` | Suffix (Elanor: `popover`, `menu`, `dropdown`, `tooltip`, `modal`, `drawer`, `search-dialog`, `suggestions`, `navigation-menu`, `searchable-dropdown`) | The near-opaque floating surfaces and their shadow; all but the image viewer and `drawer-module_popup` take the medium radius. |
| `[class*="side-navigation-module_groupLabel"]` | Prefix (Elanor) | The Settings modal's group labels keep the brand's 8 px inline padding, so the longest one fits. |
| `body::before` | The one element Lookie adds to Pi Roam's pages | The blurred wallpaper and its ambient overlay behind the page (`position: fixed`, `pointer-events: none`). The customizer page's own `data-lookie-*` attributes and `.lookie-*` classes style only itself. |
| `:root:root`, `:root:root[data-color-scheme="light"]`, `:root:root[data-color-scheme="dark"]`, `:root:root:not([data-color-scheme])` (in `prefers-color-scheme: dark`) | The brand's own scheme selectors, doubled | The token blocks. Doubled so they outrank the brand's single `:root` whatever the stylesheet order. |

`test/hooks.browser.test.ts` gates them twice. Statically, every class
prefix or attribute must still exist in the stylesheet or source file that
defines it: a renamed module fails here, named. In the browser, on the pages
the test server reaches (Home, Plugins, the Settings modal, a workspace's
settings), each hook the page carries is counted. The rail, the composer, the
footer controls, the cards and the popups other than the modal show only on a
session page or on an interaction, which the test server cannot reach: for
them the static check is the gate, and their look is for a live review.

## Fallbacks

Both conditions do the same thing by re-valuing tokens on the four scheme
roots, with no restated surface rules: the sheet, title bar, rail, composer
panel and floats take their opaque materials, `--look-backdrop` becomes
`none`, the rail tint clears, the footer chips, fields and meter track take
their opaque values, and Elanor's surface and fill tokens turn opaque too
(keys, inputs, quotes).

- `prefers-reduced-transparency: reduce`: those opaque tokens apply.
- No `backdrop-filter` support: the same opaque tokens apply (a translucent
  surface would otherwise be a flat tint over nothing).
- With reduced transparency or no `backdrop-filter`, the customizer's
  opacity is ignored while the chosen wallpaper colour, gradient, corner
  blend or image still shows behind the opaque glass.
- Fonts load with `font-display: swap`; non-Latin text falls back to the
  system mono font.

## Wallpapers

`images/` holds two hand-written SVG colour fields, `wallpaper-light.svg` and
`wallpaper-dark.svg`, chosen by the scheme's token block. They are painted by
`body::before` at a negative z-index, set three blur radii past every
viewport edge and filtered with a 28 px blur, so the glass shows soft colour
rather than shapes and never reaches a transparent edge.
Neither file has external references, scripts or fonts. The customizer can
replace them with a chosen colour, radial gradient, four-corner blend or
image; Reset removes those overrides and the bundled light/dark wallpapers
return.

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

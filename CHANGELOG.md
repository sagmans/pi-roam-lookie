# Changelog

## [0.4.0]

### Added

- A fifth wallpaper mode, **Corner blend**: four colour points at the top
  left, top right, bottom left and bottom right of the wallpaper, each with a
  live colour picker on the Lookie page. The four picked colours are combined
  with bilinear linear gradients in one seamless SVG blend, with a default
  palette and a fallback base colour, and sets `--look-wallpaper-size: 100% 100%`
  so the blend fills any viewport shape while other modes keep `cover`; Reset
  returns the bundled wallpapers.
- Corner colours are validated on save and read, default per field for looks
  saved before this mode existed, and stored with the rest of the look.

## [0.3.0]

### Added

- A dedicated **Lookie** page (registered as a Pi Roam app view) to customize
  the look: bundled wallpaper, solid colour, radial gradient with centre and
  corner colours, or an uploaded image (PNG, JPEG, WebP or GIF, scaled to at
  most 1920 px and re-encoded as JPEG under a 2,000,000-character budget),
  plus a glass opacity slider from 50 % to 100 % (85 % by default) that
  applies in every wallpaper mode, and Reset to default.
- The saved look persists per browser in `localStorage`
  (`sagmans.lookie.look`), is validated on every read (hex colours, bounded
  raster-only data URLs, clamped opacity) and is re-applied on load and on
  storage events from another tab.
- Only Lookie's own custom properties (`--look-wallpaper`,
  `--look-wallpaper-base`, `--look-ambient`, `--look-alpha-chrome`) are set
  on the document root; the default look removes them so the bundled
  wallpapers return.
- The saved look is applied and its `storage` listener owned by a
  `pageHold` layout effect, so unmounting or switching the plugin off clears
  every inline property and listener; `localStorage.clear()` in another tab
  is followed too.

### Changed

- `web.tsx` now registers the Lookie app and applies the saved look instead
  of drawing nothing; the plugin ships `customize.ts`, `customizer.tsx` and
  `customizer.css` alongside `look.css`.
- README and AGENTS document the customizer page, its storage key and
  validation rules, and the fallback behaviour with a custom wallpaper.

## [0.2.0]

### Added

- A bundled wallpaper per scheme (`images/wallpaper-light.svg` and
  `images/wallpaper-dark.svg`), painted behind the page, blurred 28 px and
  saturated 160 %.
- A single 85 % glass sheet below the title bar over the blurred wallpaper;
  the title bar and composer panel match it with a live blur, the rail adds a
  faint tint, and floating surfaces rise to .94 with a medium radius.
- The composer field as inset glass and the footer controls as one family of
  30 px glass pills: model and thinking pickers, location icon, context meter,
  cache hit rate and cost, centred and flush with the field's edges.

### Changed

- The context meter is a rounded bar, and the composer's action buttons are
  round.
- The composer footer keeps its narrow-composer hiding behaviour for the
  cache figure and the context count.
- The window sheet carries no `backdrop-filter` of its own, so fixed
  descendants keep the viewport as their containing block; the onboarding tour
  and the Away screen keep an opaque canvas.
- Reduced transparency and missing `backdrop-filter` support now re-value
  tokens only: opaque materials, no backdrop blur, and opaque chips, fields,
  meter track and semantic fills.
- The dark hovered footer chip is quieter so secondary text keeps AA, and the
  contrast table covers footer chips and fields over white and canvas.
- The dark context meter groove is near-black so the brand's fill, warning
  and negative indicators keep 3:1 against it; the table checks those pairs.
- All composer action buttons (including Elanor's tertiary IconButton send,
  attach and chat controls) are pill-rounded, and the footer pills keep a
  pressed state.

## [0.1.1]

### Changed

- README.md now documents GitHub installation with a pinned release tag,
  Node 26.15.1, the participation policy and the license; wording and
  formatting were tightened.
- AGENTS.md now maps the source files, generated fonts, contrast and browser
  gates, and GitHub-only release process.
- `npm run check` verifies release metadata (package, plugin, lockfile,
  changelog and README install pins); the package is marked private so
  distribution stays on GitHub, and `.npmrc` is ignored by the tracked
  `.gitignore`.

## [0.1.0]

### Added

- The look: type, spacing, colour and shadow tokens re-valued for Pi Roam, in
  light and in dark, on every page.
- Materials: glass on the title bar and the side panels, near-opaque surfaces
  on everything that floats, the light edge on cards, a cool ambient canvas
  behind the page, continuous corners where the browser supports them.
- OpenMono 1.002 (SemiCondensed, declared at 100 %) as the interface and code
  typeface: four subset WOFF2 files, under the SIL Open Font License.
- Fallbacks for reduced transparency (surfaces, floats and the tokens Elanor
  paints on its own) and for browsers without `backdrop-filter`.
- Checks: static tests on the stylesheet and the manifest, a WCAG AA contrast
  check for both schemes, and browser tests for the structure parity on and
  off, the hooks, the materials, clipped labels and the viewport at double
  text size.

### Known limitations

- Fonts swap in on first paint: the first frame of a cold load is set in the
  fallback mono font.
- Non-Latin text falls back to the system mono font (the subset is Latin and
  UI symbols).
- The light edge of the glass is static; it does not follow the content
  beneath as macOS's does.
- The Canvas board and the onboarding pages draw their own opaque backgrounds,
  which hide the ambient canvas.
- Not checked: Safari/WebKit rendering of `backdrop-filter` and
  `corner-shape`; the macOS app and the Radius shell; a session page with a
  long transcript (not reachable from the test server).

# Changelog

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

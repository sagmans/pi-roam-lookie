// Lookie's page facet: it draws nothing. Importing the stylesheet is its whole effect: Chord emits a plain CSS import
// as a <link> on every page while the plugin is on, unscoped and unlayered, ordered among the built-ins' stylesheets
// by its source id (so its place can change with a rename: `look.css` never relies on source order); switched off,
// nothing of it loads, so the page is byte-for-byte Pi Roam's own.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import "./look.css";

export default defineFacet(() => {});

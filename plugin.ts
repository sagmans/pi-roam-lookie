// The maker of the plugin's names (writing-plugins.md, step 1). Kept in a module of its own so the page facet and any
// later facet can import the names without a cycle.
import { plugin } from "@earendil-works/pi-roam/v1";

// The plugin's names.
export const lookiePlugin = plugin("sagmans.lookie");

/** The customizer page's app id ("sagmans.lookie.app"), registered by the page facet. */
export const LookieApp = lookiePlugin.app("app");

/** The app title's text, kept with the plugin's other names so translations can grow here. */
export const lookieMessages = lookiePlugin.messages({ en: { app: "Lookie" } });

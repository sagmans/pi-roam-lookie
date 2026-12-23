// Lookie's page facet: it loads the stylesheet, holds the saved look on the document root for the page's life, and
// registers the Lookie app that edits it. Off, none of it loads, and the hold's cleanup removes every inline property
// it set, so Pi Roam is exactly its own look.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, ImageIcon, pageHold } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { applySavedLook } from "./customize.ts";
import { LookieAppView } from "./customizer.tsx";
import { LookieApp, lookieMessages } from "./plugin.ts";
import "./look.css";

/** Applies the saved look before first paint and tears it down on unmount, so plugin off leaves no overrides behind. */
function LookieLookHold() {
	useLayoutEffect(() => applySavedLook(), []);
	return null;
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, lookieMessages.translations);
	pageHold(self, LookieLookHold);
	appView(self, { id: LookieApp, title: lookieMessages.message("app"), icon: ImageIcon, component: LookieAppView });
});

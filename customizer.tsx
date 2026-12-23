// Lookie's own page: a small stored-look editor registered as an app, so it shows in Pi Roam's app switcher and app
// tiles like any other page. It writes the look to localStorage through `customize.ts`; the CSS variables it sets are
// Lookie's alone, and Reset puts the bundled wallpapers back exactly.

import type { AppProps } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	applyLook,
	CORNER_WALLPAPER_SIZE,
	type CornerColors,
	type CornerIndex,
	clearLook,
	cornerBlendOf,
	DEFAULT_LOOK,
	gradientOf,
	IMAGE_MAX_CHARS,
	LOOK_MODES,
	LOOK_STORAGE_KEY,
	type LookieLook,
	type LookMode,
	loadLook,
	saveLook,
} from "./customize.ts";
import "./customizer.css";

const MODE_LABELS: Record<LookMode, string> = {
	default: "Bundled wallpaper",
	solid: "Solid colour",
	gradient: "Radial gradient",
	image: "Image",
	corners: "Corner blend",
};

const CORNER_FIELDS: readonly { readonly index: CornerIndex; readonly label: string; readonly slug: string }[] = [
	{ index: 0, label: "Top left", slug: "top-left" },
	{ index: 1, label: "Top right", slug: "top-right" },
	{ index: 2, label: "Bottom left", slug: "bottom-left" },
	{ index: 3, label: "Bottom right", slug: "bottom-right" },
];

const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_UPLOAD_BYTES = 15_000_000;
const MAX_EDGE = 1920;
const COMPRESSED_TYPE = "image/jpeg";
const COMPRESSED_QUALITY = 0.86;
const MIN_QUALITY = 0.5;
const QUALITY_STEP = 0.12;
const MIN_EDGE = 480;
const EDGE_SHRINK = 0.75;
const RETRY_QUALITY = 0.7;
const STORAGE_ERROR = "This browser refused to save the look (storage is full or disabled).";
const IMAGE_STORAGE_ERROR = "The image could not be saved (browser storage is full or disabled).";

/** Draws the bitmap under the storage budget, lowering JPEG quality and then edge length until it fits. */
function encodeImage(bitmap: ImageBitmap): string {
	const longest = Math.max(bitmap.width, bitmap.height);
	let edge = Math.min(MAX_EDGE, longest);
	let quality = COMPRESSED_QUALITY;
	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d");
	if (context === null) throw new Error("This browser cannot prepare the image.");
	for (;;) {
		const scale = edge / longest;
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		const data = canvas.toDataURL(COMPRESSED_TYPE, quality);
		if (data.length <= IMAGE_MAX_CHARS) return data;
		if (quality > MIN_QUALITY) {
			quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);
			continue;
		}
		if (edge <= MIN_EDGE) throw new Error("That image is too detailed to store; choose a smaller or simpler image.");
		edge = Math.max(MIN_EDGE, Math.round(edge * EDGE_SHRINK));
		quality = RETRY_QUALITY;
	}
}

/** Reads an uploaded raster image, scales it under the storage budget and returns a bounded JPEG data URL. */
async function imageDataUrl(file: File): Promise<string> {
	if (!ACCEPTED.includes(file.type)) throw new Error("Choose a PNG, JPEG, WebP or GIF image.");
	if (file.size > MAX_UPLOAD_BYTES) throw new Error("That image is larger than 15 MB.");
	const bitmap = await createImageBitmap(file);
	try {
		return encodeImage(bitmap);
	} finally {
		bitmap.close();
	}
}

/** The wallpaper preview shown in the page's swatch. */
function previewOf(look: LookieLook): string {
	if (look.mode === "solid") return look.base;
	if (look.mode === "gradient") return gradientOf(look.base, look.corner);
	if (look.mode === "corners") {
		return `center / ${CORNER_WALLPAPER_SIZE} no-repeat ${cornerBlendOf(look.corners)}`;
	}
	if (look.mode === "image" && look.image !== null) return `center / cover no-repeat url("${look.image}")`;
	return "linear-gradient(135deg, #1b2a5e, #2b6f86 48%, #b44d8a)";
}

/** Replaces one corner of a four-colour palette without aliasing the others. */
function withCorner(corners: CornerColors, index: CornerIndex, value: string): CornerColors {
	const next: [string, string, string, string] = [corners[0], corners[1], corners[2], corners[3]];
	next[index] = value;
	return next;
}

/** The saved look, live controls and storage actions shared by the page's sections. */
function useLookieEditor() {
	const [look, setLookState] = useState<LookieLook>(() => loadLook());
	const lookRef = useRef(look);
	const [note, setNote] = useState("");
	const [busy, setBusy] = useState(false);
	const uploadSeq = useRef(0);
	const preview = useMemo(() => previewOf(look), [look]);

	// Another tab changing or clearing the look updates these controls, and unmounting cancels a pending upload.
	useEffect(() => {
		const sync = (event: StorageEvent) => {
			if (event.key !== LOOK_STORAGE_KEY && event.key !== null) return;
			const next = loadLook();
			lookRef.current = next;
			setLookState(next);
			setNote("");
		};
		window.addEventListener("storage", sync);
		return () => {
			uploadSeq.current += 1;
			window.removeEventListener("storage", sync);
		};
	}, []);

	/** Shows a look immediately on the page and remembers it as the latest for saves. */
	const show = (next: LookieLook) => {
		lookRef.current = next;
		setLookState(next);
		applyLook(next);
	};

	/** Saves the latest look to storage and reports whether the browser accepted it. */
	const persist = () => {
		const saved = saveLook(lookRef.current);
		setNote(saved ? "" : STORAGE_ERROR);
		return saved;
	};

	/** Shows and immediately saves a change (mode, colour, reset, image). */
	const commit = (change: (current: LookieLook) => LookieLook) => {
		show(change(lookRef.current));
		persist();
	};

	const chooseMode = (mode: LookMode) => {
		uploadSeq.current += 1;
		setBusy(false);
		commit((current) => ({ ...current, mode }));
	};

	const pickImage = async (file: File | undefined) => {
		if (file === undefined) return;
		const seq = uploadSeq.current + 1;
		uploadSeq.current = seq;
		setBusy(true);
		setNote("");
		try {
			const image = await imageDataUrl(file);
			if (seq !== uploadSeq.current) return;
			show({ ...lookRef.current, mode: "image", image });
			if (!persist()) setNote(IMAGE_STORAGE_ERROR);
		} catch (error) {
			if (seq === uploadSeq.current)
				setNote(error instanceof Error ? error.message : "The image could not be read.");
		} finally {
			if (seq === uploadSeq.current) setBusy(false);
		}
	};

	const reset = () => {
		uploadSeq.current += 1;
		setBusy(false);
		const cleared = clearLook();
		show(DEFAULT_LOOK);
		setNote(cleared ? "" : "This browser refused to clear the saved look (storage is disabled).");
	};

	return {
		look,
		note,
		busy,
		preview,
		chooseMode,
		pickImage: (file: File | undefined) => void pickImage(file),
		base: (value: string) => commit((current) => ({ ...current, base: value })),
		corner: (value: string) => commit((current) => ({ ...current, corner: value })),
		blendCorner: (index: CornerIndex, value: string) =>
			commit((current) => ({ ...current, corners: withCorner(current.corners, index, value) })),
		alpha: (value: string) => show({ ...lookRef.current, alpha: Number(value) / 100 }),
		persist,
		reset,
	};
}

/** The page heading and the Reset action. */
function CustomizerHeader({ onReset }: { readonly onReset: () => void }) {
	return (
		<header className="lookie-customizer-head">
			<div>
				<p className="lookie-customizer-kicker">Lookie</p>
				<h1>Customize your look</h1>
				<p className="lookie-customizer-lead">
					Set the wallpaper behind the glass and how transparent the glass is. Changes apply everywhere at once and
					are remembered in this browser.
				</p>
			</div>
			<button className="lookie-button" data-lookie-reset="" onClick={onReset} type="button">
				Reset to default
			</button>
		</header>
	);
}

/** The five wallpaper modes as a two-column group of pressed-state buttons. */
function WallpaperModes({ mode, onChoose }: { readonly mode: LookMode; readonly onChoose: (mode: LookMode) => void }) {
	return (
		<div className="lookie-modes">
			{LOOK_MODES.map((option) => (
				<button
					aria-pressed={mode === option}
					className="lookie-mode"
					data-lookie-mode={option}
					key={option}
					onClick={() => onChoose(option)}
					type="button"
				>
					{MODE_LABELS[option]}
				</button>
			))}
		</div>
	);
}

/** The image picker shown only while the image mode is selected. */
function WallpaperUpload({
	look,
	busy,
	onPickImage,
}: {
	readonly look: LookieLook;
	readonly busy: boolean;
	readonly onPickImage: (file: File | undefined) => void;
}) {
	return (
		<div className="lookie-upload">
			<label className="lookie-label" htmlFor="lookie-image">
				Choose an image
			</label>
			<input
				accept={ACCEPTED.join(",")}
				className="lookie-file"
				data-lookie-image=""
				disabled={busy}
				id="lookie-image"
				type="file"
				onChange={(event) => {
					onPickImage(event.target.files?.[0]);
					event.target.value = "";
				}}
			/>
			{busy ? (
				<span className="lookie-hint">Preparing the image…</span>
			) : look.image !== null ? (
				<span className="lookie-hint">The image is blurred 28 px behind the glass.</span>
			) : (
				<span className="lookie-hint">
					PNG, JPEG, WebP or GIF. Large images are scaled down to fit this browser.
				</span>
			)}
		</div>
	);
}

/** The colour pickers for solid mode's background or the gradient's centre and corner. */
function ColourPickers({
	look,
	onBase,
	onCorner,
}: {
	readonly look: LookieLook;
	readonly onBase: (value: string) => void;
	readonly onCorner: (value: string) => void;
}) {
	const isGradient = look.mode === "gradient";
	const baseLabel = isGradient ? "Centre colour" : "Background colour";
	return (
		<div className="lookie-colors">
			<label className="lookie-color" data-lookie-base="true">
				<span>{baseLabel}</span>
				<input
					aria-label={baseLabel}
					data-lookie-color="base"
					type="color"
					value={look.base}
					onChange={(event) => onBase(event.target.value)}
				/>
				<code>{look.base}</code>
			</label>
			{isGradient ? (
				<label className="lookie-color" data-lookie-corner="true">
					<span>Corner colour</span>
					<input
						aria-label="Corner colour"
						data-lookie-color="corner"
						type="color"
						value={look.corner}
						onChange={(event) => onCorner(event.target.value)}
					/>
					<code>{look.corner}</code>
				</label>
			) : null}
		</div>
	);
}

/** The four corner-colour points for the blend mode, labelled in the same reading order as the preview. */
function CornerPickers({
	look,
	onCorner,
}: {
	readonly look: LookieLook;
	readonly onCorner: (index: CornerIndex, value: string) => void;
}) {
	return (
		<div className="lookie-corners">
			{CORNER_FIELDS.map(({ index, label, slug }) => (
				<label className="lookie-color lookie-corner-field" data-lookie-corner={slug} key={slug}>
					<span>{label}</span>
					<span className="lookie-corner-pick">
						<input
							aria-label={`${label} colour`}
							data-lookie-color={`corner-${slug}`}
							type="color"
							value={look.corners[index]}
							onChange={(event) => onCorner(index, event.target.value)}
						/>
						<code>{look.corners[index]}</code>
					</span>
				</label>
			))}
		</div>
	);
}

/** The four coloured dots shown in the corners of the preview while corner blend is selected. */
function PreviewPoints({ corners }: { readonly corners: CornerColors }) {
	return (
		<>
			{CORNER_FIELDS.map(({ index, slug }) => (
				<span
					aria-hidden="true"
					className={`lookie-point lookie-point-${slug}`}
					key={slug}
					style={{ background: corners[index] }}
				/>
			))}
		</>
	);
}

/** The wallpaper card: preview swatch, mode choice and the controls that belong to the chosen mode. */
function WallpaperCard({
	look,
	preview,
	busy,
	onChoose,
	onPickImage,
	onBase,
	onCorner,
	onBlendCorner,
}: {
	readonly look: LookieLook;
	readonly preview: string;
	readonly busy: boolean;
	readonly onChoose: (mode: LookMode) => void;
	readonly onPickImage: (file: File | undefined) => void;
	readonly onBase: (value: string) => void;
	readonly onCorner: (value: string) => void;
	readonly onBlendCorner: (index: CornerIndex, value: string) => void;
}) {
	const showsColours = look.mode === "solid" || look.mode === "gradient";
	return (
		<section className="lookie-card">
			<div className="lookie-preview" style={{ background: preview }} data-lookie-preview={look.mode}>
				{look.mode === "corners" ? <PreviewPoints corners={look.corners} /> : null}
			</div>
			<div className="lookie-card-body">
				<h2>Wallpaper</h2>
				<WallpaperModes mode={look.mode} onChoose={onChoose} />
				{look.mode === "image" ? <WallpaperUpload look={look} busy={busy} onPickImage={onPickImage} /> : null}
				{look.mode === "corners" ? <CornerPickers look={look} onCorner={onBlendCorner} /> : null}
				{showsColours ? <ColourPickers look={look} onBase={onBase} onCorner={onCorner} /> : null}
			</div>
		</section>
	);
}

/** The glass card: the opacity slider, previewing live and persisting on release or blur. */
function GlassCard({
	percent,
	onChange,
	onPersist,
}: {
	readonly percent: number;
	readonly onChange: (value: string) => void;
	readonly onPersist: () => void;
}) {
	return (
		<section className="lookie-card">
			<div className="lookie-card-body">
				<h2>Glass</h2>
				<label className="lookie-range" htmlFor="lookie-opacity">
					<span>Opacity</span>
					<input
						data-lookie-opacity=""
						id="lookie-opacity"
						max={100}
						min={50}
						step={1}
						type="range"
						value={percent}
						onBlur={onPersist}
						onChange={(event) => onChange(event.target.value)}
						onKeyUp={onPersist}
						onPointerCancel={onPersist}
						onPointerUp={onPersist}
					/>
					<output htmlFor="lookie-opacity">{percent}%</output>
				</label>
				<p className="lookie-hint">
					The window sheet, title bar and composer panel use this opacity over the wallpaper. Lower values show
					more colour; higher values keep text calmer.
				</p>
			</div>
		</section>
	);
}

/** The customizer page: background mode and colours, image upload, glass opacity and reset, all live. */
export function LookieAppView(_props: AppProps) {
	const editor = useLookieEditor();
	const percent = Math.round(editor.look.alpha * 100);
	return (
		<div className="lookie-customizer" data-lookie-customizer="">
			<CustomizerHeader onReset={editor.reset} />
			<WallpaperCard
				look={editor.look}
				preview={editor.preview}
				busy={editor.busy}
				onChoose={editor.chooseMode}
				onPickImage={editor.pickImage}
				onBase={editor.base}
				onCorner={editor.corner}
				onBlendCorner={editor.blendCorner}
			/>
			<GlassCard percent={percent} onChange={editor.alpha} onPersist={editor.persist} />
			<p
				aria-live="polite"
				className="lookie-note"
				data-lookie-note=""
				role={editor.note === "" ? undefined : "alert"}
			>
				{editor.note}
			</p>
		</div>
	);
}

// RENDERING LAYER
// Loads, caches, and reports the status of artwork files. Gameplay,
// collision, scoring, and game-state logic belong elsewhere.

/// <reference types="vite/client" />

import { ALL_ASSET_IDS, AssetId } from './AssetId';
import { ASSET_MANIFEST, assetRelativePath } from './AssetManifest';
import { getAssetExtension, getRenderMode } from './RenderMode';

/**
 * Loads and caches the artwork for the active render mode.
 *
 * Two rules this file exists to enforce:
 *
 * 1. Exactly one format is ever consulted. PNG mode reads the PNG url map and
 *    SVG mode reads the SVG url map; neither can see the other.
 * 2. Nothing is ever loaded twice. Images are cached by logical id for the life
 *    of the page and are never re-fetched per frame.
 */

export type AssetState = 'idle' | 'loading' | 'ready' | 'missing';

/*
 * Build-time discovery of the artwork that actually exists.
 *
 * Vite resolves these globs at build time, so a file the artist drops into
 * resources/assets/... is picked up on the next build with a hashed, cacheable
 * url. When a folder is empty the glob is simply an empty object - it is not an
 * error - which is exactly the situation today.
 *
 * The two globs are separate because a glob pattern must be a literal.
 */
const PNG_URLS = import.meta.glob<string>(
    '../../../../assets/game/ghost-runner/png/**/*.png',
    { eager: true, query: '?url', import: 'default' },
);

const SVG_URLS = import.meta.glob<string>(
    '../../../../assets/game/ghost-runner/svg/**/*.svg',
    { eager: true, query: '?url', import: 'default' },
);

const ASSET_ROOT_MARKER = 'assets/game/ghost-runner/';

/**
 * Re-keys a glob result from its build-relative path to a path relative to the
 * asset root, e.g. 'png/player/player-ghost-run.png'.
 */
function normalizeUrlMap(
    raw: Record<string, string>,
): Map<string, string> {
    const normalized = new Map<string, string>();

    for (const [rawPath, url] of Object.entries(raw)) {
        const markerAt = rawPath.indexOf(ASSET_ROOT_MARKER);

        if (markerAt === -1) {
            continue;
        }

        normalized.set(
            rawPath.slice(markerAt + ASSET_ROOT_MARKER.length),
            url,
        );
    }

    return normalized;
}

const URL_MAPS: Record<'png' | 'svg', Map<string, string>> = {
    png: normalizeUrlMap(PNG_URLS),
    svg: normalizeUrlMap(SVG_URLS),
};

interface AssetEntry {
    state: AssetState;
    image: HTMLImageElement | null;
}

class Resolver {
    private readonly entries = new Map<AssetId, AssetEntry>();

    private readonly reportedMissing = new Set<AssetId>();

    private initialized = false;

    /**
     * Begins loading every asset for the active mode.
     *
     * Safe to call more than once; only the first call does work. In procedural
     * mode this does nothing at all - no network requests, no image objects.
     */
    preload(): void {
        if (this.initialized) {
            return;
        }

        this.initialized = true;

        const extension = getAssetExtension();

        if (!extension) {
            return;
        }

        for (const id of ALL_ASSET_IDS) {
            this.beginLoad(id, extension);
        }

        this.reportStartup(extension);
    }

    private beginLoad(
        id: AssetId,
        extension: 'png' | 'svg',
    ): void {
        const entry: AssetEntry = {
            state: 'loading',
            image: null,
        };

        this.entries.set(id, entry);

        const url = URL_MAPS[extension].get(
            assetRelativePath(id, extension),
        );

        /*
         * No file on disk. Mark it missing without issuing a request, so a
         * missing asset costs nothing and produces no 404 noise.
         */
        if (!url) {
            entry.state = 'missing';
            this.reportMissing(id, extension);

            return;
        }

        const image = new Image();

        image.onload = () => {
            entry.image = image;
            entry.state = 'ready';
        };

        image.onerror = () => {
            entry.state = 'missing';
            this.reportMissing(id, extension);
        };

        image.src = url;
    }

    /**
     * Returns the image to draw, or null when the caller must draw procedurally.
     *
     * Returns null while an asset is still loading too, so the first frames show
     * the procedural visual rather than a hole.
     */
    getImage(id: AssetId): HTMLImageElement | null {
        const entry = this.entries.get(id);

        if (!entry || entry.state !== 'ready') {
            return null;
        }

        return entry.image;
    }

    getState(id: AssetId): AssetState {
        return this.entries.get(id)?.state ?? 'idle';
    }

    private reportMissing(
        id: AssetId,
        extension: 'png' | 'svg',
    ): void {
        if (this.reportedMissing.has(id)) {
            return;
        }

        this.reportedMissing.add(id);

        console.warn(
            `[GhostRunner] Missing ${extension.toUpperCase()} asset `
            + `"${id}" (expected resources/assets/game/ghost-runner/`
            + `${assetRelativePath(id, extension)}). `
            + 'Falling back to the procedural renderer for this visual only; '
            + `render mode stays "${getRenderMode()}".`,
        );
    }

    private reportStartup(extension: 'png' | 'svg'): void {
        const found = ALL_ASSET_IDS.filter(
            (id) => this.getState(id) !== 'missing',
        ).length;

        console.info(
            `[GhostRunner] Render mode "${getRenderMode()}": `
            + `${found}/${ALL_ASSET_IDS.length} ${extension.toUpperCase()} `
            + 'assets found. Missing assets use the procedural fallback.',
        );
    }

    /** Per-asset status, for the debug overlay and manual verification. */
    report(): {
        mode: string;
        ready: AssetId[];
        loading: AssetId[];
        missing: AssetId[];
    } {
        const ready: AssetId[] = [];
        const loading: AssetId[] = [];
        const missing: AssetId[] = [];

        for (const id of ALL_ASSET_IDS) {
            const state = this.getState(id);

            if (state === 'ready') {
                ready.push(id);
            } else if (state === 'loading') {
                loading.push(id);
            } else if (state === 'missing') {
                missing.push(id);
            }
        }

        return {
            mode: getRenderMode(),
            ready,
            loading,
            missing,
        };
    }
}

export const AssetResolver = new Resolver();

/** Reference metadata for a logical asset. */
export function getAssetDefinition(id: AssetId) {
    return ASSET_MANIFEST[id];
}

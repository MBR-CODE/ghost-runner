// RENDERING LAYER
// Decides which render mode (png/svg/procedural) is active for the page load.
// Gameplay, collision, scoring, and game-state logic belong elsewhere.

/**
 * Global render mode.
 *
 * This is the ONE place the active mode is decided. Nothing else in the game
 * branches on the mode - renderers ask AssetRenderer to draw a logical id and
 * fall back to their own procedural drawing when it declines.
 *
 * Modes are mutually exclusive by design: PNG mode never resolves an SVG file
 * and SVG mode never resolves a PNG file.
 */
export type RenderMode = 'png' | 'svg' | 'procedural';

/**
 * The mode the game ships with.
 *
 * The artist PNGs have landed, so this is 'png' - opening the game normally
 * draws the artwork. Anything still missing falls back to its procedural
 * visual on its own, so PNG mode always produces a complete picture.
 *
 * 'procedural' remains the backup and is one ?render= override away.
 */
const DEFAULT_RENDER_MODE: RenderMode = 'png';

const VALID_MODES: readonly RenderMode[] = ['png', 'svg', 'procedural'];

function isRenderMode(value: string | null): value is RenderMode {
    return !!value && (VALID_MODES as readonly string[]).includes(value);
}

/**
 * Resolves the mode once, at module load.
 *
 * A ?render=png / ?render=svg / ?render=procedural query parameter overrides the
 * default. That override exists so all three paths can be exercised in a browser
 * without a rebuild; it does not make the mode dynamic - it is still read once.
 */
function resolveInitialMode(): RenderMode {
    if (typeof window === 'undefined') {
        return DEFAULT_RENDER_MODE;
    }

    try {
        const requested = new URLSearchParams(
            window.location.search,
        ).get('render');

        if (isRenderMode(requested)) {
            return requested;
        }
    } catch {
        /* Malformed URL - fall through to the default. */
    }

    return DEFAULT_RENDER_MODE;
}

const activeMode: RenderMode = resolveInitialMode();

/** The mode in force for this page load. */
export function getRenderMode(): RenderMode {
    return activeMode;
}

/** True when a mode that loads artwork files is active. */
export function isAssetMode(): boolean {
    return activeMode !== 'procedural';
}

/** The file extension the active mode resolves, or null in procedural mode. */
export function getAssetExtension(): 'png' | 'svg' | null {
    return activeMode === 'procedural' ? null : activeMode;
}

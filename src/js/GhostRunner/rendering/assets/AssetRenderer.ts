// RENDERING LAYER
// Handles visual presentation only. Gameplay, collision, scoring, and
// game-state logic belong elsewhere.

import { mainContext } from 'littlejsengine';

import type { AssetId } from './AssetId';
import { AssetResolver } from './AssetResolver';

/**
 * The one place artwork is actually blitted.
 *
 * Coordinates match the rest of the game exactly: raw canvas pixels, Y down,
 * origin top-left, rectangle centred on (x, y). That is the same convention
 * LittleJS's `drawRect(..., screenSpace = true)` uses, so an asset drops into
 * the position its procedural counterpart occupied with no coordinate changes.
 *
 * Every draw call returns a boolean:
 *
 *   true  - the artwork was drawn, the caller is done
 *   false - no artwork available, the caller must draw its procedural version
 *
 * That single return value is the whole fallback mechanism. Renderers stay
 * readable and no renderer ever has to know which mode is active.
 */

export interface DrawAssetOptions {
    /** Rotation in radians, applied about the centre. */
    angle?: number;

    /** Flip horizontally about the centre. */
    mirrorX?: boolean;

    /** 0..1 multiplier over whatever the artwork already contains. */
    alpha?: number;

    /**
     * Vertical slice of the SOURCE image to draw, as fractions of its height.
     *
     * Used by the scrolling ground, where a 460px-tall tile is clipped to the
     * part of it that is on screen. Without this a partially visible tile would
     * be squashed instead of cropped.
     */
    srcFracY?: number;
    srcFracHeight?: number;
}

/**
 * Width divided by height of a loaded asset, minus the transparent margin it
 * is exported with.
 *
 * Lets a renderer fit artwork of any proportions into a box without stretching
 * it. Null when the artwork is not available, which - like drawAsset - means
 * the caller must fall back.
 */
export function getAssetAspect(id: AssetId): number | null {
    const image = AssetResolver.getImage(id);

    if (!image || image.naturalWidth === 0 || image.naturalHeight === 0) {
        return null;
    }

    return image.naturalWidth / image.naturalHeight;
}

/**
 * Draws a logical asset centred on (x, y) at the given size.
 *
 * @returns true if artwork was drawn; false if the caller must fall back.
 */
export function drawAsset(
    id: AssetId,
    x: number,
    y: number,
    width: number,
    height: number,
    options: DrawAssetOptions = {},
): boolean {
    const image = AssetResolver.getImage(id);

    if (!image) {
        return false;
    }

    const context = mainContext;

    if (!context) {
        return false;
    }

    /*
     * Degenerate destination rectangles happen legitimately - a ground section
     * can be clipped to zero height at the edge of the screen. Report success
     * so the caller does not draw a procedural version on top of nothing.
     */
    if (width <= 0 || height <= 0) {
        return true;
    }

    const {
        angle = 0,
        mirrorX = false,
        alpha = 1,
        srcFracY,
        srcFracHeight,
    } = options;

    context.save();

    context.translate(x, y);

    if (angle !== 0) {
        context.rotate(angle);
    }

    if (mirrorX) {
        context.scale(-1, 1);
    }

    if (alpha !== 1) {
        context.globalAlpha = alpha;
    }

    const destX = -width / 2;
    const destY = -height / 2;

    if (
        srcFracY !== undefined &&
        srcFracHeight !== undefined
    ) {
        const sourceHeight =
            image.naturalHeight || image.height;

        const sourceWidth =
            image.naturalWidth || image.width;

        const sliceY =
            srcFracY * sourceHeight;

        const sliceHeight =
            srcFracHeight * sourceHeight;

        if (sliceHeight > 0) {
            context.drawImage(
                image,
                0,
                sliceY,
                sourceWidth,
                sliceHeight,
                destX,
                destY,
                width,
                height,
            );
        }
    } else {
        context.drawImage(
            image,
            destX,
            destY,
            width,
            height,
        );
    }

    context.restore();

    return true;
}

/**
 * True when the artwork for this id is loaded and ready.
 *
 * Only needed when a renderer must choose a different layout depending on
 * availability. Prefer calling drawAsset and reacting to its return value.
 */
export function hasAsset(id: AssetId): boolean {
    return AssetResolver.getImage(id) !== null;
}

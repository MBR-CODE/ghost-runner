// RENDERING LAYER
// Shared canvas-transform helper used by the renderer classes. Gameplay,
// collision, scoring, and game-state logic belong elsewhere.

import { mainContext } from 'littlejsengine';

/**
 * Runs `draw` with a uniform scale applied around a point.
 *
 * LittleJS composes its own save/translate/restore on top of whatever
 * transform the 2D context already carries, so wrapping a draw call this way
 * scales procedural `drawRect` output and blitted artwork identically. That
 * keeps the responsive gameplay scale in one place instead of threading a
 * scale factor through every drawing constant.
 *
 * Scaling around the entity's own anchor means its position is untouched -
 * only its size changes.
 */
export function withScaleAround(
    centerX: number,
    centerY: number,
    scale: number,
    draw: () => void,
): void {
    const context = mainContext;

    if (scale === 1 || !context) {
        draw();

        return;
    }

    context.save();

    context.translate(centerX, centerY);
    context.scale(scale, scale);
    context.translate(-centerX, -centerY);

    try {
        draw();
    } finally {
        context.restore();
    }
}

/**
 * Runs `draw` stretched independently on each axis around a point.
 *
 * Used for the ghost's brief squash and stretch: around a point near its
 * hem, so a landing squash keeps it on the ground. Presentation only - the
 * hitbox never sees it.
 */
export function withStretchAround(
    centerX: number,
    centerY: number,
    scaleX: number,
    scaleY: number,
    draw: () => void,
): void {
    const context = mainContext;

    if (
        (scaleX === 1 && scaleY === 1) ||
        !context
    ) {
        draw();

        return;
    }

    context.save();

    context.translate(centerX, centerY);
    context.scale(scaleX, scaleY);
    context.translate(-centerX, -centerY);

    try {
        draw();
    } finally {
        context.restore();
    }
}

/**
 * Runs `draw` rotated by `angle` radians around a point - used for the gentle
 * sway of roadside trees around their base.
 */
export function withRotationAround(
    centerX: number,
    centerY: number,
    angle: number,
    draw: () => void,
): void {
    const context = mainContext;

    if (angle === 0 || !context) {
        draw();

        return;
    }

    context.save();

    context.translate(centerX, centerY);
    context.rotate(angle);
    context.translate(-centerX, -centerY);

    try {
        draw();
    } finally {
        context.restore();
    }
}

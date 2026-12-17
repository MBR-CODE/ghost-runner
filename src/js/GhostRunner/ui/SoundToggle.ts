// UI LAYER
// The small speaker button in the top-right corner. Drawing and its hit area
// only; what it does is decided in Game.ts.

import { mainCanvasSize, mainContext } from 'littlejsengine';

import { clamp } from '../core/Constants';
import type { ScreenRect } from '../input/Input';

/** Button size at its largest, and its distance from the corner. */
const BUTTON_SIZE = 44;
const BUTTON_MARGIN = 16;

/**
 * The button's rectangle in screen pixels.
 *
 * Also the touch target, so it is never smaller than a comfortable fingertip
 * even on a small screen.
 */
export function getSoundToggleRect(): ScreenRect {
    const size = clamp(mainCanvasSize.y * 0.07, 40, BUTTON_SIZE);

    return {
        x: mainCanvasSize.x - size - BUTTON_MARGIN,
        y: BUTTON_MARGIN,
        width: size,
        height: size,
    };
}

/** Draws the speaker, with sound waves when on and a slash when muted. */
export function renderSoundToggle(muted: boolean): void {
    const context = mainContext;

    if (!context) {
        return;
    }

    const rect = getSoundToggleRect();

    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const unit = rect.width / 44;

    context.save();

    context.translate(cx, cy);
    context.scale(unit, unit);

    /* Dark plum disc with a neon rim. */
    context.beginPath();
    context.arc(0, 0, 21, 0, Math.PI * 2);
    context.fillStyle = 'rgba(42, 10, 51, 0.78)';
    context.fill();
    context.lineWidth = 2.5;
    context.strokeStyle = muted ? 'rgba(216, 48, 159, 0.9)' : 'rgba(168, 242, 31, 0.9)';
    context.stroke();

    const ink = muted ? '#ff7cc8' : '#e9ffb0';

    /* The speaker: a small box and a cone. */
    context.beginPath();
    context.moveTo(-11, -4);
    context.lineTo(-6, -4);
    context.lineTo(1, -10);
    context.lineTo(1, 10);
    context.lineTo(-6, 4);
    context.lineTo(-11, 4);
    context.closePath();
    context.fillStyle = ink;
    context.fill();

    context.lineCap = 'round';
    context.lineWidth = 2.6;
    context.strokeStyle = ink;

    if (muted) {
        /* A slash across the whole button. */
        context.beginPath();
        context.moveTo(6, -6);
        context.lineTo(14, 6);
        context.moveTo(14, -6);
        context.lineTo(6, 6);
        context.stroke();
    } else {
        /* Two sound waves. */
        context.beginPath();
        context.arc(1, 0, 8, -0.9, 0.9);
        context.stroke();

        context.beginPath();
        context.arc(1, 0, 14, -0.9, 0.9);
        context.stroke();
    }

    context.restore();
}

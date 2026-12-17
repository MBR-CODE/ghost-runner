// UI LAYER
// The panel behind the ready, paused and game-over screens: flat pink with halftone dots, a thick near-black
// border and a hard yellow offset shadow - no gradients, glow or ornament.

import { mainContext } from 'littlejsengine';

/* The panel's colours. */
const INK = '#1b1b1b';
const PINK = '#cc3794';
const YELLOW = '#fecb00';

/** Distance between halftone dots, in layout units. */
const DOT_PITCH = 2.4;

/** Dot radius as a fraction of the pitch. */
const DOT_RADIUS = 0.16;

let tile: { pitch: number; pattern: CanvasPattern } | null = null;

/** The halftone tile, rebuilt only when the layout unit changes enough to matter. */
function halftone(
    context: CanvasRenderingContext2D,
    pitch: number,
): CanvasPattern | null {
    const size = Math.max(4, Math.round(pitch));

    if (tile && tile.pitch === size) {
        return tile.pattern;
    }

    const canvas = document.createElement('canvas');

    canvas.width = size;
    canvas.height = size;

    const tileContext = canvas.getContext('2d');

    if (!tileContext) {
        return null;
    }

    tileContext.fillStyle = 'rgba(27, 27, 27, 0.2)';
    tileContext.beginPath();
    tileContext.arc(size / 2, size / 2, size * DOT_RADIUS * 1.6, 0, Math.PI * 2);
    tileContext.fill();

    const pattern = context.createPattern(canvas, 'repeat');

    if (!pattern) {
        return null;
    }

    tile = { pitch: size, pattern };

    return pattern;
}

/**
 * Draws the panel centred on (centreX, centreY).
 *
 * @param unit the layout unit of the screen (panel width / 100), so the whole card scales as one piece
 */
export function drawBrandPanel(
    centreX: number,
    centreY: number,
    width: number,
    height: number,
    unit: number,
): void {
    const context = mainContext;

    if (!context) {
        return;
    }

    const left = centreX - width / 2;
    const top = centreY - height / 2;
    const border = Math.max(3, unit * 1.0);
    const offset = Math.max(5, unit * 1.8);

    context.save();

    /* The hard yellow shadow, offset down and right. */
    context.fillStyle = YELLOW;
    context.fillRect(left + offset, top + offset, width, height);

    /* A thin white ring: on the dark scene the ink border alone would vanish. */
    const ring = Math.max(2, unit * 0.5);

    context.fillStyle = '#fff';
    context.fillRect(left - ring, top - ring, width + ring * 2, height + ring * 2);

    /* The ink border is the whole card; the pink goes on top of it, inset. */
    context.fillStyle = INK;
    context.fillRect(left, top, width, height);

    context.fillStyle = PINK;
    context.fillRect(left + border, top + border, width - border * 2, height - border * 2);

    const dots = halftone(context, unit * DOT_PITCH);

    if (dots) {
        context.fillStyle = dots;
        context.fillRect(left + border, top + border, width - border * 2, height - border * 2);
    }

    context.restore();
}

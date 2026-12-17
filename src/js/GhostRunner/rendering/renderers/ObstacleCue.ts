// RENDERING LAYER
// Draws the small action icon that tells the player how to clear an obstacle.
// Reads nothing from gameplay beyond the obstacle's type.

import { mainContext, time } from 'littlejsengine';

import type { ObstacleType } from '../../entities/Obstacle';

/**
 * The two obstacles that ask for a vertical move each get one colour and one
 * gesture, used everywhere:
 *
 * - JUMP   (high)   neon lime chevrons pointing up - jump over it.
 * - SLIDE  (low)    hot magenta chevrons pointing down, in the gap under the
 *                   bar - slide through it.
 *
 * A DODGE block (change lane) gets no icon: a solid wall in your lane needs no
 * explaining, and leaving it bare keeps a full row of obstacles uncluttered.
 *
 * The artwork already reads this way; the icon is the second, language-free
 * signal, so the right move is clear at a glance even at speed.
 */

type Direction = 'up' | 'down';

interface CueStyle {
    color: string;
    outline: string;
}

const STYLES: Record<Exclude<ObstacleType, 'block'>, CueStyle> = {
    high: { color: '#a8f21f', outline: '#2a0a33' },
    low: { color: '#ff4fb4', outline: '#2a0a33' },
};

/** Seconds for one bob of the icon. */
const BOB_PERIOD = 0.7;

/**
 * Draws a chevron pointing `direction`, centred on (x, y).
 *
 * Stroked twice - a wide dark pass under a narrower coloured one - so it keeps
 * its edge against any background.
 */
function chevron(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    direction: Direction,
    style: CueStyle,
): void {
    const half = size / 2;
    const depth = size * 0.55;

    let points: [number, number][];

    switch (direction) {
        case 'up':
            points = [[-half, depth / 2], [0, -depth / 2], [half, depth / 2]];
            break;
        case 'down':
            points = [[-half, -depth / 2], [0, depth / 2], [half, -depth / 2]];
            break;
    }

    context.beginPath();

    points.forEach(([px, py], index) => {
        if (index === 0) {
            context.moveTo(x + px, y + py);
        } else {
            context.lineTo(x + px, y + py);
        }
    });

    context.lineCap = 'round';
    context.lineJoin = 'round';

    context.strokeStyle = style.outline;
    context.lineWidth = size * 0.42;
    context.stroke();

    context.strokeStyle = style.color;
    context.lineWidth = size * 0.24;
    context.stroke();
}

/**
 * Draws the cue for an obstacle of `type`.
 *
 * @param x       obstacle centre.
 * @param y       obstacle anchor (the centre of its collision box).
 */
export function drawObstacleCue(
    type: ObstacleType,
    x: number,
    y: number,
): void {
    const context = mainContext;

    if (!context || type === 'block') {
        return;
    }

    const style = STYLES[type];
    const bob = Math.sin((time / BOB_PERIOD) * Math.PI * 2);

    context.save();

    context.globalAlpha = 0.92;

    switch (type) {
        case 'high': {
            const lift = bob * 4;

            chevron(context, x, y - 70 + lift, 22, 'up', style);
            chevron(context, x, y - 54 + lift, 22, 'up', style);
            break;
        }

        case 'low': {
            /* In the gap beneath the bar, pointing the way through. */
            const drop = bob * 4;

            chevron(context, x, y + 42 + drop, 22, 'down', style);
            chevron(context, x, y + 58 + drop, 22, 'down', style);
            break;
        }
    }

    context.restore();
}

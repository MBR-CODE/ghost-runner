// RENDERING LAYER
// The single colour palette every visual effect draws from, so effects read
// as one family with the existing artwork instead of arbitrary colours.

import { rgb, type Color } from 'littlejsengine';

export type Tone = readonly [number, number, number];

/**
 * Taken from the existing art: the overlay golds and oranges, the ghost's
 * pale lavender, the Soul Flame's blue, and the track's dusky purple.
 */
export const VFX_TONES = {
    /** StateScreens prompt gold - coins, sparkles, GOOD!. */
    gold: [1.0, 0.82, 0.32],

    /** StateScreens title orange - embers, READY!, milestones. */
    orange: [1.0, 0.55, 0.12],

    ember: [1.0, 0.40, 0.10],

    /** The ghost's body. */
    ghost: [0.90, 0.91, 0.98],

    /** The ghost's purple accents. */
    spirit: [0.72, 0.58, 1.0],

    violet: [0.45, 0.25, 0.78],

    /** Soul Flame outer and inner flame. */
    flame: [0.22, 0.52, 0.95],
    flameCore: [0.62, 0.88, 1.0],

    /** Spooky green, used sparingly for near misses. */
    spectral: [0.50, 0.95, 0.70],

    /** Lifted track colour for the ghost's dust. */
    dust: [0.46, 0.40, 0.56],

    /*
     * The event theme - neon lime and hot magenta over dark plum, from the
     * "Gang of 5 Monsters" key art. New effects use these; the older tones
     * above stay for the existing coin, flame and ghost effects.
     */
    lime: [0.66, 0.95, 0.12],
    limeCore: [0.86, 1.0, 0.45],
    magenta: [0.92, 0.26, 0.66],
    magentaCore: [1.0, 0.62, 0.86],
    plum: [0.24, 0.07, 0.30],

    /** StateScreens danger red. */
    danger: [0.92, 0.22, 0.18],

    white: [1.0, 1.0, 1.0],

    /** Text outline and ghost eyes. */
    outline: [0.10, 0.02, 0.02],
} as const satisfies Record<string, Tone>;

export function tone(color: Tone, alpha = 1): Color {
    return rgb(color[0], color[1], color[2], alpha);
}

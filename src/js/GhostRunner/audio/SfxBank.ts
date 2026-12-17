// AUDIO LAYER
// The sound effects, as ZzFX parameter lists. ZzFX synthesises each one from a
// handful of numbers, so there are no audio files to ship or license.
//
// Parameter order:
//   volume, randomness, frequency, attack, sustain, release, shape,
//   shapeCurve, slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime,
//   noise, modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter
//
// shape: 0 sine, 1 triangle, 2 saw, 3 tan, 4 noise.
//
// These are starting points chosen to sound right on paper; the in-game sound
// lab (open the game with ?sound=lab) plays each one so it can be tuned by ear.

import type { SfxId } from './AudioBackend';

export type ZzfxSound = readonly number[];

export const SFX_BANK: Record<SfxId, ZzfxSound> = {
    /* Pickups ------------------------------------------------------------ */

    /** Bright blip. The director steps its pitch up a scale along a coin line. */
    coin: [0.8, 0.02, 1500, 0, 0.04, 0.2, 1, 1.8, 0, 0, 750, 0.05],

    /** Richer, lower, with an echo: clearly worth more than a coin. */
    bounty: [
        0.9, 0, 988, 0, 0.1, 0.35, 1, 1.6, 0, 0, 988, 0.07, 0, 0, 0, 0, 0.1,
        0.9, 0.05,
    ],

    /** Soul Flame: a rising magical whoosh. */
    flame: [
        1, 0, 330, 0.02, 0.2, 0.5, 1, 1.5, 4, 0, 330, 0.08, 0.1, 0, 0, 0, 0.1,
        0.9, 0.1,
    ],

    /* Movement ----------------------------------------------------------- */

    jump: [0.55, 0.03, 280, 0, 0.05, 0.18, 0, 1, 14, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.04],

    land: [0.6, 0.05, 110, 0, 0.02, 0.12, 0, 1, -8, 0, 0, 0, 0, 0.15, 0, 0, 0, 0.8, 0.03],

    slide: [0.4, 0.1, 600, 0.02, 0.1, 0.25, 4, 1.2, -3, 0, 0, 0, 0, 0.8, 0, 0, 0, 0.8, 0.05],

    lane: [0.22, 0.1, 800, 0, 0.01, 0.08, 4, 1, -6, 0, 0, 0, 0, 0.5],

    /* Danger ------------------------------------------------------------- */

    /** A close shave: quick falling whoosh. */
    nearMiss: [0.7, 0, 1200, 0, 0.03, 0.14, 2, 1.2, -25, 0, 0, 0, 0, 0.4],

    /** Impact: crunch of noise. */
    hit: [1.1, 0.1, 160, 0, 0.1, 0.3, 4, 1.4, -12, 0, 0, 0, 0, 2, 0, 0.2],

    /** A jump or slide cleared for its bonus: a bright two-note "ka-ching". */
    clear: [
        0.9, 0, 1046, 0, 0.07, 0.3, 1, 1.6, 0, 0, 523, 0.06, 0, 0, 0, 0, 0.08,
        0.9, 0.05,
    ],

    /** The low thud under the crunch when a life goes. */
    lifeLost: [1, 0, 70, 0, 0.12, 0.45, 0, 1.2, -3, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.1],

    /** A falling, wobbling wail. */
    gameOver: [
        0.8, 0, 400, 0.1, 0.4, 0.9, 1, 1.4, -2.5, 0, 0, 0, 0, 0, 0, 0, 0, 0.8,
        0.2, 0.15,
    ],

    /* Celebration and events --------------------------------------------- */

    /** One note of a fanfare or arpeggio; the director picks the pitch. */
    chime: [0.7, 0, 880, 0, 0.08, 0.4, 1, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.08, 0.8, 0.1],

    /** Coin Rush sparkle swell. */
    rush: [0.8, 0, 700, 0.05, 0.25, 0.5, 1, 1.3, 6, 0, 600, 0.12, 0, 0, 0, 0, 0.12, 0.9, 0.1],

    /** Monster Mash: a low, menacing growl. */
    mash: [
        1, 0.02, 55, 0.12, 0.45, 0.85, 2, 1.1, 2, 0, 0, 0, 0, 0.1, 3, 0, 0,
        0.9, 0.2, 0.1,
    ],

    /* Interface ---------------------------------------------------------- */

    uiStart: [0.5, 0, 660, 0, 0.03, 0.1, 1, 1.4, 0, 0, 330, 0.04],

    uiPause: [0.4, 0, 440, 0, 0.03, 0.1, 1, 1.4, 0, 0, -220, 0.04],

    uiResume: [0.4, 0, 440, 0, 0.03, 0.1, 1, 1.4, 0, 0, 220, 0.04],

    tutorialGood: [0.6, 0, 1100, 0, 0.05, 0.25, 1, 1.5, 0, 0, 550, 0.06],
};

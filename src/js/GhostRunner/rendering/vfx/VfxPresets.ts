// RENDERING LAYER
// Every burst the game uses, as data. Tuned at gameplay scale 1.0 (1280px
// wide); GameVfx passes the live scale so effects shrink with the lanes.

import type { BurstPreset } from './VfxSystem';
import { VFX_TONES as T } from './VfxPalette';

export const UP = -Math.PI / 2;
export const DOWN = Math.PI / 2;
export const LEFT = Math.PI;
export const RIGHT = 0;

const FULL_CIRCLE = Math.PI * 2;

/* =====================================================================
 * MOVEMENT - small and quick; the ghost must stay readable
 * ===================================================================== */

/** Lane change: dust kicked back opposite the move. */
export const LANE_DUST: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [4, 6],
    speed: [40, 110],
    angle: LEFT,
    spread: 1.2,
    life: [0.25, 0.4],
    size: [3, 6],
    sizeEnd: 0.4,
    tones: [T.dust, T.ghost],
    alpha: 0.7,
    drag: 3,
    scroll: 1,
    spawnRadius: 10,
};

/** Lane change: a few speed lines left behind. */
export const LANE_STREAK: BurstPreset = {
    shape: 'streak',
    layer: 'world',
    count: [3, 3],
    speed: [10, 30],
    angle: LEFT,
    spread: 0.25,
    life: [0.14, 0.2],
    size: [2, 3],
    sizeEnd: 0.5,
    tones: [T.ghost, T.spirit],
    alpha: 0.55,
    length: 38,
    spawnRadius: 22,
};

/** Jump takeoff: dust pushed out from under the ghost. */
export const JUMP_DUST: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [6, 8],
    speed: [70, 150],
    angle: DOWN,
    spread: 2.6,
    life: [0.25, 0.4],
    size: [3, 6],
    sizeEnd: 0.4,
    tones: [T.dust, T.ghost],
    alpha: 0.75,
    drag: 4,
    scroll: 1,
    spawnRadius: 8,
};

/** A flat ring on the ground - takeoff and, larger, landing. */
export const GROUND_RING: BurstPreset = {
    shape: 'ring',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.3, 0.3],
    size: [30, 30],
    sizeEnd: 3,
    tones: [T.ghost],
    alpha: 0.55,
    scroll: 1,
    length: 3,
    squash: 0.4,
};

/** Mid-air: a faint spectral wisp now and then. */
export const JUMP_TRAIL: BurstPreset = {
    shape: 'circle',
    layer: 'world',
    count: [1, 1],
    speed: [0, 10],
    angle: DOWN,
    spread: 1,
    life: [0.25, 0.35],
    size: [10, 16],
    sizeEnd: 0.3,
    tones: [T.spirit, T.ghost],
    alpha: 0.2,
    scroll: 0.6,
    spawnRadius: 6,
};

/** Landing: dust thrown sideways - emitted once each way. */
export const LAND_DUST: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [5, 6],
    speed: [90, 190],
    angle: LEFT,
    spread: 0.7,
    life: [0.3, 0.45],
    size: [3, 7],
    sizeEnd: 0.4,
    tones: [T.dust, T.ghost],
    alpha: 0.8,
    drag: 4.5,
    scroll: 1,
    spawnRadius: 6,
};

/** Slide start: streaks trailing behind (down the screen). */
export const SLIDE_STREAK: BurstPreset = {
    shape: 'streak',
    layer: 'world',
    count: [4, 5],
    speed: [20, 40],
    angle: DOWN,
    spread: 0.2,
    life: [0.18, 0.26],
    size: [2, 3],
    sizeEnd: 0.5,
    tones: [T.ghost, T.spirit],
    alpha: 0.5,
    scroll: 0.5,
    length: 44,
    spawnRadius: 26,
};

export const SLIDE_DUST: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [5, 7],
    speed: [60, 130],
    angle: DOWN,
    spread: 2.2,
    life: [0.25, 0.4],
    size: [3, 5],
    sizeEnd: 0.4,
    tones: [T.dust],
    alpha: 0.7,
    drag: 4,
    scroll: 1,
    spawnRadius: 10,
};

/** While sliding: the odd grain of dust left behind. */
export const SLIDE_TRAIL: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [1, 1],
    speed: [10, 30],
    angle: DOWN,
    spread: 1.4,
    life: [0.2, 0.3],
    size: [3, 5],
    sizeEnd: 0.5,
    tones: [T.dust, T.spirit],
    alpha: 0.45,
    scroll: 1,
    spawnRadius: 12,
};

/** Slide end: a little lift as the ghost rises. */
export const SLIDE_END: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [5, 6],
    speed: [70, 140],
    angle: UP,
    spread: 1.4,
    life: [0.25, 0.35],
    size: [3, 5],
    sizeEnd: 0.4,
    tones: [T.ghost, T.spirit],
    alpha: 0.7,
    drag: 4,
    scroll: 0.6,
    spawnRadius: 8,
};

/* =====================================================================
 * PICKUPS AND MULTIPLIER
 * ===================================================================== */

export const COIN_SPARKLE: BurstPreset = {
    shape: 'sparkle',
    layer: 'world',
    count: [4, 5],
    speed: [50, 120],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.25, 0.4],
    size: [7, 12],
    sizeEnd: 0.3,
    tones: [T.gold, T.white],
    alpha: 0.95,
    drag: 3,
    scroll: 0.6,
};

export const COIN_GLOW: BurstPreset = {
    shape: 'circle',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.18, 0.18],
    size: [26, 26],
    sizeEnd: 1.8,
    tones: [T.gold],
    alpha: 0.35,
    scroll: 0.6,
};

/** Soul Flame: blue flame sparks rising; count scales with the new level. */
export const FLAME_SPARKS: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [8, 10],
    speed: [90, 200],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.35, 0.55],
    size: [4, 7],
    sizeEnd: 0.4,
    tones: [T.flame, T.flameCore, T.spirit],
    alpha: 0.95,
    gravity: -60,
    drag: 2.5,
    scroll: 0.4,
};

export const FLAME_RING: BurstPreset = {
    shape: 'ring',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.4, 0.4],
    size: [34, 34],
    sizeEnd: 3.5,
    tones: [T.flameCore],
    alpha: 0.85,
    scroll: 0.4,
    length: 4,
};

/* =====================================================================
 * NEAR MISS AND HITS
 * ===================================================================== */

/** Near miss: green-white streaks whipping past with the obstacle. */
export const NEAR_MISS_STREAKS: BurstPreset = {
    shape: 'streak',
    layer: 'world',
    count: [5, 6],
    speed: [160, 260],
    angle: DOWN,
    spread: 0.9,
    life: [0.15, 0.25],
    size: [2, 3],
    sizeEnd: 0.5,
    tones: [T.spectral, T.ghost],
    alpha: 0.85,
    drag: 3,
    length: 26,
    spawnRadius: 10,
};

export const NEAR_MISS_WISPS: BurstPreset = {
    shape: 'circle',
    layer: 'world',
    count: [3, 4],
    speed: [20, 60],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.4, 0.6],
    size: [8, 14],
    sizeEnd: 1.6,
    tones: [T.spectral, T.spirit],
    alpha: 0.3,
    scroll: 0.5,
};

/** A real hit: red and white chips flying away from the impact. */
export const HIT_SPARKS: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [10, 14],
    speed: [140, 280],
    angle: DOWN,
    spread: 2.4,
    life: [0.25, 0.45],
    size: [4, 7],
    sizeEnd: 0.4,
    tones: [T.danger, T.white, T.ember],
    alpha: 1,
    drag: 3.5,
    scroll: 0.3,
    spawnRadius: 8,
};

export const HIT_RING: BurstPreset = {
    shape: 'ring',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.28, 0.28],
    size: [40, 40],
    sizeEnd: 3,
    tones: [T.white],
    alpha: 0.85,
    length: 5,
};

/** A tutorial hit: deliberately much smaller. */
export const TUTORIAL_HIT_PUFF: BurstPreset = {
    shape: 'square',
    layer: 'world',
    count: [4, 5],
    speed: [60, 120],
    angle: DOWN,
    spread: 2.4,
    life: [0.2, 0.32],
    size: [3, 5],
    sizeEnd: 0.4,
    tones: [T.danger, T.ghost],
    alpha: 0.6,
    drag: 4,
};

/* =====================================================================
 * TUTORIAL, START AND GAME OVER
 * ===================================================================== */

export const LESSON_SPARKLE: BurstPreset = {
    shape: 'sparkle',
    layer: 'world',
    count: [8, 10],
    speed: [80, 170],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.35, 0.55],
    size: [8, 13],
    sizeEnd: 0.3,
    tones: [T.gold, T.spectral, T.white],
    alpha: 0.95,
    drag: 2.5,
    scroll: 0.3,
};

export const LESSON_RING: BurstPreset = {
    shape: 'ring',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.4, 0.4],
    size: [40, 40],
    sizeEnd: 3,
    tones: [T.gold],
    alpha: 0.7,
    length: 4,
};

/** Little ghosts floating up out of the player. */
export const RISING_GHOSTS: BurstPreset = {
    shape: 'ghost',
    layer: 'world',
    count: [3, 4],
    speed: [50, 90],
    angle: UP,
    spread: 1.2,
    life: [0.9, 1.2],
    size: [16, 22],
    sizeEnd: 0.9,
    tones: [T.ghost],
    alpha: 0.5,
    fadeIn: 0.15,
    drag: 0.6,
    spawnRadius: 14,
};

/** Run start: streaks launching forward (up the screen). */
export const START_STREAKS: BurstPreset = {
    shape: 'streak',
    layer: 'world',
    count: [6, 8],
    speed: [220, 360],
    angle: UP,
    spread: 0.8,
    life: [0.25, 0.35],
    size: [2, 3],
    sizeEnd: 0.5,
    tones: [T.ghost, T.spirit, T.gold],
    alpha: 0.8,
    drag: 2,
    length: 40,
    spawnRadius: 20,
};

/** Game over: the ghost's spirit drifting up and away. */
export const DEATH_WISPS: BurstPreset = {
    shape: 'circle',
    layer: 'world',
    count: [10, 12],
    speed: [30, 80],
    angle: UP,
    spread: 1.4,
    life: [0.9, 1.4],
    size: [12, 22],
    sizeEnd: 1.8,
    tones: [T.ghost, T.spirit],
    alpha: 0.35,
    gravity: -20,
    drag: 0.5,
    fadeIn: 0.1,
    spawnRadius: 18,
};

export const DEATH_RING: BurstPreset = {
    shape: 'ring',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.5, 0.5],
    size: [50, 50],
    sizeEnd: 3.4,
    tones: [T.spirit],
    alpha: 0.8,
    length: 5,
};

/* =====================================================================
 * SCORE MILESTONES - screen space, around the message
 * ===================================================================== */

export const MILESTONE_GHOSTS: BurstPreset = {
    shape: 'ghost',
    layer: 'screen',
    count: [2, 2],
    speed: [60, 120],
    angle: UP,
    spread: 2.4,
    life: [1.0, 1.4],
    size: [18, 26],
    sizeEnd: 0.85,
    tones: [T.ghost],
    alpha: 0.55,
    fadeIn: 0.12,
    drag: 0.8,
    spawnRadius: 30,
};

export const MILESTONE_SPARKLES: BurstPreset = {
    shape: 'sparkle',
    layer: 'screen',
    count: [8, 10],
    speed: [120, 240],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.5, 0.8],
    size: [9, 14],
    sizeEnd: 0.3,
    tones: [T.gold, T.orange, T.spirit],
    alpha: 0.95,
    drag: 2.2,
    flicker: true,
    spawnRadius: 20,
};

/* =====================================================================
 * EVENT THEME - neon lime and magenta, for mid-run events and Bounty coins
 * ===================================================================== */

/** Coin Rush announcement: lime sparks across the banner. */
export const EVENT_SPARKLES_LIME: BurstPreset = {
    shape: 'sparkle',
    layer: 'screen',
    count: [14, 18],
    speed: [140, 300],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.5, 0.9],
    size: [9, 15],
    sizeEnd: 0.3,
    tones: [T.lime, T.limeCore, T.white],
    alpha: 0.95,
    drag: 2.2,
    flicker: true,
    spawnRadius: 60,
};

/** Monster Mash announcement: magenta sparks across the banner. */
export const EVENT_SPARKLES_MAGENTA: BurstPreset = {
    ...EVENT_SPARKLES_LIME,
    tones: [T.magenta, T.magentaCore, T.lime],
};

/** A Bounty coin collected: a magenta and lime pop, richer than a coin. */
export const BOUNTY_SPARKLE: BurstPreset = {
    shape: 'sparkle',
    layer: 'world',
    count: [7, 9],
    speed: [70, 170],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.3, 0.5],
    size: [8, 14],
    sizeEnd: 0.3,
    tones: [T.magenta, T.magentaCore, T.lime],
    alpha: 0.95,
    drag: 3,
    scroll: 0.6,
};

export const BOUNTY_GLOW: BurstPreset = {
    shape: 'circle',
    layer: 'world',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.22, 0.22],
    size: [30, 30],
    sizeEnd: 2,
    tones: [T.magenta],
    alpha: 0.4,
    scroll: 0.6,
};

/* =====================================================================
 * HUD - tiny and brief, aimed at the element that changed
 * ===================================================================== */

/** The skull that just went out cracks apart. */
export const SKULL_SHARDS: BurstPreset = {
    shape: 'square',
    layer: 'hud',
    count: [7, 9],
    speed: [60, 140],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.3, 0.5],
    size: [2, 4],
    sizeEnd: 0.5,
    tones: [T.danger, T.white, T.ghost],
    alpha: 1,
    gravity: 260,
    drag: 1.5,
};

/** Blue flame sparks off the multiplier badge as it levels up. */
export const BADGE_SPARKS: BurstPreset = {
    shape: 'square',
    layer: 'hud',
    count: [8, 10],
    speed: [50, 130],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.3, 0.5],
    size: [2, 4],
    sizeEnd: 0.4,
    tones: [T.flame, T.flameCore, T.white],
    alpha: 1,
    gravity: -40,
    drag: 2,
    spawnRadius: 12,
};

/** Gold sparkle off the score at a milestone. */
export const SCORE_SPARKLES: BurstPreset = {
    shape: 'sparkle',
    layer: 'hud',
    count: [6, 8],
    speed: [40, 110],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.4, 0.6],
    size: [5, 9],
    sizeEnd: 0.3,
    tones: [T.gold, T.white, T.orange],
    alpha: 1,
    drag: 2,
    flicker: true,
    spawnRadius: 14,
};

/* =====================================================================
 * AMBIENT - roadside only, never over the lanes
 * ===================================================================== */

export const AMBIENT_EMBER: BurstPreset = {
    shape: 'square',
    layer: 'ambient',
    count: [1, 1],
    speed: [8, 24],
    angle: UP,
    spread: 1.2,
    life: [2.5, 4],
    size: [2, 4],
    sizeEnd: 0.6,
    tones: [T.ember, T.orange, T.gold],
    alpha: 0.75,
    scroll: 0.9,
    fadeIn: 0.2,
    flicker: true,
};

export const AMBIENT_WISP: BurstPreset = {
    shape: 'circle',
    layer: 'ambient',
    count: [1, 1],
    speed: [5, 15],
    angle: UP,
    spread: Math.PI,
    life: [3, 4.5],
    size: [14, 26],
    sizeEnd: 1.4,
    tones: [T.ghost, T.spirit],
    alpha: 0.08,
    scroll: 0.75,
    fadeIn: 0.3,
};

/** Carnival lights twinkling on the roadside. */
export const AMBIENT_SPARKLE: BurstPreset = {
    shape: 'sparkle',
    layer: 'ambient',
    count: [1, 1],
    speed: [0, 6],
    angle: UP,
    spread: FULL_CIRCLE,
    life: [0.8, 1.4],
    size: [6, 10],
    sizeEnd: 0.6,
    tones: [T.gold, T.spirit, T.spectral, T.orange],
    alpha: 0.8,
    scroll: 1,
    fadeIn: 0.25,
    flicker: true,
};

/* =====================================================================
 * HALLOWEEN - lightning, slime, pumpkins and mist
 * ===================================================================== */

/** A fork of lightning, one frame of a flicker: drawn from the top of the screen at the event's start. */
export const LIGHTNING_BOLT: BurstPreset = {
    shape: 'bolt',
    layer: 'screen',
    count: [1, 1],
    speed: [0, 0],
    angle: 0,
    spread: 0,
    life: [0.24, 0.24],
    size: [7, 9],
    sizeEnd: 1,
    tones: [T.white],
    alpha: 1,
    flicker: true,
    length: 900,
};

/** Hitting something splatters green slime instead of (and on top of) the chips. */
export const SLIME_SPLAT: BurstPreset = {
    shape: 'circle',
    layer: 'world',
    count: [14, 20],
    speed: [120, 380],
    angle: DOWN,
    spread: 2.8,
    life: [0.45, 0.8],
    size: [6, 13],
    sizeEnd: 0.25,
    tones: [T.lime, T.limeCore, T.spectral],
    alpha: 0.95,
    gravity: 900,
    drag: 2.2,
    scroll: 0.3,
    spawnRadius: 8,
};

/** A Bounty coin bursts into little jack-o'-lanterns. */
export const PUMPKIN_BURST: BurstPreset = {
    shape: 'pumpkin',
    layer: 'world',
    count: [4, 6],
    speed: [90, 230],
    angle: UP,
    spread: 2.6,
    life: [0.5, 0.85],
    size: [11, 17],
    sizeEnd: 0.5,
    tones: [T.orange, T.ember],
    alpha: 1,
    gravity: 520,
    drag: 1.4,
    scroll: 0.4,
    spawnRadius: 6,
};

/** Low mist drifting over the roadside, like a graveyard at night. */
export const AMBIENT_MIST: BurstPreset = {
    shape: 'circle',
    layer: 'ambient',
    count: [1, 1],
    speed: [6, 18],
    angle: RIGHT,
    spread: Math.PI,
    life: [5, 8],
    size: [90, 170],
    sizeEnd: 1.3,
    tones: [T.spirit, T.violet],
    alpha: 0.06,
    scroll: 0.5,
    fadeIn: 0.4,
};

/** High speed only: thin lines rushing past on the roadside. */
export const SPEED_LINE: BurstPreset = {
    shape: 'streak',
    layer: 'ambient',
    count: [1, 1],
    speed: [1, 1],
    angle: DOWN,
    spread: 0,
    life: [0.3, 0.45],
    size: [1.5, 2.5],
    sizeEnd: 1,
    tones: [T.ghost],
    alpha: 0.2,
    scroll: 1.7,
    fadeIn: 0.2,
    length: 70,
};

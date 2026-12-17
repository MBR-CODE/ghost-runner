/**
 * Shared gameplay constants and layout maths.
 *
 * These values used to be duplicated across Player, Obstacle, TrackRenderer and
 * BackgroundRenderer. They live here so lane positions can never drift apart
 * between gameplay and rendering.
 */

/* =====================================================================
 * TRACK LAYOUT
 * ===================================================================== */

export const LANE_COUNT = 3;

export const ROAD_WIDTH_RATIO = 0.55;

export const MAX_ROAD_WIDTH = 760;

/** Vertical size of one repeating world section, in pixels. */
export const SECTION_HEIGHT = 460;

/** Spacing between the scrolling road dashes, in pixels. */
export const ROAD_MARKER_SPACING = 110;

/* =====================================================================
 * PLAYER LAYOUT
 * ===================================================================== */

export const PLAYER_BASE_Y_RATIO = 0.85;

export const JUMP_HEIGHT_RATIO = 0.16;

/* =====================================================================
 * PLAYER TIMING
 * ===================================================================== */

export const JUMP_DURATION = 0.65;

export const SLIDE_DURATION = 0.7;

/**
 * Cooldown after a slide ends before another may start.
 *
 * Guarantees a visible return to the running state between slides, so chained
 * slides cannot add up to permanent immunity to low obstacles. Short enough to
 * be imperceptible when sliding at a normal cadence.
 */
export const SLIDE_RECOVERY = 0.12;

/**
 * How long a jump or slide pressed while unavailable - mid-slide, mid-jump,
 * or in the slide recovery - is remembered and performed as soon as it can be.
 *
 * Without it a press a few frames early was silently dropped, which reads as
 * the controls missing an input. Short enough that a stale press never fires
 * when the player no longer wants it.
 */
export const ACTION_BUFFER_TIME = 0.15;

/** Seconds of immunity after taking a hit. */
export const INVINCIBLE_DURATION = 1.25;

/** Full on/off cycles per second while invincible. */
export const INVINCIBLE_BLINK_HZ = 10;

export const STARTING_LIVES = 3;

/** Lane interpolation rate. Higher is snappier. */
export const LANE_MOVE_SPEED = 9;

/* =====================================================================
 * PACE
 * ===================================================================== */

/** World scroll speed at the start of a run, in pixels per second. */
export const WORLD_BASE_SPEED = 380;

/**
 * Tempo: how much faster than real time the simulation runs.
 *
 * Scaling the clock, rather than only the scroll speed, speeds up everything
 * together - jumps, slides, lane changes, pattern spacing, the multiplier
 * timer - so every authored pattern stays exactly as fair as it was, just
 * quicker. It starts brisk, climbs with the ramp and the endurance curve, and
 * is held at 1 while the first-run tutorial teaches the controls.
 */
export const TEMPO_BASE = 1.25;

/** Tempo added across the opening ramp. */
export const TEMPO_RAMP_GAIN = 0.13;

/** Tempo added across the endurance curve, on top of the ramp. */
export const TEMPO_ENDURANCE_GAIN = 0.07;

/* =====================================================================
 * PICKUPS
 * ===================================================================== */

/** Coins awarded per coin, before the multiplier. */
export const COIN_BASE_VALUE = 1;

/** Distance between consecutive coins along a line, in pixels. */
export const COIN_SPACING = 46;

export const COINS_PER_LINE_MIN = 3;

export const COINS_PER_LINE_MAX = 5;

/** Chance a spawned pattern carries a coin line at all. */
export const COIN_LINE_CHANCE = 0.8;

/** Pickup collision box at scale 1.0. */
export const PICKUP_COLLISION_WIDTH = 40;

export const PICKUP_COLLISION_HEIGHT = 52;

/**
 * Ground pickups sit slightly below the player anchor.
 *
 * Verified against the real hitboxes: at this offset a ground coin overlaps
 * the running player by 31px and the sliding player by 13px, and is out of
 * reach at the top of a jump. Sliding therefore still collects ground coins;
 * jumping forfeits them.
 */
export const PICKUP_GROUND_OFFSET = 24;

/**
 * Air pickups sit at a fraction of the jump height.
 *
 * Viewport-relative, like the jump itself, so the arc stays reachable on every
 * screen. At this ratio an air coin only overlaps the player near the apex.
 */
export const PICKUP_AIR_OFFSET_RATIO = -0.72;

/** Obstacle collision boxes are expanded by this before testing pickup cells. */
export const PICKUP_CLEARANCE = 30;

/**
 * Minimum gap between a lane change and a height change on a coin line.
 *
 * Keeps a single coin from ever demanding two inputs at once.
 */
export const MIN_ACTION_SEPARATION = 120;

/**
 * Chance a pattern with a coin line also carries a Soul Flame.
 *
 * Roughly one Flame every 5-7 seconds, so a 3x-4x streak is an ordinary goal
 * rather than a lucky run. It used to be 0.14, about one every 10-15 seconds,
 * which left the multiplier hovering at 1x-2x.
 */
export const SOUL_FLAME_CHANCE = 0.24;

/**
 * Chance a coin line also gets a Bounty line in another lane.
 *
 * This is deliberate risk and reward: the Bounty coins are worth more, but
 * they sit across from the ordinary line, so taking them means leaving it.
 * Every Bounty coin is still individually safe to collect.
 */
export const BOUNTY_CHANCE = 0.3;

/** Bounty coins in a line. */
export const BOUNTY_COUNT_MIN = 2;

export const BOUNTY_COUNT_MAX = 3;

/** What a Bounty coin is worth, as a multiple of a plain coin. */
export const BOUNTY_VALUE = 3;

/* =====================================================================
 * MULTIPLIER
 * ===================================================================== */

export const MULTIPLIER_MIN = 1;

export const MULTIPLIER_MAX = 5;

/** Seconds a multiplier level lasts without being topped up. */
export const MULTIPLIER_DURATION = 8.0;

/** Fraction of the full timer restored after a demotion. */
export const DECAY_REFILL = 0.6;

/** Seconds a near miss adds to the multiplier timer. */
export const NEAR_MISS_TIME = 2.0;

/**
 * Near-miss threshold for dodging a block, in pixels at scale 1.0.
 *
 * Only reachable mid lane-change: parked in an adjacent lane the gap is about
 * 170px, far outside this window.
 */
export const NEAR_MISS_GAP_LANE = 60;

/**
 * Near-miss threshold for jumping or sliding past an obstacle, in seconds.
 *
 * A jump or slide is cleared by being in the right state while the obstacle
 * passes. Whatever spare time the action had - before the obstacle arrived, or
 * after it left - is its slack; a clear with less than this left is a near
 * miss. Measuring time rather than distance treats a jump and a slide alike:
 * a slide keeps the ghost a fixed distance below the bar however well it was
 * timed, so a distance check credited every slide.
 */
export const NEAR_MISS_TIME_SLACK = 0.06;

/**
 * Coins for clearing a jump or slide obstacle by actually jumping or sliding,
 * before the multiplier and any event bonus.
 *
 * This is what makes the move worth doing: a hurdle in your lane is a payday,
 * not just something to survive. It is worth many plain coins on purpose - the
 * ghost cannot grab a coin line and also vault a hurdle in the same instant,
 * so the choice is real.
 */
export const CLEAR_BONUS_COINS = 20;

/**
 * Coins a near miss pays out, before the multiplier and any event bonus.
 *
 * Paid at every multiplier level, including 1x. The timer extension still only
 * applies from 2x up, but a near miss no longer pays nothing at 1x.
 */
export const NEAR_MISS_BONUS_COINS = 2;

/* =====================================================================
 * RESPONSIVE GAMEPLAY SCALE
 * ===================================================================== */

/**
 * Lane width at the 1280px design resolution.
 *
 * Used as the reference for the gameplay scale below, so a 1280-wide (or
 * wider) viewport renders at scale 1.0 and behaves exactly as it always has.
 */
const REFERENCE_LANE_WIDTH =
    (1280 * ROAD_WIDTH_RATIO) / LANE_COUNT;

/**
 * Lower bound on the gameplay scale.
 *
 * Without a floor, a 375px phone would scale everything to 0.29 and the game
 * would become unreadable. 0.45 keeps entities comfortably inside a lane while
 * staying large enough to see.
 */
const MIN_GAMEPLAY_SCALE = 0.45;

export function clamp(
    value: number,
    min: number,
    max: number,
): number {
    return Math.min(max, Math.max(min, value));
}

/** Road width for the current canvas, capped at MAX_ROAD_WIDTH. */
export function getRoadWidth(
    canvasWidth: number,
): number {
    return Math.min(
        canvasWidth * ROAD_WIDTH_RATIO,
        MAX_ROAD_WIDTH,
    );
}

export function getLaneWidth(
    canvasWidth: number,
): number {
    return getRoadWidth(canvasWidth) / LANE_COUNT;
}

/**
 * Horizontal centre of a lane.
 *
 * @param laneOffset -1 = left, 0 = centre, +1 = right. Fractional values are
 *                   valid and are used while sliding between lanes.
 */
export function getLaneCenterX(
    canvasWidth: number,
    laneOffset: number,
): number {
    return (
        canvasWidth / 2 +
        laneOffset * getLaneWidth(canvasWidth)
    );
}

export function getPlayerBaseY(
    canvasHeight: number,
): number {
    return canvasHeight * PLAYER_BASE_Y_RATIO;
}

export function getJumpHeight(
    canvasHeight: number,
): number {
    return canvasHeight * JUMP_HEIGHT_RATIO;
}

/**
 * Uniform scale applied to the player and obstacles so entities stay inside a
 * lane on narrow viewports.
 *
 * At 1280px and wider this returns exactly 1.0, so desktop gameplay is
 * unchanged. Below that it shrinks with the lane, which is what makes the game
 * playable on a phone: at 375px an unscaled 110px-wide obstacle is wider than
 * the 69px lane and can clip a player standing in the neighbouring lane.
 */
export function getGameplayScale(
    canvasWidth: number,
): number {
    return clamp(
        getLaneWidth(canvasWidth) / REFERENCE_LANE_WIDTH,
        MIN_GAMEPLAY_SCALE,
        1,
    );
}

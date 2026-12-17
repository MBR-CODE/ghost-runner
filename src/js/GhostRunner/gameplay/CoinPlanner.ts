import {
    getObstacleSpec,
    type ObstacleType,
} from '../entities/Obstacle';

import {
    Pickup,
    type PickupHeight,
    type PickupLane,
} from '../entities/Pickup';

import type {
    ObstaclePattern,
    PatternObstacle,
} from './ObstaclePatterns';

import {
    BOUNTY_CHANCE,
    BOUNTY_COUNT_MAX,
    BOUNTY_COUNT_MIN,
    COIN_LINE_CHANCE,
    COIN_SPACING,
    COINS_PER_LINE_MAX,
    COINS_PER_LINE_MIN,
    LANE_COUNT,
    MIN_ACTION_SEPARATION,
    PICKUP_AIR_OFFSET_RATIO,
    PICKUP_CLEARANCE,
    PICKUP_COLLISION_HEIGHT,
    PICKUP_GROUND_OFFSET,
    SOUL_FLAME_CHANCE,
} from '../core/Constants';

/**
 * Places coins and Soul Flames around a spawned obstacle pattern.
 *
 * This is not a spawner. GameWorld.spawnPattern() calls it with the pattern it
 * has just spawned, and the pickups it returns ride the same world Y axis as
 * that pattern's obstacles - there is exactly one spawning authority.
 *
 * Two guarantees hold by construction rather than by tuning:
 *
 * 1. At most ONE ordinary coin line per pattern, laid along a single lane. The
 *    one exception is the Bounty line (see planBounty), which is the whole
 *    point: a second, richer line in another lane that the player may choose
 *    to go for instead.
 * 2. A pickup is only ever emitted into a SAFE cell. Anything that would sit
 *    inside an obstacle, or that could not be collected without eating a hit,
 *    is dropped rather than relocated.
 */

/**
 * Which pickup heights may coexist with an obstacle in the same lane.
 *
 * This matrix is the heart of the safety rules:
 *
 * - ground + low    the intended slide line; the player slides underneath and
 *                   still reaches ground coins.
 * - air + high      the intended jump arc.
 *
 * Everything else is either physically blocked (anything with a block, or an
 * air coin over a low obstacle) or simply uncollectable - a ground coin at a
 * high obstacle cannot be taken, because clearing that obstacle means being in
 * the air, where ground coins are out of reach.
 */
const HEIGHT_COMPATIBILITY: Record<
    PickupHeight,
    Record<ObstacleType, boolean>
> = {
    ground: {
        block: false,
        high: false,
        low: true,
    },

    air: {
        block: false,
        high: true,
        low: false,
    },
};

interface LaneAssessment {
    lane: PickupLane;
    blockCount: number;
    actionCount: number;
    obstacles: PatternObstacle[];
}

/** Vertical screen offset a pickup of this height is drawn/collected at. */
function pickupYOffset(
    height: PickupHeight,
    scale: number,
    jumpHeight: number,
): number {
    if (height === 'air') {
        return PICKUP_AIR_OFFSET_RATIO * jumpHeight;
    }

    return PICKUP_GROUND_OFFSET * scale;
}

/**
 * True when a pickup would sit too close to an incompatible obstacle.
 *
 * Both entities live on the same world Y axis: worldY = baseY - offset, then
 * shifted by their own screen offset. The separation between them is therefore
 * the difference of their pattern offsets plus the difference of their screen
 * offsets.
 */
function isForbidden(
    height: PickupHeight,
    offset: number,
    lane: PickupLane,
    obstacles: PatternObstacle[],
    scale: number,
    jumpHeight: number,
): boolean {
    const pickupOffsetY = pickupYOffset(
        height,
        scale,
        jumpHeight,
    );

    for (const obstacle of obstacles) {
        if (obstacle.lane !== lane) {
            continue;
        }

        if (
            HEIGHT_COMPATIBILITY[height][obstacle.type]
        ) {
            continue;
        }

        const spec = getObstacleSpec(obstacle.type);

        const obstacleOffsetY =
            spec.screenYOffset * scale;

        const separation =
            obstacle.offset -
            offset +
            (pickupOffsetY - obstacleOffsetY);

        const clearance =
            ((PICKUP_COLLISION_HEIGHT +
                spec.collisionHeight) /
                2 +
                PICKUP_CLEARANCE) *
            scale;

        if (Math.abs(separation) < clearance) {
            return true;
        }
    }

    return false;
}

/** Groups a pattern's obstacles by lane and counts what each lane demands. */
function assessLanes(
    pattern: ObstaclePattern,
): LaneAssessment[] {
    const assessments: LaneAssessment[] = [];

    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const obstacles = pattern.obstacles.filter(
            (obstacle) => obstacle.lane === lane,
        );

        assessments.push({
            lane: lane as PickupLane,

            blockCount: obstacles.filter(
                (obstacle) => obstacle.type === 'block',
            ).length,

            actionCount: obstacles.filter(
                (obstacle) => obstacle.type !== 'block',
            ).length,

            obstacles,
        });
    }

    return assessments;
}

/**
 * Picks the single lane the coin line runs along.
 *
 * Preference order:
 *
 * 1. A lane whose only demand is one jump or one slide. Choosing it is what
 *    makes air arcs and slide lines appear at all, and it quietly teaches the
 *    pattern's intended solution.
 * 2. A completely clear lane.
 * 3. Whatever lane is least obstructed. Coins that still land badly are
 *    dropped later by the forbidden-cell filter.
 */
function chooseLane(
    pattern: ObstaclePattern,
): LaneAssessment {
    const lanes = assessLanes(pattern);

    const actionLanes = lanes.filter(
        (lane) =>
            lane.blockCount === 0 &&
            lane.actionCount === 1,
    );

    if (actionLanes.length > 0) {
        return pickPreferred(actionLanes);
    }

    const clearLanes = lanes.filter(
        (lane) => lane.obstacles.length === 0,
    );

    if (clearLanes.length > 0) {
        return pickPreferred(clearLanes);
    }

    return [...lanes].sort(
        (a, b) =>
            a.blockCount * 10 +
            a.actionCount -
            (b.blockCount * 10 + b.actionCount),
    )[0];
}

/** Prefers the centre lane, otherwise varies so lines are not always left. */
function pickPreferred(
    candidates: LaneAssessment[],
): LaneAssessment {
    const centre = candidates.find(
        (candidate) => candidate.lane === 1,
    );

    if (centre) {
        return centre;
    }

    return candidates[
        Math.floor(Math.random() * candidates.length)
    ];
}

/**
 * Chooses the height for a coin at this offset.
 *
 * A coin riding over a high obstacle becomes an air coin so it sits on the
 * jump arc; everything else stays on the ground.
 */
function chooseHeight(
    offset: number,
    lane: LaneAssessment,
    scale: number,
): PickupHeight {
    for (const obstacle of lane.obstacles) {
        if (obstacle.type !== 'high') {
            continue;
        }

        const spec = getObstacleSpec(obstacle.type);

        const reach =
            ((PICKUP_COLLISION_HEIGHT +
                spec.collisionHeight) /
                2 +
                PICKUP_CLEARANCE) *
            scale;

        if (
            Math.abs(obstacle.offset - offset) < reach
        ) {
            return 'air';
        }
    }

    return 'ground';
}

export interface CoinPlanContext {
    /** World Y the pattern's offset 0 spawned at. */
    baseY: number;

    /** Speed the pattern's obstacles were given. */
    speed: number;

    /** Responsive gameplay scale at spawn time. */
    scale: number;

    /** Jump height at spawn time, for air placement. */
    jumpHeight: number;

    /** Chance of a coin line. Defaults to COIN_LINE_CHANCE. */
    lineChance?: number;

    /** Coins added to the line's normal count. Defaults to 0. */
    extraCoins?: number;

    /** Chance of a Bounty line. Defaults to BOUNTY_CHANCE. */
    bountyChance?: number;
}

interface PlannedCoin {
    offset: number;
    height: PickupHeight;
}

/**
 * Lays `count` coins along one lane, keeping only the cells that are safe.
 *
 * Cells that would sit in an obstacle, or that could not be collected without
 * eating a hit, are dropped rather than relocated, so the result may be
 * shorter than `count` or empty.
 */
function planLine(
    pattern: ObstaclePattern,
    lane: LaneAssessment,
    count: number,
    context: CoinPlanContext,
): PlannedCoin[] {
    const maxOffset = pattern.obstacles.reduce(
        (highest, obstacle) =>
            Math.max(highest, obstacle.offset),
        0,
    );

    /*
     * Spread the line across the pattern when the pattern is longer than the
     * line, otherwise use the nominal spacing. Starting at offset 0 keeps
     * every coin above the screen at spawn, so nothing pops into view.
     */
    const step =
        count > 1
            ? Math.max(
                  COIN_SPACING,
                  maxOffset / (count - 1),
              )
            : COIN_SPACING;

    const planned: PlannedCoin[] = [];

    for (let index = 0; index < count; index++) {
        const offset = index * step;

        const height = chooseHeight(
            offset,
            lane,
            context.scale,
        );

        if (
            isForbidden(
                height,
                offset,
                lane.lane,
                pattern.obstacles,
                context.scale,
                context.jumpHeight,
            )
        ) {
            continue;
        }

        /*
         * Never ask for a height change so soon after the previous coin that
         * the player would have to act twice at once.
         */
        const previous =
            planned[planned.length - 1];

        if (
            previous &&
            previous.height !== height &&
            offset - previous.offset <
                MIN_ACTION_SEPARATION
        ) {
            continue;
        }

        planned.push({ offset, height });
    }

    return planned;
}

/**
 * Plans a Bounty line: a short run of high-value coins in a lane other than
 * the ordinary line's.
 *
 * It starts level with the ordinary line, so the player has to pick one. Every
 * Bounty coin is individually safe, but reaching it may mean leaving the safer
 * lane for a tighter one - that is the risk the extra value pays for.
 *
 * @returns the pickups, or none when no other lane has room for a line.
 */
function planBounty(
    pattern: ObstaclePattern,
    mainLane: PickupLane,
    context: CoinPlanContext,
): Pickup[] {
    const candidates = assessLanes(pattern)
        .filter((candidate) => candidate.lane !== mainLane)
        .sort(() => Math.random() - 0.5);

    const count =
        BOUNTY_COUNT_MIN +
        Math.floor(
            Math.random() *
                (BOUNTY_COUNT_MAX - BOUNTY_COUNT_MIN + 1),
        );

    for (const candidate of candidates) {
        const planned = planLine(
            pattern,
            candidate,
            count,
            context,
        );

        if (planned.length < BOUNTY_COUNT_MIN) {
            continue;
        }

        return planned.map(
            (entry) =>
                new Pickup(
                    candidate.lane,
                    'bounty',
                    entry.height,
                    context.baseY - entry.offset,
                    context.speed,
                ),
        );
    }

    return [];
}

/**
 * Builds the pickups for one spawned pattern.
 *
 * Returns an empty array when the pattern gets no line, which is both a
 * deliberate rhythm choice (COIN_LINE_CHANCE) and the safe fallback when every
 * candidate cell turns out to be forbidden.
 */
export function planPickups(
    pattern: ObstaclePattern,
    context: CoinPlanContext,
): Pickup[] {
    if (
        Math.random() >
        (context.lineChance ?? COIN_LINE_CHANCE)
    ) {
        return [];
    }

    const lane = chooseLane(pattern);

    const count =
        COINS_PER_LINE_MIN +
        Math.floor(
            Math.random() *
                (COINS_PER_LINE_MAX -
                    COINS_PER_LINE_MIN +
                    1),
        ) +
        (context.extraCoins ?? 0);

    const planned = planLine(
        pattern,
        lane,
        count,
        context,
    );

    if (planned.length === 0) {
        return [];
    }

    /*
     * At most one Soul Flame, and only in place of a ground coin, so it can
     * never demand a jump or a slide to reach.
     */
    let soulFlameIndex = -1;

    if (Math.random() < SOUL_FLAME_CHANCE) {
        const groundIndexes = planned
            .map((entry, index) =>
                entry.height === 'ground' ? index : -1,
            )
            .filter((index) => index >= 0);

        if (groundIndexes.length > 0) {
            soulFlameIndex =
                groundIndexes[
                    Math.floor(
                        groundIndexes.length / 2,
                    )
                ];
        }
    }

    const pickups = planned.map(
        (entry, index) =>
            new Pickup(
                lane.lane,
                index === soulFlameIndex
                    ? 'soulFlame'
                    : 'coin',
                entry.height,
                context.baseY - entry.offset,
                context.speed,
            ),
    );

    if (
        Math.random() <
        (context.bountyChance ?? BOUNTY_CHANCE)
    ) {
        pickups.push(
            ...planBounty(pattern, lane.lane, context),
        );
    }

    return pickups;
}

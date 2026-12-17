import { ObstacleType } from '../entities/Obstacle';

export type PatternLane = 0 | 1 | 2;

export interface PatternObstacle {
    lane: PatternLane;

    type: ObstacleType;

    /**
     * Vertical distance in pixels from the pattern's
     * first obstacle.
     *
     * Positive values spawn the obstacle farther ahead.
     */
    offset: number;
}

export interface ObstaclePattern {
    name: string;

    obstacles: PatternObstacle[];

    /**
     * Minimum time, in seconds, this pattern needs before the next one may
     * spawn.
     *
     * A pattern's obstacles all spawn at once at different Y offsets, so a long
     * pattern such as `zigZag` (offsets up to 320px) occupies the track for
     * noticeably longer than a lone block. Without this, the difficulty-driven
     * spawn interval could drop below the time a long pattern needs and the
     * next pattern would overlap it, producing genuinely unreadable
     * situations.
     *
     * GameWorld takes the larger of this value and the difficulty interval.
     * See GameWorld.scheduleNextSpawn().
     */
    duration: number;
}

/**
 * Obstacle patterns are grouped by gameplay difficulty.
 *
 * The goal is:
 *
 * EASY
 * - Teach lane movement.
 *
 * MEDIUM
 * - Introduce jump/slide.
 * - Introduce movement sequences.
 *
 * HARD
 * - Combine movement with vertical actions.
 * - Create faster reaction sequences.
 */
const patterns: ObstaclePattern[] = [

    // =========================================================
    // EASY
    // =========================================================

    {
        name: 'singleCenter',
        obstacles: [
            {
                lane: 1,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 0.7,
    },

    {
        name: 'singleLeft',
        obstacles: [
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 0.7,
    },

    {
        name: 'singleRight',
        obstacles: [
            {
                lane: 2,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 0.7,
    },

    /**
     * Two lanes blocked.
     *
     * One safe lane remains.
     */
    {
        name: 'twoLeft',
        obstacles: [
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
            {
                lane: 1,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    {
        name: 'twoRight',
        obstacles: [
            {
                lane: 1,
                type: 'block',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    {
        name: 'outsideLanes',
        obstacles: [
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    // =========================================================
    // MEDIUM
    // =========================================================

    /**
     * Forces the player to move from left to right.
     */
    {
        name: 'leftThenRight',
        obstacles: [
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 180,
            },
        ],
        duration: 1.1,
    },

    /**
     * Forces the player to move from right to left.
     */
    {
        name: 'rightThenLeft',
        obstacles: [
            {
                lane: 2,
                type: 'block',
                offset: 0,
            },
            {
                lane: 0,
                type: 'block',
                offset: 180,
            },
        ],
        duration: 1.1,
    },

    /**
     * Introduces jumping.
     */
    {
        name: 'jumpCenter',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    {
        name: 'jumpLeft',
        obstacles: [
            {
                lane: 0,
                type: 'high',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    {
        name: 'jumpRight',
        obstacles: [
            {
                lane: 2,
                type: 'high',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    /**
     * Introduces sliding.
     */
    {
        name: 'slideCenter',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    {
        name: 'slideLeft',
        obstacles: [
            {
                lane: 0,
                type: 'low',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    {
        name: 'slideRight',
        obstacles: [
            {
                lane: 2,
                type: 'low',
                offset: 0,
            },
        ],
        duration: 0.9,
    },

    /**
     * Vertical obstacle followed by a lane change.
     *
     * The 180px gap gives the player time to react.
     */
    {
        name: 'jumpThenMove',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
            {
                lane: 0,
                type: 'block',
                offset: 180,
            },
        ],
        duration: 1.2,
    },

    {
        name: 'slideThenMove',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 180,
            },
        ],
        duration: 1.2,
    },

    // =========================================================
    // HARD
    // =========================================================

    /**
     * Three-lane sequence.
     */
    {
        name: 'laneSequence',
        obstacles: [
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
            {
                lane: 1,
                type: 'block',
                offset: 150,
            },
            {
                lane: 2,
                type: 'block',
                offset: 300,
            },
        ],
        duration: 1.6,
    },

    /**
     * Jump while another lane is blocked.
     *
     * Center remains safe if the player jumps.
     */
    {
        name: 'jumpWithSideBlock',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 1.0,
    },

    {
        name: 'jumpWithRightBlock',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 1.0,
    },

    /**
     * Slide while another lane is blocked.
     */
    {
        name: 'slideWithSideBlock',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 1.0,
    },

    {
        name: 'slideWithRightBlock',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 0,
            },
        ],
        duration: 1.0,
    },

    /**
     * Jump, then immediately prepare for a lane change.
     */
    {
        name: 'jumpThenLeft',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
            {
                lane: 0,
                type: 'block',
                offset: 240,
            },
        ],
        duration: 1.4,
    },

    {
        name: 'jumpThenRight',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 240,
            },
        ],
        duration: 1.4,
    },

    /**
     * Slide, then lane change.
     */
    {
        name: 'slideThenLeft',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
            {
                lane: 0,
                type: 'block',
                offset: 240,
            },
        ],
        duration: 1.4,
    },

    {
        name: 'slideThenRight',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 240,
            },
        ],
        duration: 1.4,
    },

    /**
     * Hard alternating sequence.
     */
    {
        name: 'zigZag',
        obstacles: [
            {
                lane: 0,
                type: 'block',
                offset: 0,
            },
            {
                lane: 2,
                type: 'block',
                offset: 160,
            },
            {
                lane: 0,
                type: 'block',
                offset: 320,
            },
        ],
        duration: 1.7,
    },

    /**
     * Vertical challenge followed by another vertical challenge.
     */
    {
        name: 'jumpThenSlide',
        obstacles: [
            {
                lane: 1,
                type: 'high',
                offset: 0,
            },
            {
                lane: 1,
                type: 'low',
                offset: 260,
            },
        ],
        duration: 1.5,
    },

    {
        name: 'slideThenJump',
        obstacles: [
            {
                lane: 1,
                type: 'low',
                offset: 0,
            },
            {
                lane: 1,
                type: 'high',
                offset: 260,
            },
        ],
        duration: 1.5,
    },
];

/**
 * Every authored pattern, read-only.
 *
 * Exposed so the coin planner's safety rules can be verified against the real
 * data rather than a copy of it.
 */
export function getAllPatterns(): readonly ObstaclePattern[] {
    return patterns;
}

// =============================================================
// DIFFICULTY TIERS
// =============================================================

/*
 * Tiers are exclusive, not cumulative.
 *
 * The old pools nested each tier inside the next, so at maximum difficulty a
 * single lone block was still as likely as a full zig-zag. Keeping the tiers
 * separate lets the weighting below decide how often each one appears.
 */

const EASY_NAMES = [
    'singleCenter',
    'singleLeft',
    'singleRight',
    'twoLeft',
    'twoRight',
    'outsideLanes',
];

const MEDIUM_NAMES = [
    'leftThenRight',
    'rightThenLeft',

    'jumpCenter',
    'jumpLeft',
    'jumpRight',

    'slideCenter',
    'slideLeft',
    'slideRight',

    'jumpThenMove',
    'slideThenMove',
];

const easyPatterns = patterns.filter(
    (pattern) => EASY_NAMES.includes(pattern.name),
);

const mediumPatterns = patterns.filter(
    (pattern) => MEDIUM_NAMES.includes(pattern.name),
);

const hardPatterns = patterns.filter(
    (pattern) =>
        !EASY_NAMES.includes(pattern.name) &&
        !MEDIUM_NAMES.includes(pattern.name),
);

// =============================================================
// TIER WEIGHTING
// =============================================================

interface TierWeights {
    easy: number;
    medium: number;
    hard: number;
}

/**
 * Tier mix at a few difficulty anchors, interpolated linearly in between.
 *
 * Easy patterns never vanish completely - an occasional breather keeps the
 * rhythm readable - but they drop from every spawn to roughly one in ten.
 */
const WEIGHT_ANCHORS: {
    difficulty: number;
    weights: TierWeights;
}[] = [
    { difficulty: 0.00, weights: { easy: 1.00, medium: 0.00, hard: 0.00 } },
    { difficulty: 0.20, weights: { easy: 0.70, medium: 0.30, hard: 0.00 } },
    { difficulty: 0.50, weights: { easy: 0.35, medium: 0.45, hard: 0.20 } },
    { difficulty: 1.00, weights: { easy: 0.10, medium: 0.35, hard: 0.55 } },
];

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function getTierWeights(difficulty: number): TierWeights {
    const d = Math.min(1, Math.max(0, difficulty));

    for (let i = 1; i < WEIGHT_ANCHORS.length; i++) {
        const previous = WEIGHT_ANCHORS[i - 1];
        const next = WEIGHT_ANCHORS[i];

        if (d <= next.difficulty) {
            const span =
                next.difficulty - previous.difficulty;

            const t =
                span === 0
                    ? 0
                    : (d - previous.difficulty) / span;

            return {
                easy: lerp(previous.weights.easy, next.weights.easy, t),
                medium: lerp(previous.weights.medium, next.weights.medium, t),
                hard: lerp(previous.weights.hard, next.weights.hard, t),
            };
        }
    }

    return WEIGHT_ANCHORS[WEIGHT_ANCHORS.length - 1].weights;
}

// =============================================================
// SELECTION
// =============================================================

/**
 * How many recently used patterns to avoid repeating.
 *
 * Small enough that every tier still has candidates left, large enough that
 * back-to-back and near-back-to-back repeats disappear.
 */
const RECENT_MEMORY = 5;

const recentNames: string[] = [];

function pickFrom(
    pool: ObstaclePattern[],
): ObstaclePattern | null {
    if (pool.length === 0) {
        return null;
    }

    /*
     * Prefer patterns that have not been seen recently. If the whole tier is
     * recent (a small tier early on) fall back to the full pool rather than
     * returning nothing.
     */
    const fresh = pool.filter(
        (pattern) => !recentNames.includes(pattern.name),
    );

    const candidates = fresh.length > 0 ? fresh : pool;

    return candidates[
        Math.floor(Math.random() * candidates.length)
    ];
}

/**
 * Returns an obstacle pattern for the current normalized difficulty (0 to 1).
 *
 * Selection is two stages: pick a tier using the difficulty-weighted mix, then
 * pick a pattern from that tier while avoiding the last few that were used.
 */
export function getRandomPattern(
    difficulty: number,
): ObstaclePattern {
    const weights = getTierWeights(difficulty);

    const total =
        weights.easy + weights.medium + weights.hard;

    let roll = Math.random() * total;

    const order: ObstaclePattern[][] = [];

    roll -= weights.easy;
    order.push(roll < 0 ? easyPatterns : []);

    if (roll >= 0) {
        roll -= weights.medium;
        order.push(roll < 0 ? mediumPatterns : hardPatterns);
    }

    /*
     * Walk the chosen tier first, then the others, so an empty tier can never
     * produce a missing pattern.
     */
    const chosen = order[order.length - 1];

    const fallbackOrder = [
        chosen,
        hardPatterns,
        mediumPatterns,
        easyPatterns,
    ];

    for (const pool of fallbackOrder) {
        const pattern = pickFrom(pool);

        if (pattern) {
            recentNames.push(pattern.name);

            if (recentNames.length > RECENT_MEMORY) {
                recentNames.shift();
            }

            return pickVariant(pattern);
        }
    }

    return patterns[0];
}

// =============================================================
// VARIANTS
// =============================================================

/**
 * Lane maps a pattern may be played through: as authored, mirrored, or moved
 * one lane over.
 *
 * Every authored pattern has a fixed handedness - laneSequence always runs
 * left to right, jumpThenMove always dodges left - so the same few shapes
 * came round in the same places. A variant keeps everything that makes the
 * pattern fair (the gaps, the actions, how many lanes stay open) and only
 * changes where on the track it happens.
 */
const LANE_MAPS: readonly ((lane: number) => number)[] = [
    (lane) => lane,
    (lane) => 2 - lane,
    (lane) => lane + 1,
    (lane) => lane - 1,
];

function pickVariant(
    pattern: ObstaclePattern,
): ObstaclePattern {
    const variants: ObstaclePattern[] = [];
    const seen = new Set<string>();

    for (const map of LANE_MAPS) {
        const obstacles = pattern.obstacles.map((obstacle) => ({
            ...obstacle,
            lane: map(obstacle.lane) as PatternLane,
        }));

        /* A shift that pushes an obstacle off the track is not a variant. */
        if (obstacles.some((obstacle) => obstacle.lane < 0 || obstacle.lane > 2)) {
            continue;
        }

        /* Symmetric patterns mirror onto themselves; count them once. */
        const key = obstacles
            .map((obstacle) => `${obstacle.lane}${obstacle.type}${obstacle.offset}`)
            .sort()
            .join('|');

        if (seen.has(key)) {
            continue;
        }

        seen.add(key);

        variants.push({ ...pattern, obstacles });
    }

    return variants[Math.floor(Math.random() * variants.length)];
}

// =============================================================
// TRANSITIONS
// =============================================================

/**
 * Clear time needed between two patterns when the second would otherwise
 * demand a two-lane dash: from either outside lane, straight across to the
 * other. Covers a reaction, two inputs and the move itself.
 */
const TRAVERSE_GAP = 0.85;

/**
 * Clear time needed when both rows ask for a jump or slide in the same lane:
 * the first action must finish (a slide lasts 0.7s) before the next can
 * start.
 */
const VERTICAL_RECOVERY_GAP = 0.85;

function rowAt(
    pattern: ObstaclePattern,
    offset: number,
): PatternObstacle[] {
    return pattern.obstacles.filter(
        (obstacle) => obstacle.offset === offset,
    );
}

/** Lanes a row leaves passable without a lane change (jumps and slides count). */
function openLanes(row: readonly PatternObstacle[]): number[] {
    return [0, 1, 2].filter(
        (lane) =>
            !row.some(
                (obstacle) =>
                    obstacle.lane === lane &&
                    obstacle.type === 'block',
            ),
    );
}

/** The distance of a pattern's last row behind its first, in pixels. */
export function getPatternLength(pattern: ObstaclePattern): number {
    return Math.max(
        ...pattern.obstacles.map((obstacle) => obstacle.offset),
    );
}

/**
 * Minimum seconds between the previous pattern's last row reaching the
 * player and the next pattern's first row doing so.
 *
 * Patterns are authored to be fair on their own; this is what keeps them
 * fair back to back. Most pairs need nothing extra (0); the two awkward
 * combinations get just enough room to be read and answered.
 */
export function getTransitionGap(
    previous: ObstaclePattern,
    next: ObstaclePattern,
): number {
    const lastRow = rowAt(previous, getPatternLength(previous));
    const firstRow = rowAt(next, 0);

    const exits = openLanes(lastRow);
    const entries = openLanes(firstRow);

    /*
     * The player may leave the last row in any open lane, so judge the worst
     * of them: how far it is to the nearest lane the next row leaves open.
     */
    const worstShift = Math.max(
        0,
        ...exits.map((exit) =>
            Math.min(...entries.map((entry) => Math.abs(entry - exit))),
        ),
    );

    let gap = worstShift >= 2 ? TRAVERSE_GAP : 0;

    const sharesVerticalLane = lastRow.some(
        (last) =>
            last.type !== 'block' &&
            firstRow.some(
                (first) =>
                    first.type !== 'block' &&
                    first.lane === last.lane,
            ),
    );

    if (sharesVerticalLane) {
        gap = Math.max(gap, VERTICAL_RECOVERY_GAP);
    }

    return gap;
}

/** Clears the recent-pattern memory. Called when a run restarts. */
export function resetPatternHistory(): void {
    recentNames.length = 0;
}

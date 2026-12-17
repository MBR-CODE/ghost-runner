import { describe, expect, it, vi } from 'vitest';

/* The engine needs a browser; the planner only reads the canvas size. */
vi.mock('littlejsengine', () => ({
    mainCanvasSize: { x: 1280, y: 720 },
}));

import {
    BOUNTY_COUNT_MAX,
    BOUNTY_COUNT_MIN,
    COINS_PER_LINE_MAX,
} from '../core/Constants';
import {
    getAllPatterns,
    type ObstaclePattern,
} from './ObstaclePatterns';
import {
    planPickups,
    type CoinPlanContext,
} from './CoinPlanner';

const BASE_Y = -100;

const context = (
    overrides: Partial<CoinPlanContext> = {},
): CoinPlanContext => ({
    baseY: BASE_Y,
    speed: 300,
    scale: 1,
    jumpHeight: 130,
    ...overrides,
});

const patterns = getAllPatterns();

/** Plans a pattern many times so the random choices all get exercised. */
function plan(
    pattern: ObstaclePattern,
    overrides: Partial<CoinPlanContext>,
    runs = 60,
) {
    return Array.from({ length: runs }, () =>
        planPickups(pattern, context(overrides)),
    );
}

describe('planPickups', () => {
    it('plans nothing when the line chance is zero', () => {
        for (const pattern of patterns) {
            for (const pickups of plan(pattern, { lineChance: -1 }, 5)) {
                expect(pickups).toEqual([]);
            }
        }
    });

    it('never plans a Bounty line when the Bounty chance is zero', () => {
        for (const pattern of patterns) {
            for (const pickups of plan(pattern, {
                lineChance: 1,
                bountyChance: 0,
            })) {
                expect(
                    pickups.some((pickup) => pickup.type === 'bounty'),
                ).toBe(false);
            }
        }
    });

    it('keeps every ordinary coin and flame in a single lane', () => {
        for (const pattern of patterns) {
            for (const pickups of plan(pattern, {
                lineChance: 1,
                bountyChance: 1,
            })) {
                const lanes = new Set(
                    pickups
                        .filter((pickup) => pickup.type !== 'bounty')
                        .map((pickup) => pickup.lane),
                );

                expect(lanes.size).toBeLessThanOrEqual(1);
            }
        }
    });

    it('puts Bounty coins in one lane, away from the ordinary line', () => {
        let sawBounty = false;

        for (const pattern of patterns) {
            for (const pickups of plan(pattern, {
                lineChance: 1,
                bountyChance: 1,
            })) {
                const bounty = pickups.filter(
                    (pickup) => pickup.type === 'bounty',
                );

                if (bounty.length === 0) {
                    continue;
                }

                sawBounty = true;

                const ordinary = pickups.filter(
                    (pickup) => pickup.type !== 'bounty',
                );

                const bountyLanes = new Set(bounty.map((pickup) => pickup.lane));

                expect(bountyLanes.size).toBe(1);
                expect(bounty.length).toBeGreaterThanOrEqual(BOUNTY_COUNT_MIN);
                expect(bounty.length).toBeLessThanOrEqual(BOUNTY_COUNT_MAX);
                expect(ordinary.length).toBeGreaterThan(0);
                expect(bountyLanes.has(ordinary[0].lane)).toBe(false);
            }
        }

        expect(sawBounty).toBe(true);
    });

    it('never plans a Bounty line without an ordinary line to choose against', () => {
        for (const pattern of patterns) {
            for (const pickups of plan(pattern, {
                lineChance: 1,
                bountyChance: 1,
            })) {
                if (pickups.length > 0) {
                    expect(
                        pickups.some((pickup) => pickup.type !== 'bounty'),
                    ).toBe(true);
                }
            }
        }
    });

    it('never puts a pickup on top of a block in its own lane', () => {
        for (const pattern of patterns) {
            for (const pickups of plan(pattern, {
                lineChance: 1,
                bountyChance: 1,
            })) {
                for (const pickup of pickups) {
                    const offset = BASE_Y - pickup.y;

                    const clash = pattern.obstacles.some(
                        (obstacle) =>
                            obstacle.type === 'block' &&
                            obstacle.lane === pickup.lane &&
                            obstacle.offset === offset,
                    );

                    expect(clash).toBe(false);
                }
            }
        }
    });

    it('starts every line above the spawn point', () => {
        for (const pattern of patterns) {
            for (const pickups of plan(pattern, {
                lineChance: 1,
                bountyChance: 1,
            })) {
                for (const pickup of pickups) {
                    expect(pickup.y).toBeLessThanOrEqual(BASE_Y);
                }
            }
        }
    });

    it('lengthens the line by the extra coins an event asks for', () => {
        const longest = (extraCoins: number) =>
            Math.max(
                ...patterns.flatMap((pattern) =>
                    plan(
                        pattern,
                        { lineChance: 1, bountyChance: 0, extraCoins },
                        30,
                    ).map((pickups) => pickups.length),
                ),
            );

        expect(longest(0)).toBeLessThanOrEqual(COINS_PER_LINE_MAX);
        expect(longest(3)).toBeGreaterThan(COINS_PER_LINE_MAX);
    });
});

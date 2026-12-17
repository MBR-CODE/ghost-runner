import { describe, expect, it, vi } from 'vitest';

/* The engine needs a browser; these only read the canvas size. */
vi.mock('littlejsengine', () => ({
    mainCanvasSize: { x: 1280, y: 720 },
}));

import { getPlayerBaseY } from '../core/Constants';
import { hitboxesOverlap } from '../core/Hitbox';
import { Obstacle, type ObstacleLane, type ObstacleType } from '../entities/Obstacle';
import { Player } from '../entities/Player';
import { evaluateClear } from './ClearBonus';
import { evaluateNearMiss } from './NearMiss';

const DT = 1 / 60;
const SPEED = 450;
const BASE_Y = getPlayerBaseY(720);
const LEAD = 1.2;

type Action = 'jump' | 'slide' | 'left' | 'none';

interface Result {
    hit: boolean;
    clears: number;
    near: boolean;
}

/**
 * Plays one obstacle past the player, in the order Game.ts does: collision,
 * then the clear check, then the near-miss check.
 */
function play(
    type: ObstacleType,
    options: { action: Action; at: number; lane?: ObstacleLane },
): Result {
    const player = new Player();
    const obstacle = new Obstacle(
        options.lane ?? 1,
        type,
        BASE_Y - SPEED * LEAD - (type === 'low' ? 52 : 0),
        SPEED,
    );

    let acted = false;
    let hit = false;
    let near = false;
    let clears = 0;

    for (let t = 0; t < LEAD + 1.2; t += DT) {
        if (!acted && t >= options.at) {
            acted = true;

            if (options.action === 'jump') {
                player.jump();
            } else if (options.action === 'slide') {
                player.slide();
            } else if (options.action === 'left') {
                player.moveLeft();
            }
        }

        player.update(DT);
        obstacle.update(DT);

        const matched =
            (obstacle.type === 'high' && player.verticalState === 'high') ||
            (obstacle.type === 'low' && player.verticalState === 'low');

        if (
            !obstacle.hasHitPlayer &&
            obstacle.canCollide() &&
            !matched &&
            hitboxesOverlap(player.getHitbox(), obstacle.getHitbox())
        ) {
            obstacle.hasHitPlayer = true;
            hit = true;
        }

        if (evaluateClear(obstacle, player)) {
            clears++;
        }

        if (evaluateNearMiss(obstacle, player)) {
            near = true;
        }
    }

    return { hit, clears, near };
}

/** The action time that clears the obstacle with the most room to spare. */
const WELL_TIMED = LEAD - 0.32;

describe('the jump and slide clear bonus', () => {
    it('pays for jumping a hurdle in your lane', () => {
        const result = play('high', { action: 'jump', at: WELL_TIMED });

        expect(result.hit).toBe(false);
        expect(result.clears).toBe(1);
    });

    it('pays for sliding under a bar in your lane', () => {
        const result = play('low', { action: 'slide', at: WELL_TIMED });

        expect(result.hit).toBe(false);
        expect(result.clears).toBe(1);
    });

    it('pays only once per obstacle', () => {
        expect(play('high', { action: 'jump', at: WELL_TIMED }).clears).toBe(1);
        expect(play('low', { action: 'slide', at: WELL_TIMED }).clears).toBe(1);
    });

    it('pays nothing for a hurdle you ran into', () => {
        const result = play('high', { action: 'none', at: 0 });

        expect(result.hit).toBe(true);
        expect(result.clears).toBe(0);
    });

    it('pays nothing for the wrong move', () => {
        const slidingUnderAHurdle = play('high', { action: 'slide', at: WELL_TIMED });
        const jumpingOverABar = play('low', { action: 'jump', at: WELL_TIMED });

        expect(slidingUnderAHurdle.clears).toBe(0);
        expect(jumpingOverABar.clears).toBe(0);
    });

    it('pays nothing for changing lane instead of jumping', () => {
        const result = play('high', { action: 'left', at: LEAD - 0.6 });

        expect(result.hit).toBe(false);
        expect(result.clears).toBe(0);
    });

    it('pays nothing for jumping while a hurdle passes in another lane', () => {
        for (const lane of [0, 2] as const) {
            const result = play('high', { action: 'jump', at: WELL_TIMED, lane });

            expect(result.hit).toBe(false);
            expect(result.clears).toBe(0);
        }
    });

    it('pays nothing for sliding while a bar passes in another lane', () => {
        for (const lane of [0, 2] as const) {
            const result = play('low', { action: 'slide', at: WELL_TIMED, lane });

            expect(result.clears).toBe(0);
        }
    });

    it('never pays for a block', () => {
        const result = play('block', { action: 'left', at: LEAD - 0.6 });

        expect(result.clears).toBe(0);
    });

    it('pays for every jump that gets past, however tight', () => {
        let cleared = 0;
        let paid = 0;

        for (let at = 0.2; at < LEAD + 0.5; at += 0.01) {
            const result = play('high', { action: 'jump', at });

            if (!result.hit) {
                cleared++;
                paid += result.clears;
            }
        }

        expect(cleared).toBeGreaterThan(0);
        expect(paid).toBe(cleared);
    });

    it('never pays for one that hit', () => {
        for (let at = 0.2; at < LEAD + 0.5; at += 0.01) {
            for (const type of ['high', 'low'] as const) {
                const result = play(type, {
                    action: type === 'high' ? 'jump' : 'slide',
                    at,
                });

                if (result.hit) {
                    expect(result.clears).toBe(0);
                }
            }
        }
    });
});

describe('near misses and obstacles in another lane', () => {
    it('are not credited for a hurdle in a different lane', () => {
        for (let at = 0.2; at < LEAD + 0.5; at += 0.01) {
            for (const lane of [0, 2] as const) {
                expect(
                    play('high', { action: 'jump', at, lane }).near,
                ).toBe(false);

                expect(
                    play('low', { action: 'slide', at, lane }).near,
                ).toBe(false);
            }
        }
    });

    it('are still credited for a tight jump in the same lane', () => {
        let near = 0;

        for (let at = 0.2; at < LEAD + 0.5; at += 0.01) {
            if (play('high', { action: 'jump', at }).near) {
                near++;
            }
        }

        expect(near).toBeGreaterThan(0);
    });
});

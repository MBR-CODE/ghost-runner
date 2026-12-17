import { describe, expect, it, vi } from 'vitest';

/* The engine needs a browser; these only read the canvas size. */
vi.mock('littlejsengine', () => ({
    mainCanvasSize: { x: 1280, y: 720 },
}));

import { getPlayerBaseY } from '../core/Constants';
import { hitboxesOverlap } from '../core/Hitbox';
import { Obstacle, type ObstacleType } from '../entities/Obstacle';
import { Player } from '../entities/Player';
import { evaluateNearMiss } from './NearMiss';

const DT = 1 / 60;
const SPEED = 450;
const BASE_Y = getPlayerBaseY(720);

/** How far ahead the obstacle starts, as seconds until its centre arrives. */
const LEAD = 1.2;

type Outcome = 'hit' | 'near' | 'clean';

/**
 * Plays one obstacle past the player, who acts `actionAt` seconds in, and
 * reports what happened - the same collision rule and near-miss check, in the
 * same order, as Game.ts.
 */
function play(
    type: Exclude<ObstacleType, 'block'>,
    actionAt: number,
): Outcome {
    const player = new Player();
    const obstacle = new Obstacle(1, type, BASE_Y - SPEED * LEAD, SPEED);

    /* The slide obstacle's anchor sits 52px above the base, so it arrives later. */
    obstacle.y -= type === 'low' ? 52 : 0;

    let acted = false;
    let near = false;
    let hit = false;

    for (let t = 0; t < LEAD + 1.2; t += DT) {
        if (!acted && t >= actionAt) {
            acted = true;

            if (type === 'high') {
                player.jump();
            } else {
                player.slide();
            }
        }

        player.update(DT);
        obstacle.update(DT);

        const matched =
            (type === 'high' && player.verticalState === 'high') ||
            (type === 'low' && player.verticalState === 'low');

        if (
            !obstacle.hasHitPlayer &&
            obstacle.canCollide() &&
            !matched &&
            hitboxesOverlap(player.getHitbox(), obstacle.getHitbox())
        ) {
            obstacle.hasHitPlayer = true;
            hit = true;
        }

        if (evaluateNearMiss(obstacle, player)) {
            near = true;
        }
    }

    if (hit) {
        return 'hit';
    }

    return near ? 'near' : 'clean';
}

/** Sweeps every action time in a range and tallies the outcomes. */
function sweep(type: Exclude<ObstacleType, 'block'>) {
    const tally: Record<Outcome, number> = { hit: 0, near: 0, clean: 0 };

    for (let at = 0.2; at < LEAD + 0.5; at += 0.01) {
        tally[play(type, at)]++;
    }

    return tally;
}

describe.each([
    ['jump', 'high'],
    ['slide', 'low'],
] as const)('near misses on a %s obstacle', (_name, type) => {
    const tally = sweep(type);
    const cleared = tally.near + tally.clean;

    it('is cleared by well-timed actions and hit by badly timed ones', () => {
        expect(tally.hit).toBeGreaterThan(0);
        expect(cleared).toBeGreaterThan(0);
    });

    it('credits a near miss only for a tight clear, not for every clear', () => {
        expect(tally.near).toBeGreaterThan(0);
        expect(tally.clean).toBeGreaterThan(0);

        /* A minority of the successful clears, not nearly all of them. */
        expect(tally.near / cleared).toBeLessThan(0.6);
    });

    it('credits a near miss for the earliest and latest clears, never the middle', () => {
        const results: Outcome[] = [];

        for (let at = 0.2; at < LEAD + 0.5; at += 0.01) {
            results.push(play(type, at));
        }

        const first = results.findIndex((r) => r !== 'hit');
        const last = results.length - 1 - [...results].reverse().findIndex((r) => r !== 'hit');

        expect(results[first]).toBe('near');
        expect(results[last]).toBe('near');

        const middle = results[Math.round((first + last) / 2)];

        expect(middle).toBe('clean');
    });
});

describe('near misses compared across both vertical obstacles', () => {
    it('are about as likely on a slide as on a jump', () => {
        const jump = sweep('high');
        const slide = sweep('low');

        const rate = (t: typeof jump) => t.near / (t.near + t.clean);

        expect(Math.abs(rate(jump) - rate(slide))).toBeLessThan(0.25);
    });
});

/**
 * Plays one block past a player who changes lane `actionAt` seconds in, and
 * reports what happened - the collision rule and near-miss check in Game.ts's
 * order.
 */
function playBlock(actionAt: number): Outcome {
    const player = new Player();
    const obstacle = new Obstacle(1, 'block', BASE_Y - SPEED * LEAD, SPEED);

    let acted = false;
    let near = false;
    let hit = false;

    for (let t = 0; t < LEAD + 1.2; t += DT) {
        if (!acted && t >= actionAt) {
            acted = true;
            player.moveLeft();
        }

        player.update(DT);
        obstacle.update(DT);

        if (
            !obstacle.hasHitPlayer &&
            obstacle.canCollide() &&
            hitboxesOverlap(player.getHitbox(), obstacle.getHitbox())
        ) {
            obstacle.hasHitPlayer = true;
            hit = true;
        }

        if (evaluateNearMiss(obstacle, player)) {
            near = true;
        }
    }

    if (hit) {
        return 'hit';
    }

    return near ? 'near' : 'clean';
}

describe('near misses on a block', () => {
    const results: Outcome[] = [];

    for (let at = 0.2; at < LEAD + 0.5; at += 0.005) {
        results.push(playBlock(at));
    }

    const cleared = results.filter((r) => r !== 'hit');

    it('is hit when the lane change comes too late', () => {
        expect(results).toContain('hit');
    });

    it('credits a near miss for cutting the lane change fine', () => {
        expect(results).toContain('near');
    });

    it('does not credit one for an early, comfortable dodge', () => {
        expect(results).toContain('clean');

        /* A minority of the clears, as with a jump or a slide. */
        expect(
            cleared.filter((r) => r === 'near').length / cleared.length,
        ).toBeLessThan(0.5);
    });

    it('credits only the latest successful dodges', () => {
        const first = results.findIndex((r) => r !== 'hit');
        const lastClear = results.length - 1 - [...results].reverse().findIndex((r) => r !== 'hit');

        /* The latest dodge that still works is a near miss... */
        expect(results[lastClear]).toBe('near');

        /* ...and an early one is not. */
        expect(results[first]).toBe('clean');
    });

    it('never credits a block that was ploughed through', () => {
        const player = new Player();
        const obstacle = new Obstacle(1, 'block', BASE_Y - SPEED * LEAD, SPEED);

        let near = false;

        for (let t = 0; t < LEAD + 1.2; t += DT) {
            player.update(DT);
            obstacle.update(DT);

            if (
                !obstacle.hasHitPlayer &&
                obstacle.canCollide() &&
                hitboxesOverlap(player.getHitbox(), obstacle.getHitbox())
            ) {
                obstacle.hasHitPlayer = true;
            }

            near = evaluateNearMiss(obstacle, player) || near;
        }

        expect(near).toBe(false);
    });

    it('never credits staying in another lane', () => {
        const player = new Player();
        const obstacle = new Obstacle(0, 'block', BASE_Y - SPEED * LEAD, SPEED);

        let near = false;

        for (let t = 0; t < LEAD + 1.2; t += DT) {
            player.update(DT);
            obstacle.update(DT);
            near = evaluateNearMiss(obstacle, player) || near;
        }

        expect(near).toBe(false);
    });
});

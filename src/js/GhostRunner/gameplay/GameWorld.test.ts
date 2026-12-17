import { beforeEach, describe, expect, it, vi } from 'vitest';

/* The engine needs a browser; the world only reads the canvas size. */
vi.mock('littlejsengine', () => ({
    mainCanvasSize: { x: 1280, y: 720 },
}));

import {
    TEMPO_BASE,
    TEMPO_ENDURANCE_GAIN,
    TEMPO_RAMP_GAIN,
    WORLD_BASE_SPEED,
} from '../core/Constants';
import { OBSTACLE_VARIANT_COUNTS } from '../entities/Obstacle';
import { GameWorld } from './GameWorld';
import {
    EVENT_GAP,
    FIRST_EVENT_DELAY,
    RUN_EVENT_SPECS,
} from './RunEvents';

const DT = 1 / 60;

function advance(world: GameWorld, seconds: number): void {
    for (let t = 0; t < seconds; t += DT) {
        world.update(DT);
    }
}

describe('GameWorld events', () => {
    let world: GameWorld;

    beforeEach(() => {
        world = new GameWorld();
    });

    it('reports an event starting and ending once each', () => {
        const changes: string[] = [];

        const total =
            FIRST_EVENT_DELAY + RUN_EVENT_SPECS.coinRush.duration + 1;

        for (let t = 0; t < total; t += DT) {
            world.update(DT);

            if (world.eventChange) {
                changes.push(
                    `${world.eventChange.type}:${world.eventChange.kind}`,
                );
            }
        }

        expect(changes).toEqual(['start:coinRush', 'end:coinRush']);
    });

    it('does not run events while the generator is off (the tutorial)', () => {
        world.setGeneratorEnabled(false);

        advance(world, FIRST_EVENT_DELAY + 10);

        expect(world.events.active).toBeNull();
        expect(world.eventChange).toBeNull();
    });

    it('is faster during a Monster Mash than the same moment without one', () => {
        const mashAt =
            FIRST_EVENT_DELAY +
            RUN_EVENT_SPECS.coinRush.duration +
            EVENT_GAP +
            3;

        advance(world, mashAt);

        expect(world.events.active).toBe('monsterMash');

        const withMash = world.speed;

        const quiet = new GameWorld();

        quiet.events.update = () => null;

        advance(quiet, mashAt);

        expect(withMash).toBeGreaterThan(quiet.speed);
        expect(withMash).toBeLessThanOrEqual(760);
    });

    it('moves everything on the track at the current world speed', () => {
        advance(world, 12);

        expect(world.obstacles.length).toBeGreaterThan(0);

        const [obstacle] = world.obstacles;
        const before = obstacle.y;

        world.update(DT);

        expect(obstacle.y - before).toBeCloseTo(world.speed * DT);
    });

    it('starts a new run with events back at the beginning', () => {
        advance(world, FIRST_EVENT_DELAY + 3);

        expect(world.events.active).toBe('coinRush');

        world.reset();

        expect(world.events.active).toBeNull();
        expect(world.eventChange).toBeNull();
        expect(world.speed).toBe(WORLD_BASE_SPEED);
        expect(world.tempo).toBe(1);
    });
});

describe('GameWorld tempo', () => {
    it('runs at normal time before play starts', () => {
        expect(new GameWorld().tempo).toBe(1);
    });

    it('eases up to the run pace once the generator is on', () => {
        const world = new GameWorld();

        advance(world, 0.1);

        expect(world.tempo).toBeGreaterThan(1);
        expect(world.tempo).toBeLessThan(TEMPO_BASE);

        advance(world, 3);

        expect(world.tempo).toBeCloseTo(TEMPO_BASE, 1);
    });

    it('climbs with difficulty but never past its ceiling', () => {
        const world = new GameWorld();

        advance(world, 120);

        expect(world.tempo).toBeGreaterThan(TEMPO_BASE + TEMPO_RAMP_GAIN * 0.9);
        expect(world.tempo).toBeLessThanOrEqual(
            TEMPO_BASE + TEMPO_RAMP_GAIN + TEMPO_ENDURANCE_GAIN,
        );
    });

    it('holds normal time while the tutorial has the generator off', () => {
        const world = new GameWorld();

        world.setGeneratorEnabled(false);

        advance(world, 5);

        expect(world.tempo).toBe(1);
    });
});

describe('GameWorld obstacle looks', () => {
    it('gives every obstacle a valid look', () => {
        const world = new GameWorld();
        const seen = new Map<string, Set<number>>();

        for (let t = 0; t < 240; t += DT) {
            world.update(DT);

            for (const obstacle of world.obstacles) {
                expect(obstacle.variant).toBeGreaterThanOrEqual(0);
                expect(obstacle.variant).toBeLessThan(
                    OBSTACLE_VARIANT_COUNTS[obstacle.type],
                );

                const looks = seen.get(obstacle.type) ?? new Set<number>();

                looks.add(obstacle.variant);
                seen.set(obstacle.type, looks);
            }
        }

        for (const type of ['block', 'high', 'low'] as const) {
            expect(seen.get(type)?.size).toBe(OBSTACLE_VARIANT_COUNTS[type]);
        }
    });

    it('keeps one look per type within a pattern', () => {
        const world = new GameWorld();

        for (let i = 0; i < 30; i++) {
            const spawned = world.spawnScriptedObstacles([
                { lane: 0, type: 'high', offset: 0 },
                { lane: 1, type: 'high', offset: 0 },
                { lane: 2, type: 'high', offset: 0 },
                { lane: 0, type: 'block', offset: 200 },
                { lane: 2, type: 'low', offset: 200 },
            ]);

            const looksOf = (type: string) =>
                new Set(
                    spawned
                        .filter((obstacle) => obstacle.type === type)
                        .map((obstacle) => obstacle.variant),
                );

            expect(looksOf('high').size).toBe(1);
            expect(looksOf('block').size).toBe(1);
            expect(looksOf('low').size).toBe(1);
        }
    });

    it('never wears the same look twice in a row for a type', () => {
        const world = new GameWorld();

        for (const type of ['block', 'high', 'low'] as const) {
            let previous = -1;

            for (let i = 0; i < 200; i++) {
                const [obstacle] = world.spawnScriptedObstacles([
                    { lane: 1, type, offset: 0 },
                ]);

                expect(obstacle.variant).not.toBe(previous);

                previous = obstacle.variant;
            }
        }
    });
});

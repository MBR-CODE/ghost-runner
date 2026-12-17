import { beforeEach, describe, expect, it } from 'vitest';

import {
    getAllPatterns,
    getPatternLength,
    getRandomPattern,
    getTransitionGap,
    resetPatternHistory,
    type ObstaclePattern,
} from './ObstaclePatterns';

const patterns = getAllPatterns();

/** Groups a pattern's obstacles into rows that reach the player together. */
function rowsOf(pattern: ObstaclePattern) {
    const rows = new Map<number, ObstaclePattern['obstacles']>();

    for (const obstacle of pattern.obstacles) {
        rows.set(obstacle.offset, [
            ...(rows.get(obstacle.offset) ?? []),
            obstacle,
        ]);
    }

    return [...rows.values()];
}

describe('authored obstacle patterns', () => {
    it('has uniquely named patterns', () => {
        const names = patterns.map((pattern) => pattern.name);

        expect(new Set(names).size).toBe(names.length);
    });

    it.each(patterns.map((pattern) => [pattern.name, pattern] as const))(
        '%s is well formed',
        (_name, pattern) => {
            expect(pattern.obstacles.length).toBeGreaterThan(0);
            expect(pattern.duration).toBeGreaterThan(0);

            for (const obstacle of pattern.obstacles) {
                expect([0, 1, 2]).toContain(obstacle.lane);
                expect(['block', 'high', 'low']).toContain(obstacle.type);
                expect(obstacle.offset).toBeGreaterThanOrEqual(0);
            }
        },
    );

    it.each(patterns.map((pattern) => [pattern.name, pattern] as const))(
        '%s never blocks every lane in one row',
        (_name, pattern) => {
            for (const row of rowsOf(pattern)) {
                const blockedLanes = new Set(
                    row
                        .filter((obstacle) => obstacle.type === 'block')
                        .map((obstacle) => obstacle.lane),
                );

                expect(blockedLanes.size).toBeLessThan(3);
            }
        },
    );

    it.each(patterns.map((pattern) => [pattern.name, pattern] as const))(
        '%s starts at offset 0',
        (_name, pattern) => {
            expect(
                Math.min(
                    ...pattern.obstacles.map((obstacle) => obstacle.offset),
                ),
            ).toBe(0);
        },
    );
});

describe('getRandomPattern', () => {
    beforeEach(() => {
        resetPatternHistory();
    });

    it.each([0, 0.25, 0.5, 0.75, 1])(
        'always returns a fair pattern at difficulty %s',
        (difficulty) => {
            for (let i = 0; i < 200; i++) {
                const pattern = getRandomPattern(difficulty);

                expect(pattern.obstacles.length).toBeGreaterThan(0);

                for (const row of rowsOf(pattern)) {
                    const blocked = new Set(
                        row
                            .filter((obstacle) => obstacle.type === 'block')
                            .map((obstacle) => obstacle.lane),
                    );

                    expect(blocked.size).toBeLessThan(3);

                    for (const obstacle of row) {
                        expect([0, 1, 2]).toContain(obstacle.lane);
                    }
                }
            }
        },
    );

    it('does not repeat the same pattern back to back', () => {
        let previous = getRandomPattern(0.5).name;

        for (let i = 0; i < 100; i++) {
            const next = getRandomPattern(0.5).name;

            expect(next).not.toBe(previous);

            previous = next;
        }
    });
});

describe('getTransitionGap', () => {
    it('is never negative for any pair of patterns', () => {
        for (const previous of patterns) {
            for (const next of patterns) {
                expect(
                    getTransitionGap(previous, next),
                ).toBeGreaterThanOrEqual(0);
            }
        }
    });
});

describe('getPatternLength', () => {
    it('is the offset of the last row', () => {
        for (const pattern of patterns) {
            const offsets = pattern.obstacles.map(
                (obstacle) => obstacle.offset,
            );

            expect(getPatternLength(pattern)).toBe(Math.max(...offsets));
        }
    });
});

import { describe, expect, it } from 'vitest';

import { hitboxesOverlap, type Hitbox } from './Hitbox';

const box = (
    x: number,
    y: number,
    width = 10,
    height = 10,
): Hitbox => ({ x, y, width, height });

describe('hitboxesOverlap', () => {
    it('detects boxes that overlap', () => {
        expect(hitboxesOverlap(box(0, 0), box(5, 5))).toBe(true);
    });

    it('detects one box fully inside another', () => {
        expect(
            hitboxesOverlap(box(0, 0, 100, 100), box(0, 0, 2, 2)),
        ).toBe(true);
    });

    it('is false for boxes that are apart on either axis', () => {
        expect(hitboxesOverlap(box(0, 0), box(20, 0))).toBe(false);
        expect(hitboxesOverlap(box(0, 0), box(0, 20))).toBe(false);
    });

    it('treats boxes that merely touch as not overlapping', () => {
        expect(hitboxesOverlap(box(0, 0), box(10, 0))).toBe(false);
        expect(hitboxesOverlap(box(0, 0), box(0, 10))).toBe(false);
    });

    it('is symmetric', () => {
        const a = box(0, 0, 10, 4);
        const b = box(7, 3, 6, 6);

        expect(hitboxesOverlap(a, b)).toBe(hitboxesOverlap(b, a));
    });
});

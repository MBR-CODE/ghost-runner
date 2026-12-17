import { describe, expect, it } from 'vitest';

import {
    SCORE_MILESTONES,
    ScoreMilestoneTracker,
} from './ScoreMilestones';

describe('SCORE_MILESTONES', () => {
    it('is strictly ascending in score and tier', () => {
        SCORE_MILESTONES.forEach((milestone, index) => {
            expect(milestone.tier).toBe(index);

            if (index > 0) {
                expect(milestone.score).toBeGreaterThan(
                    SCORE_MILESTONES[index - 1].score,
                );
            }
        });
    });
});

describe('ScoreMilestoneTracker', () => {
    const first = SCORE_MILESTONES[0];
    const second = SCORE_MILESTONES[1];
    const last = SCORE_MILESTONES[SCORE_MILESTONES.length - 1];

    it('returns nothing below the first threshold', () => {
        const tracker = new ScoreMilestoneTracker();

        expect(tracker.check(first.score - 1)).toBeNull();
    });

    it('fires each milestone exactly once, in order', () => {
        const tracker = new ScoreMilestoneTracker();

        expect(tracker.check(first.score)).toBe(first);
        expect(tracker.check(first.score + 1)).toBeNull();
        expect(tracker.check(second.score)).toBe(second);
        expect(tracker.check(second.score)).toBeNull();
    });

    it('returns only the highest when one jump crosses several', () => {
        const tracker = new ScoreMilestoneTracker();

        expect(tracker.check(last.score)).toBe(last);
        expect(tracker.check(last.score + 100)).toBeNull();
    });

    it('can celebrate again after a reset', () => {
        const tracker = new ScoreMilestoneTracker();

        tracker.check(last.score);
        tracker.reset();

        expect(tracker.check(first.score)).toBe(first);
    });
});

// RENDERING LAYER
// Encouragement messages at score milestones. Reads the score, never changes
// it - this is presentation only.

export interface ScoreMilestone {
    score: number;
    message: string;

    /** 0 for the first milestone; higher tiers celebrate a little harder. */
    tier: number;
}

/**
 * Thresholds, scaled to how fast a run now banks coins.
 *
 * Plain coins arrive at about 4 a second and Bounty coins about 0.7 (worth 3
 * each), which on their own put a good player around 100 coins every 20-30
 * seconds. Clearing a jump or slide obstacle now pays 20 (times the
 * multiplier), and there is about one such obstacle a second, so a player who
 * goes for them banks several times that. The thresholds are the original
 * ones scaled by four to match:
 *
 * - 200    reached in most runs that get going (about 15-25 seconds)
 * - 600    a solid run (about a minute)
 * - 1200   a good run (about 1.5-2 minutes)
 * - 2000   a rare run (a long multiplier streak)
 * - 4000   exceptional
 *
 * These are estimates from simulation, not from play: adjust them once real
 * runs are in.
 */
export const SCORE_MILESTONES: readonly ScoreMilestone[] = [
    { score: 200, message: 'BOO! NICE RUN!', tier: 0 },
    { score: 600, message: 'SPOOKY SPEED!', tier: 1 },
    { score: 1200, message: "YOU'RE HAUNTING IT!", tier: 2 },
    { score: 2000, message: 'GHOST MODE!', tier: 3 },
    { score: 4000, message: 'UNSTOPPABLE!', tier: 4 },
];

/** Tracks which milestones this run has already celebrated. */
export class ScoreMilestoneTracker {
    private nextIndex = 0;

    reset(): void {
        this.nextIndex = 0;
    }

    /**
     * The milestone newly reached at this score, if any.
     *
     * When one jump in score crosses several thresholds, only the highest is
     * returned and the ones below it are spent with it - one celebration,
     * never a pile-up, and none of them can fire later in the run.
     */
    check(score: number): ScoreMilestone | null {
        let reached: ScoreMilestone | null = null;

        while (
            this.nextIndex < SCORE_MILESTONES.length &&
            score >= SCORE_MILESTONES[this.nextIndex].score
        ) {
            reached = SCORE_MILESTONES[this.nextIndex];

            this.nextIndex++;
        }

        return reached;
    }
}

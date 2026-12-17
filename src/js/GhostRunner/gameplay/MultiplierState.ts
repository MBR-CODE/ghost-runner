import {
    DECAY_REFILL,
    MULTIPLIER_DURATION,
    MULTIPLIER_MAX,
    MULTIPLIER_MIN,
    NEAR_MISS_TIME,
} from '../core/Constants';

/**
 * Temporary coin multiplier.
 *
 * The rules are deliberately tiny and deterministic, with one job each:
 *
 * - Soul Flames are the ONLY way to gain a level.
 * - Near misses are the ONLY way to sustain one; they never promote.
 * - Losing a life wipes it back to 1x.
 *
 * At 1x there is nothing to sustain, so a near miss is a no-op. That is
 * intentional, and it is what keeps Soul Flames worth chasing.
 *
 * Time is driven by the caller's fixed timestep, never by wall clock, so the
 * multiplier freezes correctly while paused or on the game-over screen.
 */
export class MultiplierState {
    /** Current level, 1 to MULTIPLIER_MAX. */
    level = MULTIPLIER_MIN;

    /** Seconds left at this level. Only meaningful at level >= 2. */
    timer = 0;

    /**
     * Counts up while a feedback pulse should be shown.
     *
     * Presentation only - the HUD reads it, gameplay never does.
     */
    flamePulse = 0;

    nearMissPulse = 0;

    /** Collecting a Soul Flame: one level up, timer back to full. */
    applySoulFlame(): void {
        this.level = Math.min(
            MULTIPLIER_MAX,
            this.level + 1,
        );

        /*
         * At the cap the level cannot rise, but the timer is still refreshed -
         * a Flame is never wasted, it just buys time instead of a level.
         */
        this.timer = MULTIPLIER_DURATION;

        this.flamePulse = 1;
    }

    /**
     * Crediting a near miss: adds time, capped at full.
     *
     * No level change, no coins, no counter.
     */
    applyNearMiss(): void {
        if (this.level < 2) {
            return;
        }

        this.timer = Math.min(
            MULTIPLIER_DURATION,
            this.timer + NEAR_MISS_TIME,
        );

        this.nearMissPulse = 1;
    }

    /**
     * Advances the timer. Called once per frame, after the near-miss sweep so
     * a near miss landing on the expiry frame rescues the level.
     */
    update(dt: number): void {
        if (this.flamePulse > 0) {
            this.flamePulse = Math.max(
                0,
                this.flamePulse - dt / 0.5,
            );
        }

        if (this.nearMissPulse > 0) {
            this.nearMissPulse = Math.max(
                0,
                this.nearMissPulse - dt / 0.35,
            );
        }

        if (this.level < 2) {
            return;
        }

        this.timer -= dt;

        if (this.timer > 0) {
            return;
        }

        this.level--;

        this.timer =
            this.level >= 2
                ? MULTIPLIER_DURATION * DECAY_REFILL
                : 0;
    }

    /** Losing a life clears the streak outright. */
    onLifeLost(): void {
        this.level = MULTIPLIER_MIN;
        this.timer = 0;
    }

    reset(): void {
        this.level = MULTIPLIER_MIN;
        this.timer = 0;
        this.flamePulse = 0;
        this.nearMissPulse = 0;
    }

    /** 0..1 fill for the HUD timer bar. */
    getTimerFraction(): number {
        if (this.level < 2) {
            return 0;
        }

        return Math.max(
            0,
            Math.min(
                1,
                this.timer / MULTIPLIER_DURATION,
            ),
        );
    }
}

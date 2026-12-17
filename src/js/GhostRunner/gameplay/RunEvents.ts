/**
 * Mid-run events: short, scheduled bursts that break up the steady rhythm.
 *
 * Without them every minute of a run feels the same - a pattern every second
 * or so, coins on the safe path, speed creeping up. An event is a deliberate
 * change of pace, announced on screen, and paid for in coins:
 *
 * - COIN RUSH    a generous stretch: a coin line on every pattern, longer
 *                lines, and coins worth double. A reward for staying alive.
 * - MONSTER MASH a faster, greedier stretch: the world speeds up, Bounty lines
 *                appear twice as often, and coins are worth triple. The
 *                risk-takers' event.
 *
 * They alternate, calm gap between, starting gently with the Rush.
 *
 * Time is driven by the caller's fixed timestep, never the wall clock, so
 * events freeze while the game is paused. The class only decides what is
 * happening and how strongly; GameWorld applies the effects.
 */

export type RunEventKind = 'coinRush' | 'monsterMash';

export interface RunEventChange {
    type: 'start' | 'end';
    kind: RunEventKind;
}

interface RunEventSpec {
    /** Seconds the event lasts. */
    duration: number;

    /** Multiplier on what a coin is worth while it runs. */
    coinFactor: number;

    /** Extra world speed at full strength, as a fraction of normal. */
    speedBonus: number;

    /** Chance a pattern carries a coin line. 0 keeps the normal chance. */
    lineChance: number;

    /** Extra coins added to every line. */
    extraCoins: number;

    /** Multiplier on the Bounty chance. */
    bountyFactor: number;
}

export const RUN_EVENT_SPECS: Record<RunEventKind, RunEventSpec> = {
    coinRush: {
        duration: 7,
        coinFactor: 2,
        speedBonus: 0,
        lineChance: 1,
        extraCoins: 2,
        bountyFactor: 1,
    },

    monsterMash: {
        duration: 8,
        coinFactor: 3,
        speedBonus: 0.18,
        lineChance: 0,
        extraCoins: 0,
        bountyFactor: 2,
    },
};

/** Seconds of play before the first event of a run. */
export const FIRST_EVENT_DELAY = 18;

/** Seconds of ordinary play between one event ending and the next starting. */
export const EVENT_GAP = 16;

/** Seconds an event takes to reach full strength, and to fade back out. */
const EASE_IN = 0.8;
const EASE_OUT = 1.0;

const ORDER: readonly RunEventKind[] = ['coinRush', 'monsterMash'];

export class RunEvents {
    /** The event in progress, or null between events. */
    active: RunEventKind | null = null;

    /** Seconds into the active event. */
    elapsed = 0;

    private untilNext = FIRST_EVENT_DELAY;

    private nextIndex = 0;

    /**
     * Advances the schedule.
     *
     * @returns the event that started or ended this call, if any.
     */
    update(dt: number): RunEventChange | null {
        if (this.active) {
            this.elapsed += dt;

            if (this.elapsed >= RUN_EVENT_SPECS[this.active].duration) {
                const kind = this.active;

                this.active = null;
                this.elapsed = 0;
                this.untilNext = EVENT_GAP;

                return { type: 'end', kind };
            }

            return null;
        }

        this.untilNext -= dt;

        if (this.untilNext > 0) {
            return null;
        }

        const kind = ORDER[this.nextIndex % ORDER.length];

        this.nextIndex++;
        this.active = kind;
        this.elapsed = 0;

        return { type: 'start', kind };
    }

    /** 0 when idle, easing up to 1 and back down over the event. */
    getStrength(): number {
        if (!this.active) {
            return 0;
        }

        const duration = RUN_EVENT_SPECS[this.active].duration;

        const easeIn = Math.min(1, this.elapsed / EASE_IN);
        const easeOut = Math.min(1, (duration - this.elapsed) / EASE_OUT);

        return Math.max(0, Math.min(easeIn, easeOut));
    }

    /** Multiplier on coin value: 1 when idle, the event's factor while it runs. */
    getCoinFactor(): number {
        return this.active ? RUN_EVENT_SPECS[this.active].coinFactor : 1;
    }

    /** Extra world speed as a fraction of normal, eased in and out. */
    getSpeedBonus(): number {
        if (!this.active) {
            return 0;
        }

        return RUN_EVENT_SPECS[this.active].speedBonus * this.getStrength();
    }

    /** The active event's line chance, or null to keep the normal chance. */
    getLineChance(): number | null {
        const chance = this.active
            ? RUN_EVENT_SPECS[this.active].lineChance
            : 0;

        return chance > 0 ? chance : null;
    }

    getExtraCoins(): number {
        return this.active ? RUN_EVENT_SPECS[this.active].extraCoins : 0;
    }

    getBountyFactor(): number {
        return this.active ? RUN_EVENT_SPECS[this.active].bountyFactor : 1;
    }

    /** Back to the start of a run: first event after the opening delay. */
    reset(): void {
        this.active = null;
        this.elapsed = 0;
        this.untilNext = FIRST_EVENT_DELAY;
        this.nextIndex = 0;
    }
}

import { describe, expect, it } from 'vitest';

import {
    DECAY_REFILL,
    MULTIPLIER_DURATION,
    MULTIPLIER_MAX,
    NEAR_MISS_TIME,
} from '../core/Constants';
import { MultiplierState } from './MultiplierState';

const DT = 1 / 60;

describe('MultiplierState', () => {
    it('starts at 1x with no timer', () => {
        const multiplier = new MultiplierState();

        expect(multiplier.level).toBe(1);
        expect(multiplier.timer).toBe(0);
        expect(multiplier.getTimerFraction()).toBe(0);
    });

    it('gains a level and a full timer from a soul flame', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();

        expect(multiplier.level).toBe(2);
        expect(multiplier.timer).toBe(MULTIPLIER_DURATION);
        expect(multiplier.getTimerFraction()).toBe(1);
    });

    it('caps the level but still refreshes the timer at the maximum', () => {
        const multiplier = new MultiplierState();

        for (let i = 0; i < MULTIPLIER_MAX + 3; i++) {
            multiplier.applySoulFlame();
        }

        expect(multiplier.level).toBe(MULTIPLIER_MAX);

        multiplier.update(2);
        multiplier.applySoulFlame();

        expect(multiplier.level).toBe(MULTIPLIER_MAX);
        expect(multiplier.timer).toBe(MULTIPLIER_DURATION);
    });

    it('ignores a near miss at 1x', () => {
        const multiplier = new MultiplierState();

        multiplier.applyNearMiss();

        expect(multiplier.level).toBe(1);
        expect(multiplier.timer).toBe(0);
        expect(multiplier.nearMissPulse).toBe(0);
    });

    it('extends the timer on a near miss without changing the level', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.update(3);

        const before = multiplier.timer;

        multiplier.applyNearMiss();

        expect(multiplier.level).toBe(2);
        expect(multiplier.timer).toBeCloseTo(
            before + NEAR_MISS_TIME,
        );
        expect(multiplier.nearMissPulse).toBe(1);
    });

    it('never lets a near miss push the timer past full', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.update(0.5);
        multiplier.applyNearMiss();

        expect(multiplier.timer).toBe(MULTIPLIER_DURATION);
    });

    it('drops one level when the timer runs out and refills part of it', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.applySoulFlame();

        expect(multiplier.level).toBe(3);

        multiplier.update(MULTIPLIER_DURATION + DT);

        expect(multiplier.level).toBe(2);
        expect(multiplier.timer).toBeCloseTo(
            MULTIPLIER_DURATION * DECAY_REFILL,
        );
    });

    it('falls back to 1x with an empty timer from level 2', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.update(MULTIPLIER_DURATION + DT);

        expect(multiplier.level).toBe(1);
        expect(multiplier.timer).toBe(0);
    });

    it('does not run the timer at 1x', () => {
        const multiplier = new MultiplierState();

        multiplier.update(10);

        expect(multiplier.level).toBe(1);
        expect(multiplier.timer).toBe(0);
    });

    it('lets a near miss on the expiry frame rescue the level', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.update(MULTIPLIER_DURATION - DT / 2);
        multiplier.applyNearMiss();
        multiplier.update(DT);

        expect(multiplier.level).toBe(2);
    });

    it('clears the streak when a life is lost', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.applySoulFlame();
        multiplier.onLifeLost();

        expect(multiplier.level).toBe(1);
        expect(multiplier.timer).toBe(0);
    });

    it('fades the feedback pulses over time', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.applyNearMiss();

        expect(multiplier.flamePulse).toBe(1);
        expect(multiplier.nearMissPulse).toBe(1);

        multiplier.update(1);

        expect(multiplier.flamePulse).toBe(0);
        expect(multiplier.nearMissPulse).toBe(0);
    });

    it('resets everything for a new run', () => {
        const multiplier = new MultiplierState();

        multiplier.applySoulFlame();
        multiplier.applyNearMiss();
        multiplier.reset();

        expect(multiplier.level).toBe(1);
        expect(multiplier.timer).toBe(0);
        expect(multiplier.flamePulse).toBe(0);
        expect(multiplier.nearMissPulse).toBe(0);
    });
});

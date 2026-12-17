import { describe, expect, it } from 'vitest';

import {
    EVENT_GAP,
    FIRST_EVENT_DELAY,
    RUN_EVENT_SPECS,
    RunEvents,
    type RunEventChange,
} from './RunEvents';

const DT = 1 / 60;

/** Steps the schedule and collects every start and end it reports. */
function run(events: RunEvents, seconds: number): RunEventChange[] {
    const changes: RunEventChange[] = [];

    for (let t = 0; t < seconds; t += DT) {
        const change = events.update(DT);

        if (change) {
            changes.push(change);
        }
    }

    return changes;
}

describe('RunEvents', () => {
    it('is idle at the start of a run', () => {
        const events = new RunEvents();

        expect(events.active).toBeNull();
        expect(events.getCoinFactor()).toBe(1);
        expect(events.getSpeedBonus()).toBe(0);
        expect(events.getStrength()).toBe(0);
        expect(events.getLineChance()).toBeNull();
        expect(events.getExtraCoins()).toBe(0);
        expect(events.getBountyFactor()).toBe(1);
    });

    it('stays quiet until the first event is due', () => {
        const events = new RunEvents();

        expect(run(events, FIRST_EVENT_DELAY - 0.5)).toEqual([]);
        expect(events.active).toBeNull();
    });

    it('starts with a Coin Rush, then ends it after its duration', () => {
        const events = new RunEvents();

        const changes = run(
            events,
            FIRST_EVENT_DELAY + RUN_EVENT_SPECS.coinRush.duration + 0.5,
        );

        expect(changes).toEqual([
            { type: 'start', kind: 'coinRush' },
            { type: 'end', kind: 'coinRush' },
        ]);
        expect(events.active).toBeNull();
    });

    it('alternates Coin Rush and Monster Mash with a gap between', () => {
        const events = new RunEvents();

        const total =
            FIRST_EVENT_DELAY +
            RUN_EVENT_SPECS.coinRush.duration +
            EVENT_GAP +
            RUN_EVENT_SPECS.monsterMash.duration +
            EVENT_GAP +
            RUN_EVENT_SPECS.coinRush.duration +
            1;

        const kinds = run(events, total)
            .filter((change) => change.type === 'start')
            .map((change) => change.kind);

        expect(kinds).toEqual(['coinRush', 'monsterMash', 'coinRush']);
    });

    it('applies the active event\'s coin factor and bonuses', () => {
        const events = new RunEvents();

        run(events, FIRST_EVENT_DELAY + 3);

        expect(events.active).toBe('coinRush');
        expect(events.getCoinFactor()).toBe(RUN_EVENT_SPECS.coinRush.coinFactor);
        expect(events.getLineChance()).toBe(1);
        expect(events.getExtraCoins()).toBeGreaterThan(0);
        expect(events.getSpeedBonus()).toBe(0);
    });

    it('speeds the world up only during a Monster Mash, easing in and out', () => {
        const events = new RunEvents();

        run(
            events,
            FIRST_EVENT_DELAY + RUN_EVENT_SPECS.coinRush.duration + EVENT_GAP + 0.3,
        );

        expect(events.active).toBe('monsterMash');

        const early = events.getSpeedBonus();

        run(events, 2);

        const mid = events.getSpeedBonus();

        expect(early).toBeGreaterThan(0);
        expect(early).toBeLessThan(mid);
        expect(mid).toBeCloseTo(RUN_EVENT_SPECS.monsterMash.speedBonus);

        run(events, RUN_EVENT_SPECS.monsterMash.duration - 2.3 - 0.5);

        expect(events.getSpeedBonus()).toBeLessThan(mid);
        expect(events.getSpeedBonus()).toBeGreaterThan(0);
    });

    it('returns to normal once an event ends', () => {
        const events = new RunEvents();

        run(
            events,
            FIRST_EVENT_DELAY + RUN_EVENT_SPECS.coinRush.duration + 0.5,
        );

        expect(events.getCoinFactor()).toBe(1);
        expect(events.getStrength()).toBe(0);
        expect(events.getLineChance()).toBeNull();
    });

    it('starts again from the beginning after a reset', () => {
        const events = new RunEvents();

        run(events, FIRST_EVENT_DELAY + 3);
        events.reset();

        expect(events.active).toBeNull();
        expect(run(events, FIRST_EVENT_DELAY - 0.5)).toEqual([]);

        const changes = run(events, 1);

        expect(changes).toEqual([{ type: 'start', kind: 'coinRush' }]);
    });

    it('only ever makes coins worth more, never less', () => {
        for (const spec of Object.values(RUN_EVENT_SPECS)) {
            expect(spec.coinFactor).toBeGreaterThan(1);
            expect(spec.duration).toBeGreaterThan(0);
        }
    });
});

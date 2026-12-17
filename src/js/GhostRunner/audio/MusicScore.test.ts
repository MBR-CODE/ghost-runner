import { describe, expect, it } from 'vitest';

import { STEM_IDS } from './AudioBackend';
import {
    LOOP_BARS,
    MUSIC_BPM,
    ROWS_PER_BAR,
    stemSong,
} from './MusicScore';
import { SFX_BANK } from './SfxBank';

/*
 * The stems only stay in step if they are exactly the same length, so the
 * structure is what matters here. How the music sounds has to be judged by ear.
 */

describe('music stems', () => {
    it.each(STEM_IDS.map((stem) => [stem] as const))(
        '%s is the same length and tempo as every other stem',
        (stem) => {
            const [, patterns, sequence, bpm] = stemSong(stem);

            expect(bpm).toBe(MUSIC_BPM);
            expect(sequence).toHaveLength(LOOP_BARS);
            expect(patterns).toHaveLength(LOOP_BARS);

            for (const pattern of patterns) {
                expect(pattern.length).toBeGreaterThan(0);

                /* Instrument, pan, then one row per sixteenth note. */
                for (const channel of pattern) {
                    expect(channel).toHaveLength(2 + ROWS_PER_BAR);
                }
            }
        },
    );

    it.each(STEM_IDS.map((stem) => [stem] as const))(
        '%s only uses instruments it defines, and sane notes',
        (stem) => {
            const [instruments, patterns, sequence] = stemSong(stem);

            for (const index of sequence) {
                expect(patterns[index]).toBeDefined();
            }

            for (const pattern of patterns) {
                for (const [instrument, pan, ...notes] of pattern) {
                    expect(instruments[instrument]).toBeDefined();
                    expect(pan).toBeGreaterThanOrEqual(-1);
                    expect(pan).toBeLessThanOrEqual(1);

                    for (const value of notes) {
                        expect(Number.isFinite(value)).toBe(true);
                        expect(Math.trunc(value)).toBeLessThan(70);
                    }
                }
            }
        },
    );

    it('every stem has something to play', () => {
        for (const stem of STEM_IDS) {
            const [, patterns] = stemSong(stem);

            const notes = patterns
                .flat()
                .flatMap((channel) => channel.slice(2))
                .filter((value) => value !== 0);

            expect(notes.length, stem).toBeGreaterThan(4);
        }
    });

    it('the drums keep a kick on every beat', () => {
        const [, patterns] = stemSong('drums');

        for (const pattern of patterns) {
            const kick = pattern[0].slice(2);

            for (const row of [0, 4, 8, 12]) {
                expect(kick[row]).not.toBe(0);
            }
        }
    });

    it('the lead plays a different phrase in the second half', () => {
        const [, patterns] = stemSong('lead');

        const bars = patterns.map((pattern) => pattern[0].slice(2).join(','));

        expect(bars.slice(0, 4)).not.toEqual(bars.slice(4));
    });
});

describe('sound effects', () => {
    it.each(Object.entries(SFX_BANK))('%s is a valid ZzFX list', (_id, sound) => {
        expect(sound.length).toBeGreaterThanOrEqual(3);
        expect(sound.length).toBeLessThanOrEqual(21);

        for (const value of sound) {
            expect(Number.isFinite(value)).toBe(true);
        }

        /* Volume and frequency must be positive or the sound is silent. */
        expect(sound[0]).toBeGreaterThan(0);
        expect(sound[2]).toBeGreaterThan(0);
    });
});

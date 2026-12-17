// AUDIO LAYER
// The music, written as data. One eight-bar loop in E minor (Em - C - D - B,
// the B major giving the harmonic-minor tension that suits a graveyard) at
// 124 BPM, split into seven stems of IDENTICAL length so the director can fade
// them in and out against each other without ever losing sync.
//
// Stems:
//   pad      soft sustained chords        - the bed, always present
//   drums    kick, snare, hats            - drives the run
//   bass     syncopated roots             - drives the run
//   arp      sixteenth-note arpeggio      - joins at 2x
//   lead     the hook                     - joins at 3x
//   drive    offbeat stabs, chugging root - Monster Mash
//   sparkle  high bell figure             - Coin Rush
//
// Format (ZzFXM): [instruments, patterns, sequence, BPM]. A pattern is a list
// of channels; a channel is [instrument, pan, ...rows], each row one sixteenth
// note. A row is a note number (semitones above the instrument's base
// frequency, plus 12), 0 to let the last note ring, or a negative to cut it.

import type { StemId } from './AudioBackend';

export type ZzfxmSong = [
    instruments: number[][],
    patterns: number[][][],
    sequence: number[],
    bpm: number,
];

export const MUSIC_BPM = 124;

/** Sixteenth-note rows per bar, and bars in the loop. */
export const ROWS_PER_BAR = 16;
export const LOOP_BARS = 8;

/** Pitch classes in semitones above A, for readability. */
const A = 0;
const B = 2;
const C = 3;
const D = 5;
const Dsharp = 6;
const E = 7;
const Fsharp = 9;
const G = 10;

interface Chord {
    root: number;
    tones: number[];
}

/** One chord per bar: Em, C, D, B - twice round. */
const CHORDS: Chord[] = [
    { root: E, tones: [E, G, B + 12] },
    { root: C, tones: [C, E, G] },
    { root: D, tones: [D, Fsharp, A + 12] },
    { root: B, tones: [B, Dsharp + 12, Fsharp + 12] },
];

const barChord = (bar: number): Chord => CHORDS[bar % CHORDS.length];

/** A rest/hold row. */
const _ = 0;

/** Builds a bar of rows from a function of the row index. */
const rows = (fn: (row: number) => number): number[] =>
    Array.from({ length: ROWS_PER_BAR }, (_unused, row) => fn(row));

/** One channel: instrument index, pan, then the rows. */
const channel = (
    instrument: number,
    pan: number,
    bar: number[],
): number[] => [instrument, pan, ...bar];

/** A note number for a pitch, relative to the instrument's base frequency. */
const note = (pitch: number): number => 12 + pitch;

/* =====================================================================
 * INSTRUMENTS - ZzFX parameter lists. Base frequencies set each register.
 * ===================================================================== */

const KICK = [0.95, 0, 150, 0, 0.01, 0.16, 0, 1, -30];
const SNARE = [0.55, 0, 220, 0, 0.02, 0.14, 4, 1.2, -5, 0, 0, 0, 0, 1.5];
const HAT = [0.16, 0, 5000, 0, 0, 0.04, 4, 1.5, 0, 0, 0, 0, 0, 1];
const OPEN_HAT = [0.14, 0, 5000, 0, 0.02, 0.18, 4, 1.5, 0, 0, 0, 0, 0, 1];

const BASS = [1.0, 0, 110, 0, 0.1, 0.12, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.02];
const PAD = [0.15, 0, 220, 0.3, 1.5, 0.5, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.2];
const ARP = [0.9, 0, 440, 0, 0.02, 0.09, 1, 2.5];
const LEAD = [
    1.0, 0, 220, 0.01, 0.12, 0.2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.8,
    0.03, 0.1,
];
const STAB = [0.35, 0, 220, 0, 0.04, 0.08, 2, 1];
const CHUG = [0.4, 0, 110, 0, 0.02, 0.05, 2, 1];
const BELL = [1.2, 0, 880, 0, 0.02, 0.35, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.08, 0.7, 0.04];

/* =====================================================================
 * LEAD MELODY - semitones above the lead's base (A3), one per eighth note
 * ===================================================================== */

/** Bars 1-4: the hook. B4 E5 D5 B4 G4 over Em, answered over C, D and B. */
const HOOK_A: number[][] = [
    [14, _, 19, _, 17, _, 14, 10],
    [15, _, 12, _, 10, _, 12, 15],
    [17, _, 21, _, 17, _, 14, 17],
    [18, _, 21, _, 18, _, 14, _],
];

/** Bars 5-8: the variation, a little busier and ending on the dominant. */
const HOOK_B: number[][] = [
    [19, 22, 26, 22, 19, _, 14, _],
    [22, _, 19, _, 15, _, 19, 22],
    [21, _, 17, _, 21, _, 24, 21],
    [18, 21, 18, _, 14, _, 18, _],
];

const HOOK = [...HOOK_A, ...HOOK_B];

/* =====================================================================
 * STEM BUILDERS - each returns one bar of channels for bar index 0-7
 * ===================================================================== */

type BarBuilder = (bar: number) => number[][];

const padBar: BarBuilder = (bar) =>
    barChord(bar).tones.map((tone, index) =>
        channel(0, (index - 1) * 0.4, rows((row) => (row === 0 ? note(tone) : _))),
    );

const drumsBar: BarBuilder = (bar) => {
    const fill = bar % 4 === 3;

    return [
        channel(0, 0, rows((row) => (row % 4 === 0 ? note(0) : _))),
        channel(
            1,
            0.05,
            rows((row) =>
                row === 4 || row === 12 || (fill && row > 12) ? note(0) : _,
            ),
        ),
        channel(2, -0.2, rows((row) => (row % 4 === 2 ? note(0) : _))),
        channel(3, 0.2, rows((row) => (row === 14 && bar % 2 === 1 ? note(0) : _))),
    ];
};

const bassBar: BarBuilder = (bar) => {
    const { root } = barChord(bar);

    /* The 3-3-2 groove: rows 0, 3, 6, 8, 11, 14, with an octave pop at the end. */
    return [
        channel(
            0,
            0,
            rows((row) => {
                if (row === 14) {
                    return note(root + 12);
                }

                return [0, 3, 6, 8, 11].includes(row) ? note(root) : _;
            }),
        ),
    ];
};

const arpBar: BarBuilder = (bar) => {
    const { tones } = barChord(bar);

    const ladder = [tones[0], tones[1], tones[2], tones[0] + 12];
    const shape = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3];

    return [
        channel(0, 0.25, rows((row) => note(ladder[shape[row]]))),
    ];
};

const leadBar: BarBuilder = (bar) => {
    const phrase = HOOK[bar];

    return [
        channel(
            0,
            -0.1,
            rows((row) => {
                const token = phrase[row >> 1];

                if (row % 2 === 1) {
                    return _;
                }

                return token === _ ? _ : note(token);
            }),
        ),
    ];
};

const driveBar: BarBuilder = (bar) => {
    const { root, tones } = barChord(bar);

    return [
        /* Chugging root on every sixteenth, accented on the beat. */
        channel(
            0,
            0,
            rows((row) => (row % 4 === 0 ? note(root) : note(root) + 0.2)),
        ),

        /* Stabs on the offbeats, a chord's top two tones. */
        channel(
            1,
            0.2,
            rows((row) => (row % 4 === 2 ? note(tones[1]) : _)),
        ),
        channel(
            1,
            -0.2,
            rows((row) => (row % 4 === 2 ? note(tones[2]) : _)),
        ),
    ];
};

const sparkleBar: BarBuilder = (bar) => {
    const { tones } = barChord(bar);

    const hits = [0, 2, 3, 5, 7, 8, 10, 11, 13, 15];

    return [
        channel(
            0,
            0.3,
            rows((row) => {
                const index = hits.indexOf(row);

                return index < 0 ? _ : note(tones[index % 3] + (index % 2 === 0 ? 0 : 12));
            }),
        ),
    ];
};

/* =====================================================================
 * SONGS
 * ===================================================================== */

interface StemSpec {
    /** Instruments, in the order the channels index them. */
    instruments: number[][];
    build: BarBuilder;
}

const STEM_SPECS: Record<StemId, StemSpec> = {
    pad: { instruments: [PAD], build: padBar },
    drums: { instruments: [KICK, SNARE, HAT, OPEN_HAT], build: drumsBar },
    bass: { instruments: [BASS], build: bassBar },
    arp: { instruments: [ARP], build: arpBar },
    lead: { instruments: [LEAD], build: leadBar },
    drive: { instruments: [CHUG, STAB], build: driveBar },
    sparkle: { instruments: [BELL], build: sparkleBar },
};

/** The ZzFXM song for one stem. */
export function stemSong(stem: StemId): ZzfxmSong {
    const { instruments, build } = STEM_SPECS[stem];

    const patterns = Array.from({ length: LOOP_BARS }, (_unused, bar) =>
        build(bar),
    );

    const sequence = patterns.map((_pattern, index) => index);

    return [instruments, patterns, sequence, MUSIC_BPM];
}

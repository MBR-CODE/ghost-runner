import { describe, expect, it } from 'vitest';

import type {
    AudioBackend,
    PlayOptions,
    SfxId,
    StemId,
} from './AudioBackend';
import { STEM_IDS } from './AudioBackend';
import {
    AudioDirector,
    musicRateTarget,
    semitones,
    stemTargets,
    type AudioFrame,
} from './AudioDirector';

/** A backend that records what it was asked to do. */
class FakeBackend implements AudioBackend {
    played: { id: SfxId; options?: PlayOptions }[] = [];
    later: { id: SfxId; delay: number; options?: PlayOptions }[] = [];
    stemVolumes = new Map<StemId, number>();
    rate = 1;
    master = -1;
    musicStarts = 0;
    unlocked = false;

    private onReady: (() => void) | null = null;

    playSfx(id: SfxId, options?: PlayOptions): void {
        this.played.push({ id, options });
    }

    playSfxLater(id: SfxId, delay: number, options?: PlayOptions): void {
        this.later.push({ id, delay, options });
    }

    loadMusic(onReady: () => void): void {
        this.onReady = onReady;
    }

    finishLoading(): void {
        this.onReady?.();
    }

    canPlay(): boolean {
        return this.unlocked;
    }

    startMusic(): boolean {
        this.musicStarts++;

        return true;
    }

    isMusicPlaying(): boolean {
        return this.musicStarts > 0;
    }

    setStemVolume(stem: StemId, volume: number): void {
        this.stemVolumes.set(stem, volume);
    }

    setMusicRate(rate: number): void {
        this.rate = rate;
    }

    setMasterVolume(volume: number): void {
        this.master = volume;
    }

    suspended = false;

    setSuspended(suspended: boolean): void {
        this.suspended = suspended;
    }

    ids(): SfxId[] {
        return this.played.map((entry) => entry.id);
    }

    last(id: SfxId): PlayOptions | undefined {
        return [...this.played].reverse().find((entry) => entry.id === id)?.options;
    }
}

const frame = (overrides: Partial<AudioFrame> = {}): AudioFrame => ({
    state: 'playing',
    tempo: 1.25,
    multiplierLevel: 1,
    event: null,
    tutorialActive: false,
    tutorialFeedback: null,
    targetLane: 1,
    verticalState: 'normal',
    ...overrides,
});

function make(muted = false) {
    const backend = new FakeBackend();
    const director = new AudioDirector(backend, muted);

    return { backend, director };
}

/** A director whose music has loaded and started. */
function running() {
    const made = make();

    made.backend.unlocked = true;
    made.backend.finishLoading();
    made.director.update(0.016, frame());

    return made;
}

describe('stemTargets', () => {
    it('plays only the pad on the menus', () => {
        for (const state of ['ready', 'gameover'] as const) {
            const levels = stemTargets(frame({ state }));

            expect(levels.pad).toBeGreaterThan(0);

            for (const stem of STEM_IDS.filter((s) => s !== 'pad')) {
                expect(levels[stem]).toBe(0);
            }
        }
    });

    it('keeps the tutorial calm: no arpeggio, lead or events', () => {
        const levels = stemTargets(
            frame({ tutorialActive: true, multiplierLevel: 4, event: 'monsterMash' }),
        );

        expect(levels.arp).toBe(0);
        expect(levels.lead).toBe(0);
        expect(levels.drive).toBe(0);
        expect(levels.drums).toBeLessThan(0.5);
    });

    it('builds as the multiplier climbs', () => {
        const one = stemTargets(frame({ multiplierLevel: 1 }));
        const two = stemTargets(frame({ multiplierLevel: 2 }));
        const three = stemTargets(frame({ multiplierLevel: 3 }));

        expect(one.lead).toBe(0);
        expect(two.arp).toBeGreaterThan(one.arp);
        expect(two.lead).toBeGreaterThan(one.lead);
        expect(three.lead).toBeGreaterThan(two.lead);
        expect(one.drums).toBe(1);
        expect(one.bass).toBe(1);
    });

    it('brings its own layer for each event', () => {
        expect(stemTargets(frame({ event: 'monsterMash' })).drive).toBe(1);
        expect(stemTargets(frame({ event: 'monsterMash' })).sparkle).toBe(0);
        expect(stemTargets(frame({ event: 'coinRush' })).sparkle).toBeGreaterThan(0);
        expect(stemTargets(frame({ event: 'coinRush' })).drive).toBe(0);
        expect(stemTargets(frame()).drive).toBe(0);
    });

    it('turns everything down, but not off, when paused', () => {
        const playing = stemTargets(frame({ multiplierLevel: 3 }));
        const paused = stemTargets(frame({ state: 'paused', multiplierLevel: 3 }));

        for (const stem of STEM_IDS) {
            expect(paused[stem]).toBeCloseTo(playing[stem] * 0.3);
        }

        expect(paused.drums).toBeGreaterThan(0);
    });

    it('never asks for a level outside 0 to 1', () => {
        for (const level of [1, 2, 3, 4, 5]) {
            for (const event of [null, 'coinRush', 'monsterMash'] as const) {
                for (const stem of STEM_IDS) {
                    const value = stemTargets(frame({ multiplierLevel: level, event }))[stem];

                    expect(value).toBeGreaterThanOrEqual(0);
                    expect(value).toBeLessThanOrEqual(1);
                }
            }
        }
    });
});

describe('musicRateTarget', () => {
    it('is normal speed on the menus and at the start of a run', () => {
        expect(musicRateTarget(frame({ state: 'ready', tempo: 1.45 }))).toBe(1);
        expect(musicRateTarget(frame({ tempo: 1.25 }))).toBe(1);
        expect(musicRateTarget(frame({ tempo: 1 }))).toBe(1);
    });

    it('speeds up with the tempo, by a few percent at most', () => {
        const fast = musicRateTarget(frame({ tempo: 1.45 }));

        expect(fast).toBeGreaterThan(1);
        expect(fast).toBeLessThanOrEqual(1.1);
        expect(musicRateTarget(frame({ tempo: 2 }))).toBe(fast);
    });
});

describe('AudioDirector', () => {
    it('suspends and resumes the audio with the page', () => {
        const { backend, director } = make();

        director.setSuspended(true);
        expect(backend.suspended).toBe(true);

        director.setSuspended(false);
        expect(backend.suspended).toBe(false);
    });

    describe('mute', () => {
        it('starts at full volume, or silent if the player muted before', () => {
            expect(make(false).backend.master).toBe(1);
            expect(make(true).backend.master).toBe(0);
        });

        it('toggles and reports the new state', () => {
            const { backend, director } = make();

            expect(director.toggleMuted()).toBe(true);
            expect(director.isMuted()).toBe(true);
            expect(backend.master).toBe(0);

            expect(director.toggleMuted()).toBe(false);
            expect(backend.master).toBe(1);
        });

        it('plays no sound effects while muted', () => {
            const { backend, director } = make(true);

            director.onCoin(false);
            director.onHit(false);
            director.onRunEvent({ type: 'start', kind: 'coinRush' });
            director.onGameOver(true);

            expect(backend.played).toEqual([]);
            expect(backend.later).toEqual([]);
        });
    });

    describe('music start', () => {
        it('waits until audio is unlocked, then starts once', () => {
            const { backend, director } = make();

            backend.finishLoading();
            director.update(0.016, frame());
            director.update(0.016, frame());

            expect(backend.musicStarts).toBe(0);

            backend.unlocked = true;
            director.update(0.016, frame());
            director.update(0.016, frame());

            expect(backend.musicStarts).toBe(1);
        });

        it('waits for the music to finish rendering', () => {
            const { backend, director } = make();

            backend.unlocked = true;
            director.update(0.016, frame());

            expect(backend.musicStarts).toBe(0);

            backend.finishLoading();
            director.update(0.016, frame());

            expect(backend.musicStarts).toBe(1);
        });
    });

    describe('music mix', () => {
        it('fades stems toward their targets rather than jumping', () => {
            const { backend, director } = running();

            director.update(0.1, frame({ multiplierLevel: 3 }));

            const early = backend.stemVolumes.get('lead') ?? 0;

            for (let i = 0; i < 120; i++) {
                director.update(1 / 60, frame({ multiplierLevel: 3 }));
            }

            const settled = backend.stemVolumes.get('lead') ?? 0;

            expect(early).toBeGreaterThan(0);
            expect(settled).toBeGreaterThan(early);
        });

        it('adds the lead when the multiplier reaches 3x', () => {
            const { backend, director } = running();

            for (let i = 0; i < 240; i++) {
                director.update(1 / 60, frame({ multiplierLevel: 1 }));
            }

            const before = backend.stemVolumes.get('lead') ?? 0;

            for (let i = 0; i < 240; i++) {
                director.update(1 / 60, frame({ multiplierLevel: 3 }));
            }

            expect(before).toBe(0);
            expect(backend.stemVolumes.get('lead')).toBeGreaterThan(0.3);
        });

        it('eases the playback rate up with the tempo', () => {
            const { backend, director } = running();

            for (let i = 0; i < 600; i++) {
                director.update(1 / 60, frame({ tempo: 1.45 }));
            }

            expect(backend.rate).toBeGreaterThan(1.05);
        });

        it('ducks the music on a hit and brings it back', () => {
            const { backend, director } = running();

            for (let i = 0; i < 300; i++) {
                director.update(1 / 60, frame());
            }

            const before = backend.stemVolumes.get('drums') ?? 0;

            director.onHit(false);

            for (let i = 0; i < 20; i++) {
                director.update(1 / 60, frame());
            }

            const ducked = backend.stemVolumes.get('drums') ?? 0;

            for (let i = 0; i < 300; i++) {
                director.update(1 / 60, frame());
            }

            const after = backend.stemVolumes.get('drums') ?? 0;

            expect(ducked).toBeLessThan(before * 0.7);
            expect(after).toBeCloseTo(before);
        });

        it('lets the sound lab solo a stem, then hands control back', () => {
            const { backend, director } = running();

            director.setLabOverride({ pad: 0, drums: 0, bass: 0, arp: 1, lead: 0, drive: 0, sparkle: 0 });

            for (let i = 0; i < 240; i++) {
                director.update(1 / 60, frame({ multiplierLevel: 1 }));
            }

            expect(backend.stemVolumes.get('drums')).toBe(0);
            expect(backend.stemVolumes.get('arp')).toBeGreaterThan(0.4);

            director.setLabOverride(null);

            for (let i = 0; i < 240; i++) {
                director.update(1 / 60, frame({ multiplierLevel: 1 }));
            }

            expect(backend.stemVolumes.get('drums')).toBeGreaterThan(0.4);
        });
    });

    describe('coins', () => {
        it('climbs a scale along a line of coins', () => {
            const { backend, director } = make();

            director.onCoin(false);
            director.onCoin(false);
            director.onCoin(false);

            const pitches = backend.played.map((entry) => entry.options?.pitch ?? 1);

            expect(pitches[0]).toBe(1);
            expect(pitches[1]).toBeCloseTo(semitones(2));
            expect(pitches[2]).toBeCloseTo(semitones(4));
        });

        it('starts the climb again after a gap', () => {
            const { backend, director } = make();

            director.onCoin(false);
            director.onCoin(false);
            director.update(1, frame());
            director.onCoin(false);

            expect(backend.played[2].options?.pitch).toBe(1);
        });

        it('stops climbing at the top of the scale', () => {
            const { backend, director } = make();

            for (let i = 0; i < 30; i++) {
                director.onCoin(false);
            }

            const top = Math.max(...backend.played.map((entry) => entry.options?.pitch ?? 1));

            expect(top).toBeLessThanOrEqual(semitones(16) + 1e-9);
        });

        it('gives a Bounty coin its own richer sound', () => {
            const { backend, director } = make();

            director.onCoin(true);

            expect(backend.ids()).toEqual(['bounty']);
        });
    });

    describe('jump and slide clears', () => {
        it('rings for both, a fourth lower for a slide', () => {
            const { backend, director } = make();

            director.onClear('high');
            director.onClear('low');

            expect(backend.ids()).toEqual(['clear', 'clear']);
            expect(backend.played[0].options?.pitch).toBe(1);
            expect(backend.played[1].options?.pitch).toBeLessThan(1);
        });

        it('is silent while muted', () => {
            const { backend, director } = make(true);

            director.onClear('high');

            expect(backend.played).toEqual([]);
        });
    });

    describe('soul flame', () => {
        it('rises in pitch with each multiplier level', () => {
            const { backend, director } = make();

            director.onSoulFlame(2, 1);
            director.onSoulFlame(3, 2);
            director.onSoulFlame(4, 3);

            const pitches = backend.played.map((entry) => entry.options?.pitch ?? 1);

            expect(pitches[1]).toBeGreaterThan(pitches[0]);
            expect(pitches[2]).toBeGreaterThan(pitches[1]);
        });

        it('is quieter when it only refreshes the timer at the cap', () => {
            const { backend, director } = make();

            director.onSoulFlame(5, 5);

            expect(backend.last('flame')?.volume).toBeLessThan(1);
        });
    });

    describe('near misses', () => {
        it('pitch up along a chain and reset after a gap', () => {
            const { backend, director } = make();

            director.onNearMiss();
            director.update(1, frame());
            director.onNearMiss();
            director.update(5, frame());
            director.onNearMiss();

            const pitches = backend.played.map((entry) => entry.options?.pitch ?? 1);

            expect(pitches[0]).toBe(1);
            expect(pitches[1]).toBeGreaterThan(1);
            expect(pitches[2]).toBe(1);
        });
    });

    describe('hits', () => {
        it('a real hit crunches and thuds', () => {
            const { backend, director } = make();

            director.onHit(false);

            expect(backend.ids()).toEqual(['hit', 'lifeLost']);
        });

        it('a tutorial hit is only a soft thud', () => {
            const { backend, director } = make();

            director.onHit(true);

            expect(backend.ids()).toEqual(['land']);
            expect(backend.played[0].options?.volume).toBeLessThan(1);
        });
    });

    describe('movement', () => {
        it('plays a swish panned toward the new lane', () => {
            const { backend, director } = make();

            director.update(0.016, frame({ targetLane: 1 }));
            director.update(0.016, frame({ targetLane: 0 }));
            director.update(0.016, frame({ targetLane: 2 }));

            const swishes = backend.played.filter((entry) => entry.id === 'lane');

            expect(swishes).toHaveLength(2);
            expect(swishes[0].options?.pan).toBeLessThan(0);
            expect(swishes[1].options?.pan).toBeGreaterThan(0);
        });

        it('plays jump, land and slide as the ghost changes state', () => {
            const { backend, director } = make();

            director.update(0.016, frame({ verticalState: 'normal' }));
            director.update(0.016, frame({ verticalState: 'high' }));
            director.update(0.016, frame({ verticalState: 'normal' }));
            director.update(0.016, frame({ verticalState: 'low' }));
            director.update(0.016, frame({ verticalState: 'normal' }));

            expect(backend.ids()).toEqual(['jump', 'land', 'slide']);
        });

        it('is silent while the game is not being played', () => {
            const { backend, director } = make();

            director.update(0.016, frame({ state: 'ready', targetLane: 1 }));
            director.update(0.016, frame({ state: 'ready', targetLane: 0 }));

            expect(backend.played).toEqual([]);
        });

        it('does not swish for a lane change that happened while paused', () => {
            const { backend, director } = make();

            director.update(0.016, frame({ targetLane: 1 }));
            director.update(0.016, frame({ state: 'paused', targetLane: 0 }));
            director.update(0.016, frame({ state: 'playing', targetLane: 0 }));

            expect(backend.ids()).not.toContain('lane');
        });
    });

    describe('game flow', () => {
        it('blips on pause and resume, not on the first frame', () => {
            const { backend, director } = make();

            director.update(0.016, frame({ state: 'ready' }));
            director.update(0.016, frame({ state: 'playing' }));
            director.update(0.016, frame({ state: 'paused' }));
            director.update(0.016, frame({ state: 'playing' }));

            expect(backend.ids()).toEqual(['uiPause', 'uiResume']);
        });

        it('plays a start blip when a run begins', () => {
            const { backend, director } = make();

            director.onRunStart();

            expect(backend.ids()).toEqual(['uiStart']);
        });

        it('chimes once when the tutorial confirms a lesson', () => {
            const { backend, director } = make();

            director.update(0.016, frame({ tutorialFeedback: null }));
            director.update(0.016, frame({ tutorialFeedback: 'good' }));
            director.update(0.016, frame({ tutorialFeedback: 'good' }));
            director.update(0.016, frame({ tutorialFeedback: null }));
            director.update(0.016, frame({ tutorialFeedback: 'ready' }));

            expect(backend.ids()).toEqual(['tutorialGood', 'tutorialGood']);
        });

        it('announces Coin Rush with a swell and a rising arpeggio', () => {
            const { backend, director } = make();

            director.onRunEvent({ type: 'start', kind: 'coinRush' });

            expect(backend.ids()).toEqual(['rush']);
            expect(backend.later).toHaveLength(4);

            const pitches = backend.later.map((entry) => entry.options?.pitch ?? 1);

            expect([...pitches].sort((a, b) => a - b)).toEqual(pitches);
        });

        it('announces Monster Mash with a growl', () => {
            const { backend, director } = make();

            director.onRunEvent({ type: 'start', kind: 'monsterMash' });

            expect(backend.ids()).toEqual(['mash', 'mash']);
        });

        it('is quiet when an event ends', () => {
            const { backend, director } = make();

            director.onRunEvent({ type: 'end', kind: 'coinRush' });

            expect(backend.played).toEqual([]);
            expect(backend.later).toEqual([]);
        });

        it('plays longer fanfares for higher milestones', () => {
            const low = make();
            const high = make();

            low.director.onMilestone(0);
            high.director.onMilestone(4);

            expect(high.backend.later.length).toBeGreaterThan(low.backend.later.length);
        });

        it('wails on game over, and adds a fanfare for a new best', () => {
            const plain = make();
            const best = make();

            plain.director.onGameOver(false);
            best.director.onGameOver(true);

            expect(plain.backend.ids()).toEqual(['gameOver']);
            expect(plain.backend.later).toEqual([]);
            expect(best.backend.ids()).toEqual(['gameOver']);
            expect(best.backend.later.length).toBeGreaterThan(3);

            /* The fanfare waits for the wail to die away. */
            expect(Math.min(...best.backend.later.map((entry) => entry.delay))).toBeGreaterThan(0.5);
        });
    });
});

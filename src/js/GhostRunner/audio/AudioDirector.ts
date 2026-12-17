// AUDIO LAYER
// Decides what to play and when. Reads the game's state and events, never
// writes to them, so no sound can change collision, scoring or timing - the
// same rule as the rendering layer.

import type { GameState, VerticalState } from '../core/types';
import type { ObstacleType } from '../entities/Obstacle';
import type { RunEventChange, RunEventKind } from '../gameplay/RunEvents';

import {
    STEM_IDS,
    type AudioBackend,
    type SfxId,
    type StemId,
} from './AudioBackend';

/* =====================================================================
 * TUNING
 * ===================================================================== */

/** Overall music level, under the sound effects. */
const MUSIC_LEVEL = 0.55;

/** Volume per second a stem moves toward its target: a fade, not a cut. */
const STEM_FADE_RATE = 1.6;

/** Seconds the music takes to settle at a new playback rate. */
const RATE_EASE_RATE = 0.6;

/** The music speeds up this much over the run, to follow the tempo. */
const MAX_RATE_BOOST = 0.08;

/** Tempo at which the boost starts, and the tempo that earns all of it. */
const RATE_TEMPO_START = 1.25;
const RATE_TEMPO_RANGE = 0.2;

/** The music ducks to this when the ghost is hit, and recovers over a moment. */
const HIT_DUCK_LEVEL = 0.25;
const HIT_DUCK_RECOVERY = 1.1;

/** While paused the music stays, but under a hand. */
const PAUSE_LEVEL = 0.3;

/**
 * Coins collected within this many seconds of each other climb one step up a
 * scale; a gap longer than this starts the climb again.
 */
const COIN_CHAIN_WINDOW = 0.45;

/**
 * Semitones above the first coin for each step of a coin line: a major
 * pentatonic, so a line of coins plays a little tune and never clashes.
 */
const COIN_LADDER = [0, 2, 4, 7, 9, 12, 14, 16];

/** Near misses within this long are a chain, and each pitches higher. */
const NEAR_MISS_CHAIN_WINDOW = 2.5;

/** Semitones per link in a near-miss chain, and the most links that count. */
const NEAR_MISS_STEP = 2;
const NEAR_MISS_CHAIN_CAP = 6;

/** Semitones a Soul Flame rises per multiplier level above 2x. */
const FLAME_STEP = 2;

/** Pitch for a number of semitones. */
export function semitones(count: number): number {
    return 2 ** (count / 12);
}

/* =====================================================================
 * WHAT THE MUSIC SHOULD DO
 * ===================================================================== */

/** What the director needs to know about the game each frame. */
export interface AudioFrame {
    state: GameState;
    tempo: number;
    multiplierLevel: number;
    event: RunEventKind | null;
    tutorialActive: boolean;

    /** The tutorial's on-screen confirmation, if one is showing. */
    tutorialFeedback: 'good' | 'ready' | null;

    targetLane: number;
    verticalState: VerticalState;
}

export type StemLevels = Record<StemId, number>;

const SILENT: StemLevels = {
    pad: 0,
    drums: 0,
    bass: 0,
    arp: 0,
    lead: 0,
    drive: 0,
    sparkle: 0,
};

/**
 * Where each stem should be, 0 to 1, for a moment in the game.
 *
 * - Menus: just the pad, so the game never opens in silence or in a racket.
 * - The tutorial: pad, a calm bass and a quiet beat, so the lessons are heard.
 * - A run: the beat and bass, with the arpeggio joining at 2x and the lead at
 *   3x, so a multiplier streak is audibly building.
 * - Monster Mash and Coin Rush bring their own stem.
 */
export function stemTargets(frame: AudioFrame): StemLevels {
    const levels: StemLevels = { ...SILENT };

    if (frame.state === 'ready') {
        levels.pad = 1;

        return levels;
    }

    if (frame.state === 'gameover') {
        levels.pad = 0.8;

        return levels;
    }

    if (frame.tutorialActive) {
        levels.pad = 0.8;
        levels.bass = 0.7;
        levels.drums = 0.35;
    } else {
        const level = frame.multiplierLevel;

        levels.pad = 0.5;
        levels.drums = 1;
        levels.bass = 1;
        levels.arp = level >= 2 ? 0.85 : 0.35;
        levels.lead = level >= 3 ? 0.85 : level === 2 ? 0.25 : 0;
        levels.drive = frame.event === 'monsterMash' ? 1 : 0;
        levels.sparkle = frame.event === 'coinRush' ? 0.9 : 0;
    }

    if (frame.state === 'paused') {
        for (const stem of STEM_IDS) {
            levels[stem] *= PAUSE_LEVEL;
        }
    }

    return levels;
}

/** The music's playback rate for a moment in the game: 1 until the run speeds up. */
export function musicRateTarget(frame: AudioFrame): number {
    if (frame.state !== 'playing' && frame.state !== 'paused') {
        return 1;
    }

    const progress = Math.min(
        1,
        Math.max(0, (frame.tempo - RATE_TEMPO_START) / RATE_TEMPO_RANGE),
    );

    return 1 + MAX_RATE_BOOST * progress;
}

/* =====================================================================
 * THE DIRECTOR
 * ===================================================================== */

export class AudioDirector {
    private readonly backend: AudioBackend;

    private muted: boolean;

    /** Where each stem is now, easing toward stemTargets(). */
    private readonly levels: StemLevels = { ...SILENT };

    private rate = 1;

    private musicLoaded = false;

    private musicStarted = false;

    /** Seconds of play since this director was made; only for spacing events. */
    private clock = 0;

    private lastCoinAt = -Infinity;
    private coinStep = 0;

    private lastNearMissAt = -Infinity;
    private nearMissChain = 0;

    /** 1 normally, dropping on a hit and easing back. */
    private duck = 1;

    private lastState: GameState = 'ready';
    private lastTargetLane = 1;
    private lastVertical: VerticalState = 'normal';
    private lastFeedback: 'good' | 'ready' | null = null;

    /** Dev only: forces stem levels so the sound lab can solo a stem. */
    private labOverride: Partial<StemLevels> | null = null;

    constructor(backend: AudioBackend, muted = false) {
        this.backend = backend;
        this.muted = muted;

        this.backend.setMasterVolume(muted ? 0 : 1);
        this.backend.loadMusic(() => {
            this.musicLoaded = true;
        });
    }

    /* =================================================================
     * MUTE
     * ================================================================= */

    isMuted(): boolean {
        return this.muted;
    }

    setMuted(muted: boolean): void {
        this.muted = muted;

        this.backend.setMasterVolume(muted ? 0 : 1);
    }

    /** @returns the new state. */
    toggleMuted(): boolean {
        this.setMuted(!this.muted);

        return this.muted;
    }

    /**
     * Freezes or resumes everything. Called when the page is hidden: a game in
     * a background tab must not keep playing music.
     */
    setSuspended(suspended: boolean): void {
        this.backend.setSuspended(suspended);
    }

    /* =================================================================
     * EVERY FRAME
     * ================================================================= */

    /**
     * Advances fades and reacts to what the player and the game did.
     *
     * @param dt real seconds since the last frame.
     */
    update(dt: number, frame: AudioFrame): void {
        this.clock += dt;

        this.observeState(frame.state);

        if (frame.state === 'playing') {
            this.observePlayer(frame);
            this.observeTutorial(frame.tutorialFeedback);
        } else {
            this.syncPlayer(frame);
        }

        this.duck = Math.min(1, this.duck + dt / HIT_DUCK_RECOVERY);

        this.updateMusic(dt, frame);
    }

    private observeState(state: GameState): void {
        if (state === this.lastState) {
            return;
        }

        if (state === 'paused') {
            this.sfx('uiPause');
        } else if (state === 'playing' && this.lastState === 'paused') {
            this.sfx('uiResume');
        }

        this.lastState = state;
    }

    /**
     * Movement sounds come from watching the ghost's state change rather than
     * from the key presses, so a jump the ghost refused (already in the air)
     * is silent and one it performed from the buffer is not.
     */
    private observePlayer(frame: AudioFrame): void {
        if (frame.targetLane !== this.lastTargetLane) {
            this.sfx('lane', {
                pan: (frame.targetLane - 1) * 0.5,
                pitch: frame.targetLane > this.lastTargetLane ? 1.08 : 0.94,
            });
        }

        if (frame.verticalState !== this.lastVertical) {
            if (frame.verticalState === 'high') {
                this.sfx('jump');
            } else if (frame.verticalState === 'low') {
                this.sfx('slide');
            } else if (this.lastVertical === 'high') {
                this.sfx('land');
            }
        }

        this.syncPlayer(frame);
    }

    private syncPlayer(frame: AudioFrame): void {
        this.lastTargetLane = frame.targetLane;
        this.lastVertical = frame.verticalState;
    }

    private observeTutorial(feedback: 'good' | 'ready' | null): void {
        if (feedback !== null && feedback !== this.lastFeedback) {
            this.sfx('tutorialGood', {
                pitch: feedback === 'ready' ? 1.26 : 1,
            });
        }

        this.lastFeedback = feedback;
    }

    private updateMusic(dt: number, frame: AudioFrame): void {
        /*
         * Browsers keep audio locked until the first tap or key press, and a
         * sound started before then is dropped. So the music starts the first
         * frame sound is actually allowed, and not before.
         */
        if (
            this.musicLoaded &&
            !this.musicStarted &&
            this.backend.canPlay()
        ) {
            this.musicStarted = this.backend.startMusic();
        }

        if (!this.musicStarted) {
            return;
        }

        const targets = stemTargets(frame);

        const step = STEM_FADE_RATE * dt;

        for (const stem of STEM_IDS) {
            const override = this.labOverride?.[stem];

            const target =
                (override ?? targets[stem]) *
                (override === undefined ? this.duck : 1) *
                MUSIC_LEVEL;

            const current = this.levels[stem];

            this.levels[stem] =
                current + Math.max(-step, Math.min(step, target - current));

            this.backend.setStemVolume(stem, this.levels[stem]);
        }

        const rateTarget = musicRateTarget(frame);

        this.rate +=
            Math.max(
                -RATE_EASE_RATE * dt,
                Math.min(RATE_EASE_RATE * dt, rateTarget - this.rate),
            );

        this.backend.setMusicRate(this.rate);
    }

    /* =================================================================
     * GAME EVENTS - called from Game.ts where they already happen
     * ================================================================= */

    onRunStart(): void {
        this.coinStep = 0;
        this.lastCoinAt = -Infinity;
        this.nearMissChain = 0;
        this.lastNearMissAt = -Infinity;
        this.lastFeedback = null;
        this.duck = 1;

        this.sfx('uiStart');
    }

    /**
     * @param bounty a Bounty coin: richer, and it still climbs the scale.
     */
    onCoin(bounty: boolean): void {
        this.coinStep =
            this.clock - this.lastCoinAt < COIN_CHAIN_WINDOW
                ? Math.min(this.coinStep + 1, COIN_LADDER.length - 1)
                : 0;

        this.lastCoinAt = this.clock;

        this.sfx(bounty ? 'bounty' : 'coin', {
            pitch: semitones(COIN_LADDER[this.coinStep]),
        });
    }

    /**
     * A jump or slide cleared for its bonus. A slide is a fourth lower, so the
     * two moves are told apart by ear as well as by colour.
     */
    onClear(type: ObstacleType): void {
        this.sfx('clear', { pitch: type === 'low' ? 0.75 : 1 });
    }

    onSoulFlame(level: number, previousLevel: number): void {
        /* At the cap a Flame only refreshes the timer: a smaller sound. */
        if (level <= previousLevel) {
            this.sfx('flame', { volume: 0.5, pitch: semitones(FLAME_STEP * 3) });

            return;
        }

        this.sfx('flame', {
            pitch: semitones(Math.max(0, level - 2) * FLAME_STEP),
        });
    }

    onNearMiss(): void {
        this.nearMissChain =
            this.clock - this.lastNearMissAt < NEAR_MISS_CHAIN_WINDOW
                ? this.nearMissChain + 1
                : 1;

        this.lastNearMissAt = this.clock;

        const links = Math.min(this.nearMissChain, NEAR_MISS_CHAIN_CAP) - 1;

        this.sfx('nearMiss', { pitch: semitones(links * NEAR_MISS_STEP) });
    }

    /**
     * @param isTutorial a tutorial hit costs nothing, so it is only a soft thud.
     */
    onHit(isTutorial: boolean): void {
        if (isTutorial) {
            this.sfx('land', { volume: 0.7, pitch: 0.8 });

            return;
        }

        this.sfx('hit');
        this.sfx('lifeLost');

        this.duck = HIT_DUCK_LEVEL;
    }

    onRunEvent(change: RunEventChange): void {
        if (change.type !== 'start') {
            return;
        }

        if (change.kind === 'coinRush') {
            this.sfx('rush');

            /* A rising arpeggio over the swell. */
            [0, 4, 7, 12].forEach((interval, index) =>
                this.sfxLater('chime', 0.08 + index * 0.075, {
                    pitch: semitones(interval),
                }),
            );

            return;
        }

        this.sfx('mash');
        this.sfx('mash', { pitch: 1.5, volume: 0.5 });
    }

    /** @param tier 0 for the first milestone, rising. */
    onMilestone(tier: number): void {
        /* A run of notes up a scale, one more for each tier. */
        for (let index = 0; index < tier + 3; index++) {
            this.sfxLater('chime', index * 0.07, {
                pitch: semitones(COIN_LADDER[index % COIN_LADDER.length] + 3),
            });
        }
    }

    onGameOver(isNewBest: boolean): void {
        this.sfx('gameOver');

        if (!isNewBest) {
            return;
        }

        /* A fanfare once the wail has died away. */
        [0, 4, 7, 12, 16].forEach((interval, index) =>
            this.sfxLater('chime', 1.1 + index * 0.1, {
                pitch: semitones(interval),
                volume: 0.9,
            }),
        );
    }

    /* =================================================================
     * LAB (dev only)
     * ================================================================= */

    /** Plays a sound regardless of the game, for the sound lab. */
    previewSfx(id: SfxId, pitch = 1): void {
        this.backend.playSfx(id, { pitch });
    }

    /** Forces stem levels, or releases them with null. */
    setLabOverride(levels: Partial<StemLevels> | null): void {
        this.labOverride = levels;
    }

    isMusicRunning(): boolean {
        return this.musicStarted && this.backend.isMusicPlaying();
    }

    /* =================================================================
     * INTERNAL
     * ================================================================= */

    private sfx(
        id: SfxId,
        options?: { volume?: number; pitch?: number; pan?: number },
    ): void {
        if (this.muted) {
            return;
        }

        this.backend.playSfx(id, options);
    }

    private sfxLater(
        id: SfxId,
        delaySeconds: number,
        options?: { volume?: number; pitch?: number; pan?: number },
    ): void {
        if (this.muted) {
            return;
        }

        this.backend.playSfxLater(id, delaySeconds, options);
    }
}

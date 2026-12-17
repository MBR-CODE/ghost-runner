// AUDIO LAYER
// What the audio director needs from a sound engine. The real implementation
// sits on LittleJS (LittleJsBackend.ts); tests use a fake, so the director's
// decisions can be checked without a browser or a speaker.

/** Every one-shot sound effect. Parameters live in SfxBank.ts. */
export type SfxId =
    | 'coin'
    | 'bounty'
    | 'flame'
    | 'jump'
    | 'land'
    | 'slide'
    | 'lane'
    | 'nearMiss'
    | 'clear'
    | 'hit'
    | 'lifeLost'
    | 'gameOver'
    | 'chime'
    | 'rush'
    | 'mash'
    | 'uiStart'
    | 'uiPause'
    | 'uiResume'
    | 'tutorialGood';

/**
 * The music is one loop split into stems of identical length, all started
 * together. The director fades them in and out to follow the game.
 */
export type StemId =
    | 'pad'
    | 'drums'
    | 'bass'
    | 'arp'
    | 'lead'
    | 'drive'
    | 'sparkle';

export const STEM_IDS: readonly StemId[] = [
    'pad',
    'drums',
    'bass',
    'arp',
    'lead',
    'drive',
    'sparkle',
];

export interface PlayOptions {
    /** 0 to 1, default 1. */
    volume?: number;

    /** Playback-rate multiplier; 2 is an octave up. Default 1. */
    pitch?: number;

    /** -1 (left) to 1 (right). Default 0. */
    pan?: number;
}

export interface AudioBackend {
    /** Plays a sound effect now. */
    playSfx(id: SfxId, options?: PlayOptions): void;

    /** Plays a sound effect after `delaySeconds` of real time. */
    playSfxLater(
        id: SfxId,
        delaySeconds: number,
        options?: PlayOptions,
    ): void;

    /**
     * Renders the music stems, a little at a time so the page stays responsive,
     * and calls `onReady` once every stem exists.
     */
    loadMusic(onReady: () => void): void;

    /**
     * True when sound can actually play. Browsers keep audio locked until the
     * first tap or key press, and a sound started before that is dropped.
     */
    canPlay(): boolean;

    /** Starts every stem, silent, looping, in sync. Returns false if it could not. */
    startMusic(): boolean;

    isMusicPlaying(): boolean;

    /** 0 to 1. */
    setStemVolume(stem: StemId, volume: number): void;

    /** Playback rate of the whole music; 1 is normal. */
    setMusicRate(rate: number): void;

    /** Master volume for everything, 0 to 1. 0 is muted. */
    setMasterVolume(volume: number): void;

    /** Freezes or resumes all audio, for when the page is hidden. */
    setSuspended(suspended: boolean): void;
}

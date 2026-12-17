// AUDIO LAYER
// The real sound engine: LittleJS's ZzFX sound effects and ZzFXM music.

import {
    audioContext,
    audioIsRunning,
    setSoundVolume,
    Sound,
    SoundInstance,
    ZzFXMusic,
} from 'littlejsengine';

import {
    STEM_IDS,
    type AudioBackend,
    type PlayOptions,
    type SfxId,
    type StemId,
} from './AudioBackend';
import { stemSong } from './MusicScore';
import { SFX_BANK } from './SfxBank';

/** What a master volume of 1 means to LittleJS, whose own default is 0.3. */
const MASTER_LEVEL = 0.5;

/** Each repeat of a sound varies this much in pitch, so it never sounds canned. */
const PITCH_VARIATION = 0.03;

export class LittleJsBackend implements AudioBackend {
    private readonly sounds = new Map<SfxId, Sound>();

    private readonly stems = new Map<StemId, ZzFXMusic>();

    private readonly instances = new Map<StemId, SoundInstance>();

    constructor() {
        for (const id of Object.keys(SFX_BANK) as SfxId[]) {
            /* Randomness 0: pitch variation is applied on play. */
            this.sounds.set(id, new Sound([...SFX_BANK[id]], 0));
        }
    }

    playSfx(id: SfxId, options: PlayOptions = {}): void {
        const sound = this.sounds.get(id);

        if (!sound) {
            return;
        }

        const pitch =
            (options.pitch ?? 1) *
            (1 + (Math.random() * 2 - 1) * PITCH_VARIATION);

        /* Constructing an instance starts it. */
        new SoundInstance(
            sound,
            options.volume ?? 1,
            pitch,
            options.pan ?? 0,
            false,
        );
    }

    playSfxLater(
        id: SfxId,
        delaySeconds: number,
        options?: PlayOptions,
    ): void {
        window.setTimeout(
            () => this.playSfx(id, options),
            delaySeconds * 1000,
        );
    }

    loadMusic(onReady: () => void): void {
        /*
         * Rendering a stem is a real chunk of work, so each gets its own turn
         * of the event loop and the page keeps drawing in between.
         */
        const queue = [...STEM_IDS];

        const renderNext = (): void => {
            const stem = queue.shift();

            if (!stem) {
                onReady();

                return;
            }

            try {
                this.stems.set(stem, new ZzFXMusic(stemSong(stem)));
            } catch (error) {
                console.error(`Failed to render the ${stem} music stem:`, error);
            }

            window.setTimeout(renderNext, 0);
        };

        window.setTimeout(renderNext, 0);
    }

    canPlay(): boolean {
        return audioIsRunning();
    }

    startMusic(): boolean {
        if (this.stems.size === 0) {
            return false;
        }

        /*
         * Every stem starts in the same breath, silent, so they share a start
         * time; the director fades them up from there.
         */
        for (const [stem, music] of this.stems) {
            const instance = music.playMusic(0, true);

            if (!instance) {
                this.stopMusic();

                return false;
            }

            this.instances.set(stem, instance);
        }

        return true;
    }

    private stopMusic(): void {
        for (const instance of this.instances.values()) {
            instance.stop();
        }

        this.instances.clear();
    }

    isMusicPlaying(): boolean {
        return this.instances.size > 0;
    }

    setStemVolume(stem: StemId, volume: number): void {
        this.instances.get(stem)?.setVolume(volume);
    }

    setMusicRate(rate: number): void {
        for (const instance of this.instances.values()) {
            instance.rate = rate;

            const source = instance.getSource();

            if (source) {
                source.playbackRate.value = rate;
            }
        }
    }

    setMasterVolume(volume: number): void {
        setSoundVolume(volume * MASTER_LEVEL);
    }

    setSuspended(suspended: boolean): void {
        if (suspended) {
            void audioContext.suspend();
        } else {
            void audioContext.resume();
        }
    }
}

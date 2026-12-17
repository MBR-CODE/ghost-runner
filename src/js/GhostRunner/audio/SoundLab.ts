// AUDIO LAYER (development tool)
// A small panel for auditioning every sound effect and music layer. Open the
// game with ?sound=lab. It exists because sounds have to be tuned by ear: the
// parameters in SfxBank.ts and MusicScore.ts are starting points.

import { STEM_IDS, type SfxId, type StemId } from './AudioBackend';
import type { AudioDirector } from './AudioDirector';
import { SFX_BANK } from './SfxBank';

const PANEL_STYLE = [
    'position:fixed',
    'top:70px',
    'right:12px',
    'z-index:10',
    'width:280px',
    'max-height:calc(100vh - 90px)',
    'overflow:auto',
    'padding:12px',
    'border:2px solid #a8f21f',
    'border-radius:10px',
    'background:rgba(42,10,51,0.94)',
    'color:#f4efe6',
    'font:12px/1.4 system-ui,sans-serif',
].join(';');

const BUTTON_STYLE = [
    'margin:2px',
    'padding:4px 8px',
    'border:1px solid #d8309f',
    'border-radius:6px',
    'background:#3c1248',
    'color:#f4efe6',
    'cursor:pointer',
    'font:inherit',
].join(';');

function heading(text: string): HTMLElement {
    const element = document.createElement('div');

    element.textContent = text;
    element.style.cssText =
        'margin:10px 0 4px;font-weight:700;color:#a8f21f;letter-spacing:.05em';

    return element;
}

export function openSoundLab(director: AudioDirector): void {
    const panel = document.createElement('div');

    panel.style.cssText = PANEL_STYLE;

    /* Keep clicks on the panel from reaching the game's own listeners. */
    for (const type of ['keydown', 'keyup', 'touchstart', 'touchend']) {
        panel.addEventListener(type, (event) => event.stopPropagation());
    }

    const title = document.createElement('div');

    title.textContent = 'SOUND LAB';
    title.style.cssText = 'font-weight:800;font-size:14px;color:#ff7cc8';
    panel.append(title);

    const note = document.createElement('div');

    note.textContent =
        'Press a key or tap the game first: browsers keep audio locked until then.';
    note.style.cssText = 'margin:4px 0;opacity:.75';
    panel.append(note);

    /* Sound effects ----------------------------------------------------- */

    panel.append(heading('SOUND EFFECTS'));

    const pitch = document.createElement('input');

    pitch.type = 'range';
    pitch.min = '-12';
    pitch.max = '12';
    pitch.step = '1';
    pitch.value = '0';
    pitch.style.width = '100%';

    const pitchLabel = document.createElement('div');

    pitchLabel.textContent = 'pitch: 0 semitones';

    pitch.addEventListener('input', () => {
        pitchLabel.textContent = `pitch: ${pitch.value} semitones`;
    });

    panel.append(pitchLabel, pitch);

    for (const id of Object.keys(SFX_BANK) as SfxId[]) {
        const button = document.createElement('button');

        button.textContent = id;
        button.style.cssText = BUTTON_STYLE;
        button.addEventListener('click', () =>
            director.previewSfx(id, 2 ** (Number(pitch.value) / 12)),
        );

        panel.append(button);
    }

    /* Music ------------------------------------------------------------- */

    panel.append(heading('MUSIC LAYERS (solo)'));

    const status = document.createElement('div');

    status.style.opacity = '.75';
    panel.append(status);

    const levels: Partial<Record<StemId, number>> = {};

    const apply = (): void => {
        const any = Object.values(levels).some((level) => level !== undefined);

        director.setLabOverride(
            any
                ? Object.fromEntries(
                      STEM_IDS.map((stem) => [stem, levels[stem] ?? 0]),
                  )
                : null,
        );
    };

    for (const stem of STEM_IDS) {
        const label = document.createElement('label');

        label.style.cssText = 'display:block;margin:2px 0';

        const checkbox = document.createElement('input');

        checkbox.type = 'checkbox';
        checkbox.addEventListener('change', () => {
            levels[stem] = checkbox.checked ? 1 : undefined;
            apply();
        });

        label.append(checkbox, ` ${stem}`);
        panel.append(label);
    }

    const release = document.createElement('button');

    release.textContent = 'back to the game mix';
    release.style.cssText = BUTTON_STYLE;
    release.addEventListener('click', () => {
        for (const stem of STEM_IDS) {
            levels[stem] = undefined;
        }

        panel
            .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
            .forEach((box) => {
                box.checked = false;
            });

        apply();
    });
    panel.append(release);

    window.setInterval(() => {
        status.textContent = director.isMusicRunning()
            ? 'music: playing'
            : 'music: not started yet (still rendering, or audio locked)';
    }, 500);

    document.body.append(panel);
}

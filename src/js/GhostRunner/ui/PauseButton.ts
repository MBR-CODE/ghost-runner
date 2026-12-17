// UI LAYER
// The pause button, shown only while a run is going, just under the speaker. It is how a phone player stops the
// game - there is no Escape key on a phone - and stopping is what brings up the buttons (How to play, Leaderboard,
// Exit...), which are hidden during play so they can't be hit by accident or sit on top of the action.
// Drawing and its hit area only; what it does is decided in Game.ts.

import { mainCanvasSize, mainContext } from 'littlejsengine';

import { clamp } from '../core/Constants';
import type { ScreenRect } from '../input/Input';

import { getSoundToggleRect } from './SoundToggle';

/** Gap between the speaker and the pause button. */
const GAP = 10;

const INK = '#1b1b1b';
const YELLOW = '#fecb00';

/** Same size as the speaker, directly below it, so the two read as a pair and both are a fingertip wide. */
export function getPauseButtonRect(): ScreenRect {
    const speaker = getSoundToggleRect();
    const size = clamp(mainCanvasSize.y * 0.07, 40, 44);

    return {
        x: speaker.x,
        y: speaker.y + speaker.height + GAP,
        width: size,
        height: size,
    };
}

/** A brand-yellow square with an ink border and two ink bars. */
export function renderPauseButton(): void {
    const context = mainContext;

    if (!context) {
        return;
    }

    const rect = getPauseButtonRect();
    const border = Math.max(2, rect.width * 0.07);
    const shadow = Math.max(2, rect.width * 0.09);

    context.save();

    /* The white hard shadow the DOM chips have, so the canvas and DOM buttons look like one family. */
    context.fillStyle = '#fff';
    context.fillRect(rect.x + shadow, rect.y + shadow, rect.width, rect.height);

    context.fillStyle = INK;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);

    context.fillStyle = YELLOW;
    context.fillRect(
        rect.x + border,
        rect.y + border,
        rect.width - border * 2,
        rect.height - border * 2,
    );

    const barWidth = rect.width * 0.13;
    const barHeight = rect.height * 0.38;
    const gap = rect.width * 0.12;
    const top = rect.y + (rect.height - barHeight) / 2;

    context.fillStyle = INK;
    context.fillRect(rect.x + rect.width / 2 - gap / 2 - barWidth, top, barWidth, barHeight);
    context.fillRect(rect.x + rect.width / 2 + gap / 2, top, barWidth, barHeight);

    context.restore();
}

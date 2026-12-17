import {
    drawRect,
    drawTextScreen,
    mainCanvasSize,
    rgb,
    vec2,
} from 'littlejsengine';

import { clamp } from '../core/Constants';
import type { GameState } from '../core/types';

import { drawBrandPanel } from './BrandPanel';
import { getTopLogoReserve, renderTopLogo } from './TopLogo';

/**
 * Overlays for the non-playing game states.
 *
 * Before this existed, `ready`, `paused` and `gameover` were visually
 * identical to `playing` - the world simply stopped moving, which gave the
 * player no way to tell a paused game from a finished one, and no way to learn
 * the controls.
 *
 * Everything is laid out in a single unit derived from the panel width, so the
 * whole screen scales as one piece and cannot clip on a narrow viewport.
 */

/* =====================================================================
 * PALETTE - matches the game's Halloween direction
 * ===================================================================== */

/*
 * Lettering is yellow or white on the pink panel, always on a near-black outline, so every line stays legible
 * over the halftone.
 */
const COLOR_SCRIM = rgb(0.03, 0.02, 0.05, 0.74);
const COLOR_TITLE = rgb(0.996, 0.796, 0);
const COLOR_TITLE_OUTLINE = rgb(0.106, 0.106, 0.106);
const COLOR_SUBTITLE = rgb(1, 1, 1);
const COLOR_TEXT = rgb(1, 1, 1);
const COLOR_DIM_TEXT = rgb(1, 0.86, 0.95);
const COLOR_PROMPT = rgb(0.996, 0.796, 0);
const COLOR_DANGER = rgb(1, 1, 1);
const COLOR_BEST = rgb(0.996, 0.796, 0);
const COLOR_SCORE = rgb(0.996, 0.796, 0);

export interface StateScreenInfo {
    state: GameState;
    score: number;
    bestScore: number;
    isNewBest: boolean;

    /**
     * Seconds since the current state began, for the screen's own small
     * animations: the game-over count-up and the pulsing prompts.
     */
    stateTime: number;

    /**
     * Where the run's result stands with a host, shown on the game-over panel. Absent when the game is not
     * saving anywhere (running on its own), in which case the panel shows no save line.
     */
    saveStatus?: SaveStatusLine | null;

    /**
     * Short lines about what sharing the result pays (EGYCOINS, the free-ticket draw), shown on the game-over
     * panel while there is something to earn. Absent or null: the panel is as it was.
     */
    shareHint?: readonly string[] | null;

    /**
     * Pixels along the bottom edge the page's button dock occupies. The panel is laid out above it, so the two can
     * never overlap. 0 or absent: the whole canvas is available.
     */
    reservedBottom?: number;
}

/** One line telling the player what became of their result. */
export interface SaveStatusLine {
    text: string;
    tone: 'ok' | 'warn' | 'bad' | 'pending';
}

const SAVE_TONE_COLORS = {
    ok: rgb(0.78, 1, 0.45),
    warn: rgb(0.996, 0.796, 0),
    bad: rgb(1, 1, 1),
    pending: rgb(1, 0.86, 0.95),
} as const;

/** Seconds the final score takes to count up on the game-over screen. */
const SCORE_COUNT_UP_TIME = 0.9;

/** Prompts breathe gently so the call to action is the thing that moves. */
function promptAlpha(stateTime: number): number {
    return 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(stateTime * 4));
}

function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

/** True when the device is primarily touch driven. */
export function isTouchDevice(): boolean {
    if (typeof window === 'undefined') {
        return false;
    }

    return (
        'ontouchstart' in window ||
        (typeof navigator !== 'undefined' &&
            navigator.maxTouchPoints > 0)
    );
}

/**
 * One line of the overlay.
 *
 * `size` and `gap` are expressed in layout units, not pixels, so the whole
 * block can be scaled to fit whatever viewport it lands on.
 */
interface Line {
    text: string;
    size: number;
    color: ReturnType<typeof rgb>;
    gap: number;
    outline?: boolean;

    /** Drawn as the pause symbol instead of text. */
    pauseIcon?: boolean;

    /** Multiplies the line's alpha. */
    alpha?: number;

    /** Extra scale for the drawn size, without moving the layout. */
    scale?: number;
}

function buildLines(
    info: StateScreenInfo,
): Line[] {
    const touch = isTouchDevice();

    if (info.state === 'ready') {
        const lines: Line[] = [
            {
                text: 'GHOST RUNNER',
                size: 11,
                color: COLOR_TITLE,
                gap: 3,
                outline: true,
            },
            {
                text: 'HALLOWEEN RUN',
                size: 4.4,
                color: COLOR_SUBTITLE,
                gap: 9,
            },
            {
                text: touch
                    ? 'TAP TO START'
                    : 'PRESS SPACE OR ENTER TO START',
                size: 5.6,
                color: COLOR_PROMPT,
                gap: 9,
            },
        ];

        if (touch) {
            lines.push(
                {
                    text: 'SWIPE LEFT / RIGHT   MOVE',
                    size: 4,
                    color: COLOR_TEXT,
                    gap: 2.6,
                },
                {
                    text: 'SWIPE UP   JUMP',
                    size: 4,
                    color: COLOR_TEXT,
                    gap: 2.6,
                },
                {
                    text: 'SWIPE DOWN   SLIDE',
                    size: 4,
                    color: COLOR_TEXT,
                    gap: 0,
                },
            );

            return lines;
        }

        lines.push(
            {
                text: 'A  D   or   ←  →      MOVE',
                size: 4,
                color: COLOR_TEXT,
                gap: 2.6,
            },
            {
                text: 'W   or   ↑   or   SPACE      JUMP',
                size: 4,
                color: COLOR_TEXT,
                gap: 2.6,
            },
            {
                text: 'S   or   ↓      SLIDE',
                size: 4,
                color: COLOR_TEXT,
                gap: 2.6,
            },
            {
                text: 'ESC      PAUSE',
                size: 4,
                color: COLOR_DIM_TEXT,
                gap: 0,
            },
        );

        return lines;
    }

    if (info.state === 'paused') {
        /*
         * A pause symbol above the title, and a breathing prompt: with the
         * world frozen behind the scrim, the prompt is the only thing moving,
         * which is what makes the game read as paused rather than stuck.
         */
        return [
            {
                text: '',
                size: 9,
                color: COLOR_TITLE,
                gap: 4,
                pauseIcon: true,
            },
            {
                text: 'PAUSED',
                size: 11,
                color: COLOR_TITLE,
                gap: 7,
                outline: true,
            },
            {
                text: `GOLD  ${info.score}`,
                size: 5,
                color: COLOR_TEXT,
                gap: 8,
            },
            {
                text: touch
                    ? 'TAP TO RESUME'
                    : 'PRESS ESC, SPACE OR ENTER TO RESUME',
                size: 4.6,
                color: COLOR_PROMPT,
                gap: 0,
                alpha: promptAlpha(info.stateTime),
            },
        ];
    }

    /*
     * Game over. The hierarchy is: what you scored (biggest), whether it
     * was a best, then what to do next. The title is still large but no
     * longer competes with the number. The score counts up from zero, and a
     * new best pulses once it lands.
     */
    const countUp = easeOutCubic(
        Math.min(1, info.stateTime / SCORE_COUNT_UP_TIME),
    );

    const landed = countUp >= 1;

    const lines: Line[] = [
        {
            text: 'GAME OVER',
            size: 8.5,
            color: COLOR_DANGER,
            gap: 5,
            outline: true,
        },
        {
            text: 'GOLD',
            size: 4,
            color: COLOR_DIM_TEXT,
            gap: 1.2,
        },
        {
            text: `${Math.round(info.score * countUp)}`,
            size: 13,
            color: COLOR_SCORE,
            gap: 3.4,
            outline: true,

            /* A small bump as the count finishes. */
            scale:
                1 +
                0.12 *
                    Math.max(
                        0,
                        1 - (info.stateTime - SCORE_COUNT_UP_TIME) / 0.25,
                    ) *
                    (landed ? 1 : 0),
        },
    ];

    if (info.isNewBest) {
        lines.push({
            text: 'NEW BEST!',
            size: 5.4,
            color: COLOR_BEST,
            gap: 7,
            outline: true,
            alpha: landed ? 1 : 0,
            scale: landed
                ? 1 + 0.06 * Math.sin(info.stateTime * 5)
                : 1,
        });
    } else {
        lines.push({
            text: `BEST  ${info.bestScore}`,
            size: 4.8,
            color: COLOR_DIM_TEXT,
            gap: 7,
        });
    }

    if (info.saveStatus) {
        lines.push({
            text: info.saveStatus.text,
            size: 3.8,
            color: SAVE_TONE_COLORS[info.saveStatus.tone],
            gap: 5,
            alpha: landed ? 1 : 0,
        });
    }

    /* Sharing pays (EGYCOINS, a shot at a free ticket): say so while there is something to earn. */
    if (info.shareHint && info.score > 0 && info.saveStatus?.tone === 'ok') {
        info.shareHint.forEach((text, index) => {
            lines.push({
                text,
                size: index === 0 ? 3.8 : 3.2,
                color: index === 0 ? COLOR_PROMPT : COLOR_TEXT,
                gap: index === info.shareHint!.length - 1 ? 6 : 1.2,
                alpha: landed ? 1 : 0,
            });
        });
    }

    lines.push({
        text: touch
            ? 'TAP TO PLAY AGAIN'
            : 'PRESS SPACE OR ENTER TO PLAY AGAIN',
        size: 4.6,
        color: COLOR_PROMPT,
        gap: 0,
        alpha: promptAlpha(info.stateTime),
    });

    return lines;
}

/**
 * Draws the overlay for the current state.
 *
 * Does nothing while playing, so the run itself is never obscured.
 */
export function renderStateScreen(
    info: StateScreenInfo,
): void {
    if (info.state === 'playing') {
        return;
    }

    const canvasWidth = mainCanvasSize.x;
    const canvasHeight = mainCanvasSize.y;

    const lines = buildLines(info);

    /*
     * Layout unit. The panel is a fraction of the viewport width, capped so it
     * does not stretch absurdly wide on a large monitor.
     */
    const panelWidth = Math.min(
        canvasWidth * 0.86,
        560,
    );

    let unit = panelWidth / 100;

    /* Snug: less air inside the panel (and between its lines) than the lines' own gaps ask for. */
    const paddingTopUnits = 7;
    const paddingBottomUnits = 7;
    const gapScale = 0.78;

    let contentUnits = 0;

    for (const line of lines) {
        contentUnits += line.size + line.gap * gapScale;
    }

    const totalUnits =
        contentUnits + paddingTopUnits + paddingBottomUnits;

    /*
     * The panel lives between a top band (the HUD, the speaker, the logo) and the page's button dock along the
     * bottom, so it can never sit under either. The top band is at least the HUD's height, and reaches down past
     * the logo when there is one. The small extra at the bottom is the panel's own hard shadow, which hangs below it.
     */
    const areaTop = Math.max(
        clamp(canvasHeight * 0.12, 56, 100),
        getTopLogoReserve(),
    );
    const areaBottom =
        canvasHeight - (info.reservedBottom ?? 0) - 12;
    const areaHeight = Math.max(120, areaBottom - areaTop);

    /*
     * If the block would be taller than that space, shrink the unit until it
     * fits. This is what keeps the ready screen's control list on screen in
     * landscape on a phone.
     */
    const maxHeight = areaHeight;

    if (totalUnits * unit > maxHeight) {
        unit = maxHeight / totalUnits;
    }

    const panelHeight = totalUnits * unit;

    const actualPanelWidth = Math.min(
        unit * 100,
        canvasWidth * 0.94,
    );

    /*
     * The panel hangs from the top of its area, right under the logo, rather than floating in the middle of the free
     * space: the logo and the panel read as one block, high on the screen, with the spare room left below it above
     * the buttons.
     */
    const centerX = canvasWidth / 2;
    const centerY = areaTop + panelHeight / 2;

    /*
     * Dim the world so the overlay reads clearly while the scene stays
     * visible behind it.
     */
    drawRect(
        vec2(canvasWidth / 2, canvasHeight / 2),
        vec2(canvasWidth, canvasHeight),
        COLOR_SCRIM,
        0,
        false,
        true,
    );

    /* The event logo at the top, above the dimming's reach of the panel. */
    renderTopLogo();

    /* The panel: flat brand pink with halftone, an ink border and a hard yellow shadow. */
    drawBrandPanel(
        centerX,
        centerY,
        actualPanelWidth,
        panelHeight,
        unit,
    );

    /*
     * Text cursor starts at the top of the content area. drawTextScreen
     * positions by baseline-ish centre, so each line advances by its own size
     * plus its trailing gap.
     */
    let cursorY =
        centerY -
        panelHeight / 2 +
        paddingTopUnits * unit;

    for (const line of lines) {
        const fontSize = line.size * unit;

        cursorY += fontSize * 0.5;

        const alpha = line.alpha ?? 1;
        const drawSize = fontSize * (line.scale ?? 1);

        if (line.pauseIcon) {
            renderPauseIcon(centerX, cursorY, fontSize, line.color);
        } else if (alpha > 0) {
            drawTextScreen(
                line.text,
                vec2(centerX, cursorY),
                drawSize,
                withAlpha(line.color, alpha),
                /* Every line sits on an ink outline; the big lettering gets a heavier one. */
                Math.max(1, unit * (line.outline ? 0.7 : 0.32)),
                withAlpha(COLOR_TITLE_OUTLINE, alpha),
                'center',
            );
        }

        cursorY +=
            fontSize * 0.5 + line.gap * gapScale * unit;
    }
}

function withAlpha(
    color: ReturnType<typeof rgb>,
    alpha: number,
): ReturnType<typeof rgb> {
    return alpha >= 1
        ? color
        : rgb(color.r, color.g, color.b, color.a * alpha);
}

/** Two bars, in the title colour, with the title's dark outline. */
function renderPauseIcon(
    x: number,
    y: number,
    height: number,
    color: ReturnType<typeof rgb>,
): void {
    const barWidth = height * 0.3;
    const gap = height * 0.22;
    const outline = Math.max(2, height * 0.08);

    for (const side of [-1, 1]) {
        const barX = x + side * (gap / 2 + barWidth / 2);

        drawRect(
            vec2(barX, y),
            vec2(barWidth + outline * 2, height + outline * 2),
            COLOR_TITLE_OUTLINE,
            0,
            false,
            true,
        );

        drawRect(
            vec2(barX, y),
            vec2(barWidth, height),
            color,
            0,
            false,
            true,
        );
    }
}

/**
 * Brief red flash when the player is hit.
 *
 * Intentionally the lightest possible feedback - a single fading rectangle,
 * no particle system - because before this the only sign of a hit was the
 * ghost flickering, which is easy to miss entirely.
 *
 * @param intensity 0 to 1, driven by a timer in the game loop.
 */
export function renderHitFlash(
    intensity: number,
): void {
    if (intensity <= 0) {
        return;
    }

    drawRect(
        vec2(
            mainCanvasSize.x / 2,
            mainCanvasSize.y / 2,
        ),
        vec2(
            mainCanvasSize.x,
            mainCanvasSize.y,
        ),
        rgb(
            0.85,
            0.06,
            0.10,
            0.38 * intensity,
        ),
        0,
        false,
        true,
    );
}

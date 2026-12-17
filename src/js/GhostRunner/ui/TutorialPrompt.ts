import {
    drawCircle,
    drawLine,
    drawPoly,
    drawRect,
    drawTextScreen,
    mainCanvasSize,
    rgb,
    vec2,
    type Color,
    type Vector2,
} from 'littlejsengine';

import { clamp } from '../core/Constants';
import type {
    TutorialFeedback,
    TutorialLesson,
    TutorialOverlay,
    TutorialPrompt,
} from '../gameplay/TutorialController';
import { isTouchDevice } from './StateScreens';

/**
 * The first-run tutorial's overlay.
 *
 * One short action word with an animated cue above it - arrows that move the
 * way the ghost should - and, below it, the key to press or a finger swiping
 * the way to swipe. A row of three small dots tracks the lessons, and a check
 * mark confirms each one passed.
 *
 * Deliberately no panel and no scrim, so the run stays fully visible while it
 * is being taught. Drawn from flat shapes and outlined text in the overlay's
 * colours; everything is sized from one unit so it scales as a piece.
 */

/* =====================================================================
 * TEXT
 * ===================================================================== */

const PROMPT_TEXT: Record<
    TutorialLesson,
    { touch: string; keyboard: string }
> = {
    laneChange: {
        touch: 'SWIPE LEFT / RIGHT',
        keyboard: 'MOVE LEFT / RIGHT',
    },
    jump: {
        touch: 'SWIPE UP',
        keyboard: 'JUMP',
    },
    slide: {
        touch: 'SWIPE DOWN',
        keyboard: 'SLIDE',
    },
};

const FEEDBACK_TEXT: Record<TutorialFeedback['kind'], string> = {
    good: 'GOOD!',
    ready: 'READY!',
};

/* =====================================================================
 * PALETTE - the StateScreens overlay colours
 * ===================================================================== */

type Tone = readonly [number, number, number];

const TONE_PROMPT: Tone = [1.0, 0.82, 0.32];
const TONE_URGENT: Tone = [1.0, 0.95, 0.72];
const TONE_OUTLINE: Tone = [0.10, 0.02, 0.02];
const TONE_TEXT: Tone = [0.94, 0.88, 0.78];
const TONE_GOOD: Tone = [0.55, 0.92, 0.55];
const TONE_TITLE: Tone = [1.0, 0.55, 0.12];
const TONE_KEY_FACE: Tone = [0.10, 0.05, 0.13];
const TONE_KEY_PRESSED: Tone = [0.22, 0.085, 0.032];

function tone(color: Tone, alpha = 1): Color {
    return rgb(color[0], color[1], color[2], alpha);
}

/* =====================================================================
 * LAYOUT AND TIMING
 * ===================================================================== */

/**
 * Vertical position of the action word as a share of the viewport.
 *
 * Below the HUD sign and well above the player and the top of their jump, so
 * nothing here covers the ghost.
 */
const PROMPT_Y_RATIO = 0.4;

/* Offsets from the action word, in layout units. */
const PROGRESS_OFFSET = -3.6;
const CUE_OFFSET = -1.75;
const HINT_OFFSET = 1.6;
const RETRY_OFFSET = 2.75;

const MAX_UNIT = 34;

const MIN_UNIT = 16;

const FADE_IN_DURATION = 0.25;

/** One cycle of the cue animation. */
const CUE_PERIOD = 0.9;

/** Faster cycle while the obstacle is close. */
const URGENT_CUE_PERIOD = 0.45;

/** Average width of an uppercase glyph, as a share of the font size. */
const GLYPH_WIDTH_RATIO = 0.68;

type Direction = 'up' | 'down' | 'left' | 'right';

/* =====================================================================
 * SHAPES
 *
 * Points are in units of the shape's size, with y pointing up: LittleJS flips
 * y when drawing polygons in screen space.
 * ===================================================================== */

const ARROW_UP: readonly (readonly [number, number])[] = [
    [-0.17, -0.5],
    [0.17, -0.5],
    [0.17, 0.02],
    [0.46, 0.02],
    [0, 0.5],
    [-0.46, 0.02],
    [-0.17, 0.02],
];

const CHECK_MARK: readonly (readonly [number, number])[] = [
    [-0.12, -0.40],
    [0.50, 0.26],
    [0.38, 0.38],
    [-0.12, -0.14],
    [-0.38, 0.12],
    [-0.50, 0.00],
];

function orient(
    [x, y]: readonly [number, number],
    direction: Direction,
): [number, number] {
    if (direction === 'down') {
        return [x, -y];
    }

    if (direction === 'right') {
        return [y, -x];
    }

    if (direction === 'left') {
        return [-y, x];
    }

    return [x, y];
}

/** Screen-space unit vector for a direction (y down). */
function directionVector(direction: Direction): Vector2 {
    if (direction === 'up') {
        return vec2(0, -1);
    }

    if (direction === 'down') {
        return vec2(0, 1);
    }

    return vec2(direction === 'left' ? -1 : 1, 0);
}

function drawShape(
    points: readonly (readonly [number, number])[],
    center: Vector2,
    size: number,
    fill: Color,
    outlineWidth: number,
    outline: Color,
): void {
    drawPoly(
        points.map(([x, y]) => vec2(x * size, y * size)),
        fill,
        outlineWidth,
        outline,
        center,
        0,
        false,
        true,
    );
}

function drawArrow(
    center: Vector2,
    size: number,
    direction: Direction,
    fill: Color,
    outlineWidth: number,
    outline: Color,
): void {
    drawShape(
        ARROW_UP.map((point) => orient(point, direction)),
        center,
        size,
        fill,
        outlineWidth,
        outline,
    );
}

function drawOutlinedText(
    text: string,
    pos: Vector2,
    size: number,
    color: Color,
    alpha: number,
): void {
    drawTextScreen(
        text,
        pos,
        size,
        color,
        Math.max(2, size * 0.14),
        tone(TONE_OUTLINE, alpha),
        'center',
        undefined,
        undefined,
        mainCanvasSize.x * 0.9,
    );
}

/** Largest size up to `preferred` at which `text` fits the viewport. */
function fitFontSize(
    text: string,
    preferred: number,
): number {
    return Math.min(
        preferred,
        (mainCanvasSize.x * 0.9) /
            (text.length * GLYPH_WIDTH_RATIO),
    );
}

function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

/* =====================================================================
 * PROMPT
 * ===================================================================== */

/** Where the cue animation is within its current cycle. */
interface CueCycle {
    /** 0 to 1 through the current cycle. */
    phase: number;

    /** 0 at either end of the cycle, 1 in the middle. */
    bob: number;

    /** Lane lesson: which side the current cycle demonstrates. */
    direction: 'left' | 'right';
}

function cueCycle(prompt: TutorialPrompt): CueCycle {
    const cycles =
        prompt.age /
        (prompt.urgent ? URGENT_CUE_PERIOD : CUE_PERIOD);

    const phase = cycles % 1;

    return {
        phase,
        bob: Math.sin(phase * Math.PI),
        direction: Math.floor(cycles) % 2 === 0 ? 'left' : 'right',
    };
}

/**
 * The arrows above the action word: up for a jump, down for a slide, and for
 * a lane change one arrow per side, taking turns to nudge outwards.
 */
function renderCue(
    prompt: TutorialPrompt,
    cycle: CueCycle,
    center: Vector2,
    unit: number,
    scale: number,
    alpha: number,
): void {
    const size = unit * 1.4 * scale;
    const travel = cycle.bob * unit * 0.5;
    const outlineWidth = Math.max(2, unit * 0.12);
    const fillTone = prompt.urgent ? TONE_URGENT : TONE_PROMPT;

    if (prompt.lesson === 'laneChange') {
        for (const side of ['left', 'right'] as const) {
            const isActive = side === cycle.direction;
            const sign = side === 'left' ? -1 : 1;
            const sideAlpha = alpha * (isActive ? 1 : 0.45);

            drawArrow(
                vec2(
                    center.x +
                        sign * (unit * 1.3 + (isActive ? travel : 0)),
                    center.y,
                ),
                size,
                side,
                tone(fillTone, sideAlpha),
                outlineWidth,
                tone(TONE_OUTLINE, sideAlpha),
            );
        }

        return;
    }

    const direction: Direction =
        prompt.lesson === 'jump' ? 'up' : 'down';

    drawArrow(
        vec2(
            center.x,
            center.y + (direction === 'up' ? -travel : travel),
        ),
        size,
        direction,
        tone(fillTone, alpha),
        outlineWidth,
        tone(TONE_OUTLINE, alpha),
    );
}

/** A keyboard key with an arrow on it, pressed in time with the cue. */
function drawKeycap(
    center: Vector2,
    size: number,
    direction: Direction,
    isPressed: boolean,
    alpha: number,
): void {
    const depth = size * 0.1;
    const sink = isPressed ? depth : 0;

    drawRect(
        vec2(center.x, center.y + depth),
        vec2(size, size),
        tone(TONE_OUTLINE, alpha),
        0,
        false,
        true,
    );

    drawRect(
        vec2(center.x, center.y + sink),
        vec2(size, size),
        tone(TONE_PROMPT, alpha * 0.9),
        0,
        false,
        true,
    );

    drawRect(
        vec2(center.x, center.y + sink),
        vec2(size * 0.82, size * 0.82),
        tone(
            isPressed ? TONE_KEY_PRESSED : TONE_KEY_FACE,
            alpha,
        ),
        0,
        false,
        true,
    );

    drawArrow(
        vec2(center.x, center.y + sink),
        size * 0.5,
        direction,
        tone(TONE_TEXT, alpha),
        0,
        tone(TONE_OUTLINE, alpha),
    );
}

/** A fingertip travelling in the swipe direction, leaving a short trail. */
function drawSwipe(
    center: Vector2,
    unit: number,
    direction: Direction,
    phase: number,
    alpha: number,
): void {
    const travel = unit * 1.6;
    const vector = directionVector(direction);
    const start = center.subtract(vector.scale(travel / 2));
    const tip = start.add(
        vector.scale(travel * easeOutCubic(phase)),
    );
    const fade = alpha * Math.sin(phase * Math.PI);

    drawLine(
        start,
        tip,
        unit * 0.22,
        tone(TONE_TEXT, fade * 0.35),
        vec2(),
        0,
        false,
        true,
    );

    drawCircle(
        tip,
        unit * 0.5,
        tone(TONE_TEXT, fade * 0.9),
        Math.max(2, unit * 0.08),
        tone(TONE_OUTLINE, fade),
        false,
        true,
    );
}

/** Below the action word: the key to press, or the swipe to make. */
function renderInputHint(
    lesson: TutorialLesson,
    cycle: CueCycle,
    center: Vector2,
    unit: number,
    alpha: number,
): void {
    const direction: Direction =
        lesson === 'laneChange'
            ? cycle.direction
            : lesson === 'jump'
              ? 'up'
              : 'down';

    if (isTouchDevice()) {
        drawSwipe(center, unit, direction, cycle.phase, alpha);

        return;
    }

    const keySize = unit * 1.1;
    const isPressed = cycle.bob > 0.5;

    if (lesson !== 'laneChange') {
        drawKeycap(center, keySize, direction, isPressed, alpha);

        return;
    }

    for (const side of ['left', 'right'] as const) {
        drawKeycap(
            vec2(
                center.x + (side === 'left' ? -1 : 1) * unit * 0.75,
                center.y,
            ),
            keySize,
            side,
            isPressed && side === cycle.direction,
            alpha,
        );
    }
}

function renderPrompt(
    prompt: TutorialPrompt,
    anchor: Vector2,
    unit: number,
): void {
    const alpha = Math.min(
        1,
        prompt.age / FADE_IN_DURATION,
    );

    const cycle = cueCycle(prompt);

    /*
     * The prompt pops in, then pulses while the obstacle is close - the
     * signal that now is the moment to act.
     */
    const scale =
        (0.85 + 0.15 * easeOutCubic(alpha)) *
        (prompt.urgent ? 1 + 0.12 * cycle.bob : 1);

    renderCue(
        prompt,
        cycle,
        vec2(anchor.x, anchor.y + unit * CUE_OFFSET),
        unit,
        scale,
        alpha,
    );

    const texts = PROMPT_TEXT[prompt.lesson];

    const text = isTouchDevice()
        ? texts.touch
        : texts.keyboard;

    drawOutlinedText(
        text,
        anchor,
        fitFontSize(text, unit * 1.25) * scale,
        tone(
            prompt.urgent ? TONE_URGENT : TONE_PROMPT,
            alpha,
        ),
        alpha,
    );

    renderInputHint(
        prompt.lesson,
        cycle,
        vec2(anchor.x, anchor.y + unit * HINT_OFFSET),
        unit,
        alpha,
    );

    if (prompt.retries > 0) {
        const retryAlpha =
            alpha *
            Math.min(1, prompt.retryAge / FADE_IN_DURATION);

        drawOutlinedText(
            'TRY AGAIN',
            vec2(anchor.x, anchor.y + unit * RETRY_OFFSET),
            unit * 0.62,
            tone(TONE_TEXT, retryAlpha),
            retryAlpha,
        );
    }
}

/* =====================================================================
 * FEEDBACK
 * ===================================================================== */

/** 0 to 1 through the feedback's time on screen. */
function feedbackProgress(feedback: TutorialFeedback): number {
    return clamp(feedback.age / feedback.duration, 0, 1);
}

function feedbackAlpha(feedback: TutorialFeedback): number {
    const progress = feedbackProgress(feedback);

    return progress < 0.6
        ? 1
        : 1 - (progress - 0.6) / 0.4;
}

/**
 * A check mark over GOOD! or READY!: pops in with a small overshoot, drifts
 * up a touch and fades, behind a faint green flash.
 */
function renderFeedback(
    feedback: TutorialFeedback,
    anchor: Vector2,
    unit: number,
): void {
    const progress = feedbackProgress(feedback);
    const alpha = feedbackAlpha(feedback);

    const pop =
        progress < 0.2
            ? 0.6 + 0.52 * (progress / 0.2)
            : progress < 0.35
              ? 1.12 - 0.12 * ((progress - 0.2) / 0.15)
              : 1;

    const rise = progress * unit * 0.4;

    if (progress < 0.25) {
        drawRect(
            vec2(
                mainCanvasSize.x / 2,
                mainCanvasSize.y / 2,
            ),
            vec2(
                mainCanvasSize.x,
                mainCanvasSize.y,
            ),
            tone(TONE_GOOD, 0.1 * (1 - progress / 0.25)),
            0,
            false,
            true,
        );
    }

    drawShape(
        CHECK_MARK,
        vec2(anchor.x, anchor.y + unit * CUE_OFFSET - rise),
        unit * 1.5 * pop,
        tone(TONE_GOOD, alpha),
        Math.max(2, unit * 0.12),
        tone(TONE_OUTLINE, alpha),
    );

    const isReady = feedback.kind === 'ready';
    const text = FEEDBACK_TEXT[feedback.kind];

    drawOutlinedText(
        text,
        vec2(anchor.x, anchor.y - rise),
        fitFontSize(text, unit * (isReady ? 1.6 : 1.3)) * pop,
        tone(isReady ? TONE_TITLE : TONE_GOOD, alpha),
        alpha,
    );
}

/* =====================================================================
 * PROGRESS
 * ===================================================================== */

/**
 * Three small dots, one per lesson, filled as each is passed. The dot just
 * filled bounces with the feedback; the row fades out with READY!.
 */
function renderProgress(
    overlay: TutorialOverlay,
    center: Vector2,
    unit: number,
): void {
    const { feedback } = overlay;

    const alpha =
        0.8 *
        (feedback?.kind === 'ready'
            ? feedbackAlpha(feedback)
            : 1);

    const diameter = unit * 0.36;
    const spacing = unit * 0.7;

    for (let index = 0; index < overlay.lessonCount; index++) {
        const pos = vec2(
            center.x +
                (index - (overlay.lessonCount - 1) / 2) * spacing,
            center.y,
        );

        if (index >= overlay.lessonsCompleted) {
            drawCircle(
                pos,
                diameter,
                tone(TONE_PROMPT, alpha * 0.5),
                0,
                undefined,
                false,
                true,
            );

            drawCircle(
                pos,
                diameter * 0.55,
                tone(TONE_OUTLINE, alpha),
                0,
                undefined,
                false,
                true,
            );

            continue;
        }

        const bounce =
            feedback && index === overlay.lessonsCompleted - 1
            ? 1 +
              0.5 *
                  Math.sin(
                      Math.min(1, feedbackProgress(feedback) / 0.3) *
                          Math.PI,
                  )
            : 1;

        drawCircle(
            pos,
            diameter * bounce,
            tone(TONE_PROMPT, alpha),
            0,
            undefined,
            false,
            true,
        );
    }
}

/* =====================================================================
 * OVERLAY
 * ===================================================================== */

export function renderTutorialOverlay(
    overlay: TutorialOverlay | null,
): void {
    if (!overlay) {
        return;
    }

    const unit = clamp(
        mainCanvasSize.y * 0.055,
        MIN_UNIT,
        MAX_UNIT,
    );

    const anchor = vec2(
        mainCanvasSize.x / 2,
        mainCanvasSize.y * PROMPT_Y_RATIO,
    );

    renderProgress(
        overlay,
        vec2(anchor.x, anchor.y + unit * PROGRESS_OFFSET),
        unit,
    );

    /*
     * Feedback holds the centre while it is up; the next lesson's prompt
     * takes over as it finishes.
     */
    if (overlay.feedback) {
        renderFeedback(overlay.feedback, anchor, unit);

        return;
    }

    if (overlay.prompt) {
        renderPrompt(overlay.prompt, anchor, unit);
    }
}

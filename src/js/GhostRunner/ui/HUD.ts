import {
    drawRect,
    drawTextScreen,
    mainCanvasSize,
    mainContext,
    rgb,
    vec2,
} from 'littlejsengine';

import { clamp } from '../core/Constants';
import type { Player } from '../entities/Player';
import type { MultiplierState } from '../gameplay/MultiplierState';

import { AssetId } from '../rendering/assets/AssetId';
import { drawAsset } from '../rendering/assets/AssetRenderer';

import { GAME_FONT_STACK } from './GameFont';

/* =====================================================================
 * SIGN GEOMETRY
 * =====================================================================
 *
 * Measured from hud-score-sign.png itself, not assumed from the procedural
 * board. The artwork is a 295 x 109 ornate frame with a skull medallion on
 * the left, and the flat area that live text may sit on is a good deal
 * smaller and further right than the old constants believed:
 *
 *   image            295 x 109, centre (147.5, 54.5)
 *   clean interior   x 41..265, y 29..74  ->  225 x 46, centre (153, 51.5)
 *
 * Everything below is in those image pixels, so the numbers can be checked
 * against the file directly.
 */

/** Native pixel size of hud-score-sign.png. */
const SIGN_ASSET_WIDTH = 295;

const SIGN_ASSET_HEIGHT = 109;

/* The unornamented interior of the artwork, in image pixels. */
const PANEL_LEFT = 41;

const PANEL_RIGHT = 265;

const PANEL_TOP = 29;

const PANEL_BOTTOM = 74;

const PANEL_WIDTH = PANEL_RIGHT - PANEL_LEFT;

const PANEL_HEIGHT = PANEL_BOTTOM - PANEL_TOP;

const PANEL_HALF_WIDTH = PANEL_WIDTH / 2;

const PANEL_HALF_HEIGHT = PANEL_HEIGHT / 2;

/**
 * Where the interior's centre sits relative to the image's centre.
 *
 * The skull medallion eats into the left of the frame, so the usable area is
 * pushed right. Laying text out around the image centre - which is what the
 * code used to do - put every row about 8px left of where it belonged.
 */
const PANEL_OFFSET_X =
    (PANEL_LEFT + PANEL_RIGHT) / 2 - SIGN_ASSET_WIDTH / 2;

const PANEL_OFFSET_Y =
    (PANEL_TOP + PANEL_BOTTOM) / 2 - SIGN_ASSET_HEIGHT / 2;

/** Gap kept between the artwork and the viewport edge. */
const SIGN_MARGIN = 12;

/**
 * Smallest the sign is allowed to get, in real pixels.
 *
 * This - not a font clamp - is what keeps the HUD legible. The previous code
 * floored each font size on its own while leaving the row positions
 * proportional to the scale, so on small viewports the fonts grew but the rows
 * did not move apart and COINS, the score and BEST collided. Flooring the
 * whole sign scales the text and its spacing together, so the layout is
 * identical at every size.
 *
 * The interior is only 46px tall at native size, so the sign has to stay near
 * native for its rows to be readable; at this width the smallest row lands at
 * about 9px.
 */
const SIGN_MIN_WIDTH = 265;

/**
 * Below this viewport height - a phone in landscape - the full-size sign
 * reached a third of the way down the left lane. There the floor relaxes with
 * the height instead, down to SIGN_SHORT_MIN_WIDTH, which keeps the sign on
 * the roadside while every row stays at or above the 8px font floor.
 */
const SHORT_VIEWPORT_HEIGHT = 480;

const SIGN_SHORT_MIN_WIDTH = 210;

/** The artwork is never upscaled past its native width. */
const SIGN_MAX_WIDTH = SIGN_ASSET_WIDTH;

/**
 * Share of the viewport the sign may occupy.
 *
 * Generous on width because the artwork is a 2.7:1 banner whose text panel is
 * small: on a narrow phone it has to stay near native size to stay readable.
 */
const SIGN_MAX_WIDTH_FRACTION = 0.82;

const SIGN_MAX_HEIGHT_FRACTION = 0.28;

/**
 * Last-resort font floor.
 *
 * The scale floor above already keeps every row at or above about 9px, so this
 * only engages on a viewport small enough that overflow prevention shrinks the
 * sign below SIGN_MIN_WIDTH - where illegible text is the worse failure.
 */
const MIN_FONT_SIZE = 8;

function fontSize(units: number, scale: number): number {
    return Math.max(MIN_FONT_SIZE, units * scale);
}

/* =====================================================================
 * PANEL CONTENT ROWS
 * =====================================================================
 *
 * Offsets are image pixels from the PANEL centre, positive downward, and the
 * interior is only +/-23 tall - which is why the old layout, written for a
 * +/-38 band, pushed the skull row straight through the bottom of the frame.
 *
 * Three rows rather than four. BEST and the life skulls share the foot row,
 * side by side, because the panel is wide (225) and short (46): spending width
 * is free, spending height is not.
 *
 *   COINS   -15, size 11  ->  -20.5 .. -9.5
 *   score    +1, size 20  ->   -9.0 .. +11.0
 *   foot    +17, size 10  ->  +12.0 .. +22.0
 *
 * drawTextScreen draws with textBaseline 'middle', so a row's offset is the
 * vertical centre of its text, which is what those spans are measured from.
 */

const ROW_LABEL_Y = -15;

const ROW_LABEL_SIZE = 11;

const ROW_SCORE_Y = 1;

const ROW_SCORE_SIZE = 20;

const ROW_FOOT_Y = 17;

const ROW_BEST_SIZE = 10;

/** Foot row: BEST sits left of the panel centre, the skulls right of it. */
const FOOT_BEST_X = -52;

const FOOT_SKULL_X = 52;

/** Coin glyph beside the COINS label. */
const COIN_ICON_SIZE = 11;

const COIN_ICON_GAP = 5;

/**
 * Life skulls: box size and centre-to-centre spacing.
 *
 * Grown from 9 / 13 - at 9 a skull was about 8px on screen, too small to
 * count at a glance. Three at this size span +31..+73 of the foot row and
 * +11..+23 vertically, still inside the panel's interior.
 */
const SKULL_SIZE = 12;

const SKULL_SPACING = 15;

/** Multiplier badge size, image pixels at sign scale. */
const BADGE_WIDTH = 92;

const BADGE_HEIGHT = 30;

/* =====================================================================
 * FEEDBACK TIMING
 * ===================================================================== */

/** How long the skull that was just lost stays animated. */
const LIFE_LOSS_TIME = 0.6;

/** How long a lost or lowered multiplier takes to fade from the badge. */
const BADGE_DROP_TIME = 0.45;

/** Seconds the sign glows after a score milestone, before the tier bonus. */
const MILESTONE_GLOW_TIME = 0.9;

/** Below this share of its timer, the multiplier badge starts warning. */
const MULTIPLIER_WARNING = 0.25;

/** Text outline, for contrast against the wood. */
const TEXT_OUTLINE = rgb(0.10, 0.03, 0.02);

/**
 * Resolved position and size of the sign for the current viewport.
 *
 * `panelX` / `panelY` are the centre of the signboard, which is the anchor
 * every content row is laid out around.
 */
interface SignLayout {
    scale: number;
    panelX: number;
    panelY: number;
    assetX: number;
    assetY: number;
    assetWidth: number;
    assetHeight: number;
}

/**
 * Sizes and places the sign so it always fits the viewport.
 *
 * Width is proportional to the viewport, floored for legibility, then capped -
 * and the cap is applied LAST so overflow prevention always wins over the
 * legibility floor. The artwork is then pinned at the margin, which is what
 * guarantees the whole sign, drop shadow included, is on screen.
 */
function resolveSignLayout(
    canvasWidth: number,
    canvasHeight: number,
): SignLayout {
    const minWidth =
        canvasHeight < SHORT_VIEWPORT_HEIGHT
            ? clamp(
                canvasHeight * 0.55,
                SIGN_SHORT_MIN_WIDTH,
                SIGN_MIN_WIDTH,
            )
            : SIGN_MIN_WIDTH;

    const maxWidth = Math.min(
        SIGN_MAX_WIDTH,
        canvasWidth * SIGN_MAX_WIDTH_FRACTION,
        canvasWidth - SIGN_MARGIN * 2,

        /* Keep the sign short enough not to dominate a low viewport. */
        canvasHeight *
            SIGN_MAX_HEIGHT_FRACTION *
            (SIGN_ASSET_WIDTH / SIGN_ASSET_HEIGHT),
    );

    const assetWidth = Math.min(
        maxWidth,
        Math.max(
            minWidth,
            canvasWidth * 0.23,
        ),
    );

    const scale = assetWidth / SIGN_ASSET_WIDTH;

    const assetHeight = SIGN_ASSET_HEIGHT * scale;

    const assetX = SIGN_MARGIN + assetWidth / 2;
    const assetY = SIGN_MARGIN + assetHeight / 2;

    return {
        scale,
        panelX: assetX + PANEL_OFFSET_X * scale,
        panelY: assetY + PANEL_OFFSET_Y * scale,
        assetX,
        assetY,
        assetWidth,
        assetHeight,
    };
}

/**
 * Width of a HUD string in pixels.
 *
 * Needed so the coin glyph and the COINS label can be centred as one group
 * rather than each sitting at a hand-tuned offset. Matches the font LittleJS
 * draws screen text with; the estimate is only a guard for a missing context.
 */
const HUD_FONT = GAME_FONT_STACK;

function measureHudText(
    text: string,
    size: number,
): number {
    const context = mainContext;

    if (!context) {
        return text.length * size * 0.55;
    }

    const previousFont = context.font;

    context.font = String(size) + 'px ' + HUD_FONT;

    const { width } = context.measureText(text);

    context.font = previousFont;

    return width;
}

/** Centre of the multiplier badge, which hangs below the sign. */
function getBadgeCentre(
    layout: SignLayout,
): { x: number; y: number } {
    /*
     * Left-aligned with the panel, so it tracks the board at every size
     * instead of relying on offsets tuned for one.
     */
    return {
        x:
            layout.panelX -
            PANEL_HALF_WIDTH * layout.scale +
            (BADGE_WIDTH * layout.scale) / 2,
        y:
            layout.panelY +
            (PANEL_HALF_HEIGHT + 36) * layout.scale +
            (BADGE_HEIGHT * layout.scale) / 2,
    };
}

/** Where the HUD's live elements sit this frame, for effects aimed at them. */
export interface HudAnchors {
    scale: number;
    score: { x: number; y: number };
    badge: { x: number; y: number };
    skulls: { x: number; y: number }[];
}

export function getHudAnchors(): HudAnchors {
    const layout = resolveSignLayout(
        mainCanvasSize.x,
        mainCanvasSize.y,
    );

    const { scale, panelX, panelY } = layout;

    return {
        scale,
        score: {
            x: panelX,
            y: panelY + ROW_SCORE_Y * scale,
        },
        badge: getBadgeCentre(layout),
        skulls: [0, 1, 2].map((index) => ({
            x:
                panelX +
                FOOT_SKULL_X * scale +
                (index - 1) * SKULL_SPACING * scale,
            y: panelY + ROW_FOOT_Y * scale,
        })),
    };
}

/**
 * The sign's outer edges this frame (drop shadow included, since the artwork is pinned to the margin), so other
 * screen furniture - the top logo on the pause screens - can keep clear of it.
 */
export function getHudBounds(): {
    top: number;
    right: number;
    bottom: number;
} {
    const layout = resolveSignLayout(
        mainCanvasSize.x,
        mainCanvasSize.y,
    );

    return {
        top: layout.assetY - layout.assetHeight / 2,
        right: layout.assetX + layout.assetWidth / 2,
        bottom: layout.assetY + layout.assetHeight / 2,
    };
}

export class HUD {
    private readonly player: Player;

    /*
     * Feedback state. Advanced by update(), which only runs while the game
     * does, so every HUD animation freezes with it on the pause screen.
     */
    private clock = 0;

    /** The score as shown: counts up to the real one rather than jumping. */
    private displayedScore = 0;
    private lastScore = 0;
    private scorePop = 0;

    private milestoneGlow = 0;
    private milestoneGlowTime = MILESTONE_GLOW_TIME;

    private lastLives = 0;
    private lostLifeIndex = -1;
    private lifeLossTimer = 0;

    private lastLevel = 1;
    private droppedFromLevel = 1;
    private badgeDropTimer = 0;

    constructor(player: Player) {
        this.player = player;
    }

    /** Called at the start of every run, so nothing animates over from the last. */
    reset(): void {
        this.displayedScore = 0;
        this.lastScore = 0;
        this.scorePop = 0;
        this.milestoneGlow = 0;
        this.lastLives = this.player.lives;
        this.lostLifeIndex = -1;
        this.lifeLossTimer = 0;
        this.lastLevel = 1;
        this.badgeDropTimer = 0;
    }

    /**
     * Notices what changed since the last frame - score, lives, multiplier
     * level - and starts the matching feedback. Reads gameplay, never writes.
     */
    update(
        dt: number,
        score: number,
        multiplier: MultiplierState,
    ): void {
        this.clock += dt;

        /*
         * Counts up quickly - a coin line ticks up visibly instead of the
         * number teleporting - but never lags more than a moment behind.
         */
        if (score < this.displayedScore) {
            this.displayedScore = score;
        } else if (score > this.displayedScore) {
            this.displayedScore = Math.min(
                score,
                this.displayedScore +
                    Math.max(dt * 20, (score - this.displayedScore) * dt * 12),
            );
        }

        /* A bigger gain - coins under a multiplier - pops harder. */
        const gained = score - this.lastScore;

        if (gained > 0) {
            this.scorePop = Math.max(
                this.scorePop,
                Math.min(1, 0.15 + gained * 0.08),
            );
        }

        this.lastScore = score;

        this.scorePop = Math.max(0, this.scorePop - dt / 0.3);

        this.milestoneGlow = Math.max(
            0,
            this.milestoneGlow - dt / this.milestoneGlowTime,
        );

        const lives = this.player.lives;

        if (lives < this.lastLives) {
            this.lostLifeIndex = lives;
            this.lifeLossTimer = LIFE_LOSS_TIME;
        }

        this.lastLives = lives;

        this.lifeLossTimer = Math.max(0, this.lifeLossTimer - dt);

        if (multiplier.level < this.lastLevel) {
            this.droppedFromLevel = this.lastLevel;
            this.badgeDropTimer = BADGE_DROP_TIME;
        }

        this.lastLevel = multiplier.level;

        this.badgeDropTimer = Math.max(0, this.badgeDropTimer - dt);
    }

    /** A score milestone was reached: the sign glows, longer for bigger ones. */
    onMilestone(tier: number): void {
        this.milestoneGlow = 1;
        this.milestoneGlowTime = MILESTONE_GLOW_TIME + 0.15 * tier;
    }

    render(
        coins: number,
        bestScore: number,
        multiplier: MultiplierState,
    ): void {
        /*
         * One layout drives the artwork, the text and the skulls, so the sign
         * is sized and placed once per frame and nothing re-derives it.
         */
        const layout = resolveSignLayout(
            mainCanvasSize.x,
            mainCanvasSize.y,
        );

        this.renderSign(
            coins,
            bestScore,
            layout,
        );

        this.renderMultiplier(
            layout,
            multiplier,
        );
    }

    // ============================================================
    // MULTIPLIER BADGE
    // ============================================================

    /**
     * Badge and timer bar, shown only while a multiplier is actually running.
     *
     * Hiding it at 1x keeps the default screen as uncluttered as it was before
     * the coin system existed. Three moments get extra emphasis, because they
     * are the ones a player most needs to notice:
     *
     * - a Soul Flame raising the level: the badge pops with a blue glow;
     * - the timer running low: the badge and bar blink, faster near the end;
     * - the level dropping: the badge shudders, and if the streak is over it
     *   shrinks away showing the level that was lost instead of vanishing.
     */
    private renderMultiplier(
        layout: SignLayout,
        multiplier: MultiplierState,
    ): void {
        const running = multiplier.level >= 2;
        const drop = this.badgeDropTimer / BADGE_DROP_TIME;

        if (!running && drop <= 0) {
            return;
        }

        const scale = layout.scale;
        const centre = getBadgeCentre(layout);
        const width = BADGE_WIDTH * scale;
        const height = BADGE_HEIGHT * scale;

        const level = running
            ? multiplier.level
            : this.droppedFromLevel;

        /* Gone: fade and shrink the old badge out. */
        const vanish = running ? 1 : drop;

        /* A drop shudders the badge sideways, briefly. */
        const x =
            centre.x +
            Math.sin(this.clock * 60) * 3 * scale * drop;

        const y = centre.y;

        /*
         * The flame pulse inflates the badge with a little overshoot and
         * lights a blue glow behind it.
         */
        const pulse = multiplier.flamePulse;

        const grow =
            (1 + 0.3 * pulse * pulse) *
            (0.6 + 0.4 * vanish);

        if (pulse > 0) {
            drawRect(
                vec2(x, y),
                vec2(
                    width * (1.35 + 0.25 * pulse),
                    height * (1.9 + 0.4 * pulse),
                ),
                rgb(0.35, 0.65, 1.0, 0.4 * pulse),
                0,
                false,
                true,
            );
        }

        /*
         * Warning: 0 until the timer drops below MULTIPLIER_WARNING, then
         * rising to 1 as it runs out. The blink speeds up with it.
         */
        const fraction = multiplier.getTimerFraction();

        const warning = running
            ? clamp(1 - fraction / MULTIPLIER_WARNING, 0, 1)
            : 0;

        const blink =
            warning > 0
                ? 0.5 + 0.5 * Math.sin(this.clock * (8 + 10 * warning))
                : 0;

        const alert = Math.max(warning * blink, drop);

        drawRect(
            vec2(x, y),
            vec2(width * grow, height * grow),
            rgb(0.26, 0.10, 0.04, vanish),
            0,
            false,
            true,
        );

        drawRect(
            vec2(x, y),
            vec2(
                (width - 6 * scale) * grow,
                (height - 6 * scale) * grow,
            ),
            rgb(
                0.10 + pulse * 0.22 + alert * 0.30,
                0.04 + pulse * 0.10,
                0.14 - alert * 0.06,
                vanish,
            ),
            0,
            false,
            true,
        );

        const labelSize = fontSize(18, scale) * grow;

        drawTextScreen(
            `${level}x`,
            vec2(x, y + 1 * scale),
            labelSize,
            rgb(
                1,
                0.72 + pulse * 0.24 + alert * 0.2,
                0.22 + pulse * 0.5 + alert * 0.5,
                vanish,
            ),
            Math.max(1, labelSize * 0.1),
            rgb(0.10, 0.03, 0.02, vanish),
            'center',
        );

        /*
         * Timer bar. A near miss flashes it brighter for a moment - a
         * non-numeric cue, with no counter anywhere - and a low timer turns
         * it red in time with the badge.
         */
        const barWidth = width;
        const barHeight = 6 * scale;
        const barY = centre.y + height / 2 + 6 * scale;

        drawRect(
            vec2(centre.x, barY),
            vec2(barWidth, barHeight),
            rgb(0.16, 0.07, 0.04, vanish),
            0,
            false,
            true,
        );

        if (!running || fraction <= 0) {
            return;
        }

        const flash = multiplier.nearMissPulse;
        const red = warning * blink;

        drawRect(
            vec2(
                centre.x -
                    barWidth / 2 +
                    (barWidth * fraction) / 2,
                barY,
            ),
            vec2(
                barWidth * fraction,
                barHeight,
            ),
            rgb(
                0.95 + flash * 0.05,
                0.55 + flash * 0.42 - red * 0.35,
                0.14 + flash * 0.62 - red * 0.08,
            ),
            0,
            false,
            true,
        );
    }

    // ============================================================
    // WOODEN SIGN
    // ============================================================

    private renderSign(
        score: number,
        bestScore: number,
        layout: SignLayout,
    ): void {
        const {
            scale,
            panelX,
            panelY,
        } = layout;

        // ========================================================
        // BOARD
        // ========================================================
        //
        // One asset covers the shadow, both wood layers, the planks, the
        // grain and all four nails. It is drawn about the IMAGE centre, which
        // sits down-right of the panel centre by the baked drop shadow.
        //
        // The score text and the life skulls are drawn separately below so
        // they stay live.

        if (
            !drawAsset(
                AssetId.HUD_SCORE_SIGN,
                layout.assetX,
                layout.assetY,
                layout.assetWidth,
                layout.assetHeight,
            )
        ) {
            /*
             * The procedural board is centred on the PANEL, not on the image,
             * so the rows below land inside it too. It is sized from the panel
             * plus a frame allowance rather than from the artwork, so the
             * fallback is a board around the text instead of a large empty
             * plaque with the text huddled in one corner.
             */
            this.renderSignBoard(
                panelX,
                panelY,
                scale,
                (PANEL_WIDTH + 30) * scale,
                (PANEL_WIDTH + 14) * scale,
            );
        }

        this.renderSignText(
            panelX,
            panelY,
            scale,
            score,
            bestScore,
        );

        this.renderLives(
            panelX,
            panelY,
            scale,
        );
    }

    // ============================================================
    // PROCEDURAL BOARD
    // ============================================================

    private renderSignBoard(
        x: number,
        y: number,
        scale: number,
        signWidth: number,
        innerWidth: number,
    ): void {
        // ========================================================
        // SHADOW
        // ========================================================

        drawRect(
            vec2(
                x + 5 * scale,
                y + 5 * scale,
            ),
            vec2(
                signWidth,
                104 * scale,
            ),
            rgb(
                0.015,
                0.008,
                0.01,
                0.65,
            ),
            0,
            false,
            true,
        );

        // ========================================================
        // OUTER WOOD
        // ========================================================

        drawRect(
            vec2(x, y),
            vec2(
                signWidth,
                104 * scale,
            ),
            rgb(
                0.28,
                0.11,
                0.045,
            ),
            0,
            false,
            true,
        );

        // ========================================================
        // INNER WOOD
        // ========================================================

        drawRect(
            vec2(x, y),
            vec2(
                innerWidth,
                88 * scale,
            ),
            rgb(
                0.42,
                0.19,
                0.065,
            ),
            0,
            false,
            true,
        );

        // ========================================================
        // TOP PLANK
        // ========================================================

        drawRect(
            vec2(
                x,
                y - 42 * scale,
            ),
            vec2(
                innerWidth,
                7 * scale,
            ),
            rgb(
                0.25,
                0.095,
                0.035,
            ),
            0,
            false,
            true,
        );

        // ========================================================
        // BOTTOM PLANK
        // ========================================================

        drawRect(
            vec2(
                x,
                y + 42 * scale,
            ),
            vec2(
                innerWidth,
                7 * scale,
            ),
            rgb(
                0.22,
                0.075,
                0.028,
            ),
            0,
            false,
            true,
        );

        // ========================================================
        // WOOD GRAIN
        // ========================================================

        const grain = rgb(
            0.20,
            0.075,
            0.025,
            0.65,
        );

        drawRect(
            vec2(
                x - 88 * scale,
                y - 17 * scale,
            ),
            vec2(
                62 * scale,
                3 * scale,
            ),
            grain,
            -0.05,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 82 * scale,
                y - 10 * scale,
            ),
            vec2(
                62 * scale,
                3 * scale,
            ),
            grain,
            0.04,
            false,
            true,
        );

        drawRect(
            vec2(
                x - 60 * scale,
                y + 18 * scale,
            ),
            vec2(
                48 * scale,
                3 * scale,
            ),
            grain,
            -0.04,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 62 * scale,
                y + 22 * scale,
            ),
            vec2(
                52 * scale,
                3 * scale,
            ),
            grain,
            0.05,
            false,
            true,
        );

        // ========================================================
        // NAILS
        // ========================================================

        this.renderNail(
            x - 125 * scale,
            y - 39 * scale,
            scale,
        );

        this.renderNail(
            x + 125 * scale,
            y - 39 * scale,
            scale,
        );

        this.renderNail(
            x - 125 * scale,
            y + 39 * scale,
            scale,
        );

        this.renderNail(
            x + 125 * scale,
            y + 39 * scale,
            scale,
        );
    }

    // ============================================================
    // TEXT
    // ============================================================
    //
    // Always drawn with drawTextScreen, in every render mode. These are live
    // values, not artwork, so there is no asset for them.

    private renderSignText(
        x: number,
        y: number,
        scale: number,
        score: number,
        bestScore: number,
    ): void {
        // ========================================================
        // COINS LABEL + GLYPH
        // ========================================================
        //
        // The glyph and the label are centred as ONE group on the panel
        // centre. Previously the label sat at +9 and the glyph at -34, which
        // read as off-centre because those two offsets were tuned
        // independently. Measuring the label is what lets the pair be centred
        // for any label width or font size.

        const labelY = y + ROW_LABEL_Y * scale;

        const labelSize = fontSize(ROW_LABEL_SIZE, scale);

        const labelWidth = measureHudText('GOLD', labelSize);

        const iconSize = COIN_ICON_SIZE * scale;
        const iconGap = COIN_ICON_GAP * scale;

        const groupLeft =
            x - (iconSize + iconGap + labelWidth) / 2;

        const iconX = groupLeft + iconSize / 2;

        const labelX =
            groupLeft +
            iconSize +
            iconGap +
            labelWidth / 2;

        /*
         * hud-coin-icon.png is not part of the artist package, so this draw
         * declines and the procedural glyph below stands in for it.
         */
        if (
            !drawAsset(
                AssetId.HUD_COIN_ICON,
                iconX,
                labelY,
                iconSize,
                iconSize,
            )
        ) {
            drawRect(
                vec2(iconX, labelY),
                vec2(iconSize, iconSize),
                rgb(0.35, 0.20, 0.03),
                0,
                false,
                true,
            );

            drawRect(
                vec2(iconX, labelY),
                vec2(iconSize * 0.62, iconSize * 0.62),
                rgb(0.98, 0.76, 0.18),
                0,
                false,
                true,
            );
        }

        drawTextScreen(
            'GOLD',
            vec2(labelX, labelY),
            labelSize,
            rgb(
                0.95,
                0.70,
                0.30,
            ),
            0,
            undefined,
            'center',
        );

        // ========================================================
        // SCORE
        // ========================================================

        /*
         * A milestone lights the panel from behind the numbers; a gain pops
         * the number itself, harder for bigger gains. Both settle quickly so
         * the score is never hard to read.
         */
        const glow = this.milestoneGlow;

        if (glow > 0) {
            drawRect(
                vec2(x, y),
                vec2(PANEL_WIDTH * scale, PANEL_HEIGHT * scale),
                rgb(1.0, 0.62, 0.16, 0.28 * glow),
                0,
                false,
                true,
            );
        }

        const pop = this.scorePop;

        const scoreSize =
            fontSize(ROW_SCORE_SIZE, scale) *
            (1 + 0.2 * pop + 0.18 * glow);

        drawTextScreen(
            `${Math.round(Math.min(score, this.displayedScore))}`,
            vec2(
                x,
                y + ROW_SCORE_Y * scale,
            ),
            scoreSize,
            rgb(
                1,
                0.90 + 0.08 * pop,
                0.60 + 0.3 * pop - 0.25 * glow,
            ),
            Math.max(1, scoreSize * 0.1),
            TEXT_OUTLINE,
            'center',
        );

        // ========================================================
        // BEST SCORE
        // ========================================================
        //
        // Shares the foot row with the life skulls, which renderLives draws
        // on the right. The panel is 225 wide and only 46 tall, so the two
        // sit side by side rather than stacking into the frame.

        if (bestScore > 0) {
            drawTextScreen(
                `BEST ${bestScore}`,
                vec2(
                    x + FOOT_BEST_X * scale,
                    y + ROW_FOOT_Y * scale,
                ),
                fontSize(ROW_BEST_SIZE, scale),
                rgb(
                    0.82,
                    0.65,
                    0.40,
                ),
                0,
                undefined,
                'center',
            );
        }
    }

    // ============================================================
    // SKULL LIVES
    // ============================================================

    private renderLives(
        x: number,
        y: number,
        scale: number,
    ): void {
        const lives = Math.max(
            0,
            Math.min(
                3,
                this.player.lives,
            ),
        );

        /*
         * The row used to sit at +39 with 12-unit skulls, which put it at
         * +33..+45 - straight through the bottom of the frame, since the
         * artwork's interior stops at +23. It now shares the foot row with
         * BEST, sitting in the right half of the panel at +12.5..+21.5.
         *
         * Three skulls at this spacing span 26 units, centred on FOOT_SKULL_X.
         */
        const skullY = y + ROW_FOOT_Y * scale;

        const skullCentreX = x + FOOT_SKULL_X * scale;

        /*
         * The procedural skull is drawn 12 units tall around its own anchor,
         * so it is given a reduced scale to match SKULL_SIZE and nudged up by
         * the 1 unit its jaw hangs below that anchor.
         */
        const proceduralScale =
            (scale * SKULL_SIZE) / 12;

        /*
         * Losing a life: the skull that went out swells, flashes red and
         * settles to spent while the row shudders. On the last life, the one
         * skull left pulses with a red glow so it is impossible to miss.
         */
        const loss = this.lifeLossTimer / LIFE_LOSS_TIME;

        const shudder =
            Math.sin(this.clock * 55) * 2.5 * scale * loss;

        const lastLifePulse =
            lives === 1 && loss <= 0
                ? 0.5 + 0.5 * Math.sin(this.clock * 5)
                : 0;

        for (let i = 0; i < 3; i++) {
            const active = i < lives;
            const isLost = loss > 0 && i === this.lostLifeIndex;

            const skullX =
                skullCentreX +
                (i - 1) * SKULL_SPACING * scale +
                shudder;

            let size = 1;
            let glowAlpha = 0;

            if (isLost) {
                size = 1 + 0.7 * loss * loss;
                glowAlpha = 0.65 * loss;
            } else if (active && lastLifePulse > 0) {
                size = 1 + 0.1 * lastLifePulse;
                glowAlpha = 0.35 * lastLifePulse;
            }

            if (glowAlpha > 0) {
                drawRect(
                    vec2(skullX, skullY),
                    vec2(
                        SKULL_SIZE * scale * size * 1.7,
                        SKULL_SIZE * scale * size * 1.7,
                    ),
                    rgb(0.92, 0.22, 0.18, glowAlpha),
                    0,
                    false,
                    true,
                );
            }

            /*
             * Active and spent are two separate assets rather than one
             * tinted asset, so the artist controls both palettes. The lost
             * skull shows active for the first moments of its animation, so
             * the player sees which one went.
             */
            const showActive = active || (isLost && loss > 0.6);

            if (
                drawAsset(
                    showActive
                        ? AssetId.HUD_LIFE_SKULL_ACTIVE
                        : AssetId.HUD_LIFE_SKULL_SPENT,
                    skullX,
                    skullY,
                    SKULL_SIZE * scale * size,
                    SKULL_SIZE * scale * size,
                )
            ) {
                continue;
            }

            this.renderSkull(
                skullX,
                skullY - proceduralScale * size,
                proceduralScale * size,
                showActive,
            );
        }
    }

    // ============================================================
    // SKULL
    // ============================================================

    private renderSkull(
        x: number,
        y: number,
        scale: number,
        active: boolean,
    ): void {
        const skullColor = active
            ? rgb(
                0.88,
                0.84,
                0.90,
            )
            : rgb(
                0.17,
                0.12,
                0.20,
            );

        const dark = rgb(
            0.025,
            0.015,
            0.035,
        );

        // Head

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                12 * scale,
                10 * scale,
            ),
            skullColor,
            0,
            false,
            true,
        );

        // Jaw

        drawRect(
            vec2(
                x,
                y + 5 * scale,
            ),
            vec2(
                8 * scale,
                4 * scale,
            ),
            skullColor,
            0,
            false,
            true,
        );

        // Left eye

        drawRect(
            vec2(
                x - 3 * scale,
                y - 1 * scale,
            ),
            vec2(
                3 * scale,
                3 * scale,
            ),
            dark,
            0,
            false,
            true,
        );

        // Right eye

        drawRect(
            vec2(
                x + 3 * scale,
                y - 1 * scale,
            ),
            vec2(
                3 * scale,
                3 * scale,
            ),
            dark,
            0,
            false,
            true,
        );

        // Nose

        drawRect(
            vec2(
                x,
                y + 2 * scale,
            ),
            vec2(
                2 * scale,
                2 * scale,
            ),
            dark,
            0,
            false,
            true,
        );
    }

    // ============================================================
    // NAIL
    // ============================================================

    private renderNail(
        x: number,
        y: number,
        scale: number,
    ): void {
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                7 * scale,
                7 * scale,
            ),
            rgb(
                0.08,
                0.07,
                0.065,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                3 * scale,
                3 * scale,
            ),
            rgb(
                0.32,
                0.30,
                0.27,
            ),
            0,
            false,
            true,
        );
    }
}
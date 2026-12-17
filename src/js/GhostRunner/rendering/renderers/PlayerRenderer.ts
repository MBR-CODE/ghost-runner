// RENDERING LAYER
// Draws the player; reads Player's state but never mutates gameplay data.
// Collision, scoring, and game-state logic belong elsewhere.

import {
    drawRect,
    mainContext,
    rgb,
    time,
    vec2,
} from 'littlejsengine';

import type { Player } from '../../entities/Player';

import { AssetId } from '../assets/AssetId';
import { drawAsset } from '../assets/AssetRenderer';
import {
    withRotationAround,
    withScaleAround,
    withStretchAround,
} from './RenderTransform';
import type { PlayerStretch } from '../vfx/GameVfx';

import {
    clamp,
    getGameplayScale,
    getPlayerBaseY,
    INVINCIBLE_BLINK_HZ,
} from '../../core/Constants';

import { mainCanvasSize } from 'littlejsengine';

const NO_STRETCH: PlayerStretch = { x: 1, y: 1 };

/**
 * Squash and stretch pivot, below the anchor at the design size: near the
 * hem, so a landing squash keeps the ghost on the ground.
 */
const STRETCH_PIVOT_OFFSET = 30;

/**
 * The artwork carries a plum outline that reaches this far (design pixels)
 * past the old silhouette, so its destination rectangle grows by it on every
 * side. The ghost's own position and size do not change.
 */
const ART_OUTLINE = 3;

/** Seconds for one bob of the running ghost, and how far it moves, in pixels. */
const RUN_BOB_PERIOD = 0.32;
const RUN_BOB_HEIGHT = 2.2;

/**
 * Radians of lean per lane of distance still to travel, and the most the ghost
 * ever leans. It tilts into a lane change and straightens as it arrives.
 */
const LEAN_PER_LANE = 0.1;
const MAX_LEAN = 0.2;

/** Ground shadow, at the design size, for the upright and sliding poses. */
const SHADOW_UPRIGHT_WIDTH = 54;
const SHADOW_SLIDING_WIDTH = 84;
const SHADOW_HEIGHT = 11;

/** How far below the anchor the ground sits when upright, and when sliding. */
const GROUND_OFFSET_UPRIGHT = 61;
const GROUND_OFFSET_SLIDING = 90;

/** Soft glow behind the ghost. */
const AURA_RADIUS = 78;

export class PlayerRenderer {
    private readonly player: Player;

    constructor(player: Player) {
        this.player = player;
    }

    private getScreenPosition(): {
        x: number;
        y: number;
    } {
        return this.player.getScreenPosition();
    }

    /*
     * Body size for the upright ghost.
     *
     * Shared by the asset path and the procedural path so the two can never
     * drift apart. Jumping only shrinks the same design.
     */
    private getGhostBodySize(
        jumping: boolean,
    ): {
        width: number;
        height: number;
    } {
        return {
            width: jumping ? 66 : 74,
            height: jumping ? 72 : 82,
        };
    }

    /**
     * @param stretch brief squash and stretch from the effects layer; drawing
     *                only, the hitbox is unaffected.
     */
    render(stretch: PlayerStretch = NO_STRETCH): void {
        /*
         * Blink while invincible.
         *
         * Driven by the player's own invincibility timer rather than
         * wall-clock time, so the blink freezes with the rest of the game
         * while paused instead of continuing to flicker on a frozen screen.
         *
         * This stays procedural in every render mode - it is a visibility
         * rule, not artwork.
         */
        if (this.player.isInvincible()) {
            const blinkPhase = Math.floor(
                this.player.getInvincibleElapsed() *
                    INVINCIBLE_BLINK_HZ,
            );

            if (blinkPhase % 2 === 0) {
                return;
            }
        }

        const position =
            this.getScreenPosition();

        const scale = getGameplayScale(mainCanvasSize.x);

        const sliding = this.player.verticalState === 'low';

        /*
         * The shadow stays on the ground while the ghost leaves it, shrinking
         * and fading with height - what makes a jump read as a jump.
         */
        this.drawGroundShadow(position.x, scale, sliding);

        /*
         * Small life, all drawing-only: the running ghost bobs, and it leans
         * into a lane change, straightening as it arrives. Neither moves the
         * hitbox.
         */
        const bob =
            this.player.verticalState === 'normal'
                ? Math.sin((time / RUN_BOB_PERIOD) * Math.PI * 2) *
                  RUN_BOB_HEIGHT
                : 0;

        const lean = clamp(
            (this.player.targetLane - 1 - this.player.x) *
                LEAN_PER_LANE,
            -MAX_LEAN,
            MAX_LEAN,
        );

        /*
         * The ghost is drawn at its design size and scaled once here, so it
         * keeps the same proportion of a lane on every viewport.
         */
        withScaleAround(
            position.x,
            position.y,
            scale,
            () =>
                withRotationAround(
                    position.x,
                    position.y + STRETCH_PIVOT_OFFSET,
                    lean,
                    () =>
                        withStretchAround(
                            position.x,
                            position.y + STRETCH_PIVOT_OFFSET,
                            stretch.x,
                            stretch.y,
                            () => {
                                this.drawAura(position.x, position.y);

                                this.drawPlayer({
                                    x: position.x,
                                    y: position.y + bob,
                                });
                            },
                        ),
                ),
        );
    }

    /**
     * Soft contact shadow on the ground under the ghost.
     *
     * Drawn in canvas pixels, outside the ghost's own transforms, so it neither
     * follows the jump nor the bob.
     */
    private drawGroundShadow(
        x: number,
        scale: number,
        sliding: boolean,
    ): void {
        const context = mainContext;

        if (!context) {
            return;
        }

        const lift = clamp(this.player.y, 0, 1);

        const width =
            (sliding ? SHADOW_SLIDING_WIDTH : SHADOW_UPRIGHT_WIDTH) *
            scale *
            (1 - 0.4 * lift);

        const height = SHADOW_HEIGHT * scale * (1 - 0.4 * lift);

        const y =
            getPlayerBaseY(mainCanvasSize.y) +
            (sliding ? GROUND_OFFSET_SLIDING : GROUND_OFFSET_UPRIGHT) *
                scale;

        const alpha = 0.5 * (1 - 0.55 * lift);

        context.save();

        context.translate(x, y);
        context.scale(1, height / width);

        const gradient = context.createRadialGradient(
            0, 0, 0, 0, 0, width / 2,
        );

        gradient.addColorStop(0, `rgba(12, 3, 22, ${alpha})`);
        gradient.addColorStop(0.65, `rgba(12, 3, 22, ${alpha * 0.55})`);
        gradient.addColorStop(1, 'rgba(12, 3, 22, 0)');

        context.fillStyle = gradient;

        context.beginPath();
        context.arc(0, 0, width / 2, 0, Math.PI * 2);
        context.fill();

        context.restore();
    }

    /** A faint lavender glow, so the ghost lifts off the dark track. */
    private drawAura(x: number, y: number): void {
        const context = mainContext;

        if (!context) {
            return;
        }

        const pulse =
            0.85 + 0.15 * Math.sin((time / 1.4) * Math.PI * 2);

        const gradient = context.createRadialGradient(
            x, y + 8, 4, x, y + 8, AURA_RADIUS,
        );

        gradient.addColorStop(0, `rgba(190, 150, 255, ${0.2 * pulse})`);
        gradient.addColorStop(0.6, `rgba(168, 242, 31, ${0.05 * pulse})`);
        gradient.addColorStop(1, 'rgba(190, 150, 255, 0)');

        context.save();

        context.fillStyle = gradient;

        context.beginPath();
        context.arc(x, y + 8, AURA_RADIUS, 0, Math.PI * 2);
        context.fill();

        context.restore();
    }

    private drawPlayer(
        position: { x: number; y: number },
    ): void {
        if (
            this.player.verticalState !==
            'low'
        ) {
            const jumping =
                this.player.verticalState ===
                'high';

            if (
                !this.drawUprightAsset(
                    position.x,
                    position.y,
                    jumping,
                )
            ) {
                this.renderGhost(
                    position.x,
                    position.y,
                    jumping,
                );
            }

            return;
        }

        if (
            !this.drawSlidingAsset(
                position.x,
                position.y,
            )
        ) {
            this.renderSlidingGhost(
                position.x,
                position.y,
            );
        }
    }

    /*
     * ============================================================
     * ASSET PATH
     * ============================================================
     *
     * The destination rectangles below are the full drawn extent of the
     * procedural ghost - arms, tail and shadow included - not the body
     * rectangle and not the collision box. They are derived from the same
     * constants renderGhost/renderSlidingGhost use, so artwork lands exactly
     * where the procedural drawing sat.
     *
     * The collision box is unaffected by any of this: Player.getHitbox() is
     * independent and deliberately smaller.
     */

    private drawUprightAsset(
        x: number,
        y: number,
        jumping: boolean,
    ): boolean {
        const { width, height } =
            this.getGhostBodySize(jumping);

        /*
         * Horizontal extent: the hands reach width * 0.72 either side,
         * and each hand is 15 wide.
         */
        const artWidth =
            width * 1.44 + 15 + ART_OUTLINE * 2;

        /*
         * Vertical extent: the hood top sits 40px above the anchor and the
         * tail bottom sits height * 0.61 + 16 below it.
         */
        const artTop = -40;

        const artBottom =
            height * 0.61 + 16;

        return drawAsset(
            AssetId.PLAYER_GHOST_RUN,
            x,
            y + (artTop + artBottom) / 2,
            artWidth,
            artBottom - artTop + ART_OUTLINE * 2,
        );
    }

    private drawSlidingAsset(
        x: number,
        y: number,
    ): boolean {
        /*
         * Trailing arms reach 61px either side; the pose spans 22.5px above
         * the anchor to 49.5px below it.
         */
        return drawAsset(
            AssetId.PLAYER_GHOST_SLIDE,
            x,
            y + 13.5,
            122 + ART_OUTLINE * 2,
            72 + ART_OUTLINE * 2,
        );
    }

    /*
     * ============================================================
     * NORMAL GHOST
     * ============================================================
     */

    private renderGhost(
        x: number,
        y: number,
        jumping: boolean,
    ): void {
        const { width, height } =
            this.getGhostBodySize(jumping);

        /*
         * Soft shadow underneath the ghost.
         */
        drawRect(
            vec2(
                x,
                y + 54,
            ),
            vec2(
                width * 0.62,
                9,
            ),
            rgb(
                0.03,
                0.015,
                0.06,
                0.45,
            ),
            0,
            false,
            true,
        );

        /*
         * Ghost body.
         */
        drawRect(
            vec2(
                x,
                y + 15,
            ),
            vec2(
                width,
                height,
            ),
            rgb(
                0.90,
                0.91,
                0.98,
            ),
            0,
            false,
            true,
        );

        /*
         * Slightly brighter face.
         */
        drawRect(
            vec2(
                x,
                y - 13,
            ),
            vec2(
                width * 0.84,
                height * 0.62,
            ),
            rgb(
                0.98,
                0.98,
                1.0,
            ),
            0,
            false,
            true,
        );

        /*
         * Ghost hood / forehead.
         */
        drawRect(
            vec2(
                x,
                y - 32,
            ),
            vec2(
                width * 0.58,
                16,
            ),
            rgb(
                1.0,
                1.0,
                1.0,
            ),
            0,
            false,
            true,
        );

        /*
         * ========================================================
         * EYES
         * ========================================================
         */

        /*
         * Left eye socket.
         */
        drawRect(
            vec2(
                x - width * 0.20,
                y - 16,
            ),
            vec2(
                13,
                19,
            ),
            rgb(
                0.06,
                0.025,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Right eye socket.
         */
        drawRect(
            vec2(
                x + width * 0.20,
                y - 16,
            ),
            vec2(
                13,
                19,
            ),
            rgb(
                0.06,
                0.025,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Tiny glowing pupils.
         */
        drawRect(
            vec2(
                x - width * 0.20,
                y - 18,
            ),
            vec2(
                4,
                6,
            ),
            rgb(
                0.72,
                0.58,
                1.0,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + width * 0.20,
                y - 18,
            ),
            vec2(
                4,
                6,
            ),
            rgb(
                0.72,
                0.58,
                1.0,
            ),
            0,
            false,
            true,
        );

        /*
         * ========================================================
         * MOUTH
         * ========================================================
         */

        drawRect(
            vec2(
                x,
                y + 4,
            ),
            vec2(
                width * 0.25,
                15,
            ),
            rgb(
                0.075,
                0.025,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Small tongue / inner mouth.
         */
        drawRect(
            vec2(
                x,
                y + 8,
            ),
            vec2(
                width * 0.12,
                5,
            ),
            rgb(
                0.38,
                0.10,
                0.30,
            ),
            0,
            false,
            true,
        );

        /*
         * ========================================================
         * ARMS
         * ========================================================
         */

        /*
         * Left floating arm.
         */
        drawRect(
            vec2(
                x - width * 0.56,
                y + 10,
            ),
            vec2(
                width * 0.34,
                19,
            ),
            rgb(
                0.84,
                0.85,
                0.94,
            ),
            0,
            false,
            true,
        );

        /*
         * Left hand.
         */
        drawRect(
            vec2(
                x - width * 0.72,
                y + 4,
            ),
            vec2(
                15,
                17,
            ),
            rgb(
                0.96,
                0.96,
                1.0,
            ),
            0,
            false,
            true,
        );

        /*
         * Right floating arm.
         */
        drawRect(
            vec2(
                x + width * 0.56,
                y + 10,
            ),
            vec2(
                width * 0.34,
                19,
            ),
            rgb(
                0.84,
                0.85,
                0.94,
            ),
            0,
            false,
            true,
        );

        /*
         * Right hand.
         */
        drawRect(
            vec2(
                x + width * 0.72,
                y + 4,
            ),
            vec2(
                15,
                17,
            ),
            rgb(
                0.96,
                0.96,
                1.0,
            ),
            0,
            false,
            true,
        );

        /*
         * ========================================================
         * GHOST TAIL
         * ========================================================
         */

        /*
         * Left tail bump.
         */
        drawRect(
            vec2(
                x - width * 0.31,
                y + height * 0.57,
            ),
            vec2(
                width * 0.34,
                27,
            ),
            rgb(
                0.84,
                0.85,
                0.94,
            ),
            0,
            false,
            true,
        );

        /*
         * Center tail bump.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.61,
            ),
            vec2(
                width * 0.36,
                32,
            ),
            rgb(
                0.90,
                0.91,
                0.98,
            ),
            0,
            false,
            true,
        );

        /*
         * Right tail bump.
         */
        drawRect(
            vec2(
                x + width * 0.31,
                y + height * 0.57,
            ),
            vec2(
                width * 0.34,
                27,
            ),
            rgb(
                0.84,
                0.85,
                0.94,
            ),
            0,
            false,
            true,
        );

        /*
         * Purple ghostly underside.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.70,
            ),
            vec2(
                width * 0.62,
                8,
            ),
            rgb(
                0.55,
                0.42,
                0.78,
                0.65,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * SLIDING GHOST
     * ============================================================
     */

    private renderSlidingGhost(
        x: number,
        y: number,
    ): void {
        const width = 86;

        /*
         * Shadow.
         */
        drawRect(
            vec2(
                x,
                y + 30,
            ),
            vec2(
                width * 0.72,
                8,
            ),
            rgb(
                0.03,
                0.015,
                0.06,
                0.45,
            ),
            0,
            false,
            true,
        );

        /*
         * Flattened ghost body.
         */
        drawRect(
            vec2(
                x,
                y + 13,
            ),
            vec2(
                width,
                40,
            ),
            rgb(
                0.88,
                0.89,
                0.96,
            ),
            0,
            false,
            true,
        );

        /*
         * Face.
         */
        drawRect(
            vec2(
                x + 9,
                y - 3,
            ),
            vec2(
                57,
                39,
            ),
            rgb(
                0.98,
                0.98,
                1.0,
            ),
            0,
            false,
            true,
        );

        /*
         * Left eye.
         */
        drawRect(
            vec2(
                x - 7,
                y - 6,
            ),
            vec2(
                9,
                13,
            ),
            rgb(
                0.06,
                0.025,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Right eye.
         */
        drawRect(
            vec2(
                x + 14,
                y - 6,
            ),
            vec2(
                9,
                13,
            ),
            rgb(
                0.06,
                0.025,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Mouth.
         */
        drawRect(
            vec2(
                x + 4,
                y + 6,
            ),
            vec2(
                20,
                9,
            ),
            rgb(
                0.07,
                0.025,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Arms trailing backward.
         */
        drawRect(
            vec2(
                x - 50,
                y + 13,
            ),
            vec2(
                22,
                15,
            ),
            rgb(
                0.82,
                0.83,
                0.92,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 50,
                y + 13,
            ),
            vec2(
                22,
                15,
            ),
            rgb(
                0.82,
                0.83,
                0.92,
            ),
            0,
            false,
            true,
        );

        /*
         * Three tail wisps.
         */
        drawRect(
            vec2(
                x - 29,
                y + 34,
            ),
            vec2(
                25,
                17,
            ),
            rgb(
                0.82,
                0.83,
                0.92,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y + 39,
            ),
            vec2(
                27,
                21,
            ),
            rgb(
                0.89,
                0.90,
                0.97,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 29,
                y + 34,
            ),
            vec2(
                25,
                17,
            ),
            rgb(
                0.82,
                0.83,
                0.92,
            ),
            0,
            false,
            true,
        );

        /*
         * Purple ghostly underside.
         */
        drawRect(
            vec2(
                x,
                y + 46,
            ),
            vec2(
                52,
                6,
            ),
            rgb(
                0.55,
                0.42,
                0.78,
                0.65,
            ),
            0,
            false,
            true,
        );
    }
}
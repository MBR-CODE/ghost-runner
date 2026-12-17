// RENDERING LAYER
// Draws obstacles; reads Obstacle's state but never mutates gameplay data.
// Collision, scoring, and game-state logic belong elsewhere.

import {
    drawRect,
    rgb,
    vec2,
} from 'littlejsengine';

import { Obstacle } from '../../entities/Obstacle';

import { AssetId } from '../assets/AssetId';
import { drawAsset, getAssetAspect } from '../assets/AssetRenderer';
import { drawObstacleCue } from './ObstacleCue';
import { withScaleAround } from './RenderTransform';

/**
 * The looks of each obstacle type, indexed by Obstacle.variant.
 *
 * Every look in a list clears the same way, so only the picture changes - a
 * jump is always a low hurdle on the ground, a slide is always a bar overhead
 * with a gap beneath, and a dodge is always a solid block.
 */
/**
 * The box each type's artwork is fitted into, as multiples of the obstacle's
 * own drawing size (82x82 block, 110x42 jump, 110x38 slide). Artwork keeps its
 * proportions inside it; see drawFitted. The ground line is the same for all.
 */
const BLOCK_BOX = { width: 1.12, height: 1.17 };
const JUMP_BOX = { width: 1.36, height: 1.52 };
const SLIDE_BOX = { width: 1.22, height: 2.74 };

const BLOCK_ASSETS = [
    AssetId.OBSTACLE_BLOCK_CRATE,
    AssetId.OBSTACLE_BLOCK_BARRELS,
    AssetId.OBSTACLE_BLOCK_TOMBSTONE,
    AssetId.OBSTACLE_BLOCK_COFFIN,
] as const;

const JUMP_ASSETS = [
    AssetId.OBSTACLE_JUMP_HURDLE,
    AssetId.OBSTACLE_JUMP_BONES,
    AssetId.OBSTACLE_JUMP_PUMPKINS,
    AssetId.OBSTACLE_JUMP_GRAVES,
] as const;

const SLIDE_ASSETS = [
    AssetId.OBSTACLE_SLIDE_GATE,
    AssetId.OBSTACLE_SLIDE_STALL,
    AssetId.OBSTACLE_SLIDE_BATS,
] as const;

export class ObstacleRenderer {
    render(obstacle: Obstacle): void {
        const position =
            obstacle.getScreenPosition();

        /*
         * Everything below draws at the nominal design size; the responsive
         * gameplay scale is applied once, as a transform around the
         * obstacle's own anchor. On a narrow viewport this is what keeps a
         * 110px-wide barrier from spilling into the neighbouring lane.
         */
        withScaleAround(
            position.x,
            position.y,
            obstacle.getRenderScale(),
            () => this.drawObstacle(obstacle, position),
        );
    }

    private drawObstacle(
        obstacle: Obstacle,
        position: { x: number; y: number },
    ): void {
        const size =
            obstacle.getSize();

        /*
         * size.x / size.y come from the obstacle's VISUAL spec, which is now
         * separate from its collision spec. The artwork deliberately overflows
         * the collision box - posts, legs, wheels and shadows all sit outside
         * it - and that is fine, because nothing here feeds back into
         * gameplay. Resizing or replacing artwork cannot move a hitbox.
         */
        switch (obstacle.type) {
            case 'block':
                if (
                    !this.drawBlockAsset(
                        obstacle.variant,
                        position.x,
                        position.y,
                        size.x,
                        size.y,
                    )
                ) {
                    this.renderBlock(
                        position.x,
                        position.y,
                        size.x,
                        size.y,
                    );
                }
                break;

            case 'high':
                if (
                    !this.drawHighAsset(
                        obstacle.variant,
                        position.x,
                        position.y,
                        size.x,
                        size.y,
                    )
                ) {
                    this.renderHighObstacle(
                        position.x,
                        position.y,
                        size.x,
                        size.y,
                    );
                }
                break;

            case 'low':
                if (
                    !this.drawLowAsset(
                        obstacle.variant,
                        position.x,
                        position.y,
                        size.x,
                        size.y,
                    )
                ) {
                    this.renderLowObstacle(
                        position.x,
                        position.y,
                        size.x,
                        size.y,
                    );
                }
                break;
        }

        /*
         * The action icon is drawn over the artwork and the procedural
         * fallback alike, so the move is readable in every render mode.
         */
        drawObstacleCue(
            obstacle.type,
            position.x,
            position.y,
        );
    }

    /*
     * ============================================================
     * ASSET PATH
     * ============================================================
     *
     * Destination rectangles match the full drawn extent of each procedural
     * obstacle, computed from the same multipliers those functions use.
     */

    /**
     * Fits artwork into a box without ever stretching it: the largest size
     * that keeps its own proportions and stays inside `maxWidth` x
     * `maxHeight`, standing on `bottomY`.
     *
     * Every look of a type shares the box, so they read as the same size class
     * - a tall coffin is narrower than a crate, but both are as tall as a
     * block - while keeping the shape the artist drew.
     */
    private drawFitted(
        id: AssetId,
        x: number,
        bottomY: number,
        maxWidth: number,
        maxHeight: number,
    ): boolean {
        const aspect = getAssetAspect(id);

        if (aspect === null) {
            return false;
        }

        let width = maxWidth;
        let height = width / aspect;

        if (height > maxHeight) {
            height = maxHeight;
            width = height * aspect;
        }

        return drawAsset(id, x, bottomY - height / 2, width, height);
    }

    /**
     * Dodge: a solid block. Stands a little below the collision box's bottom
     * edge, as if nearer the camera.
     */
    private drawBlockAsset(
        variant: number,
        x: number,
        y: number,
        width: number,
        height: number,
    ): boolean {
        return this.drawFitted(
            BLOCK_ASSETS[variant % BLOCK_ASSETS.length],
            x,
            y + height * 0.54,
            width * BLOCK_BOX.width,
            height * BLOCK_BOX.height,
        );
    }

    /**
     * Jump: a low, wide hurdle standing on the ground line, nothing above it.
     */
    private drawHighAsset(
        variant: number,
        x: number,
        y: number,
        width: number,
        height: number,
    ): boolean {
        return this.drawFitted(
            JUMP_ASSETS[variant % JUMP_ASSETS.length],
            x,
            y + height * 0.64,
            width * JUMP_BOX.width,
            height * JUMP_BOX.height,
        );
    }

    /**
     * Slide: a bar overhead with a clear gap beneath. The obstacle's anchor is
     * the bar, so the posts reach about 80px below it, to the ground.
     */
    private drawLowAsset(
        variant: number,
        x: number,
        y: number,
        width: number,
        height: number,
    ): boolean {
        return this.drawFitted(
            SLIDE_ASSETS[variant % SLIDE_ASSETS.length],
            x,
            y + height * 2.1,
            width * SLIDE_BOX.width,
            height * SLIDE_BOX.height,
        );
    }

    /*
     * ============================================================
     * BLOCK
     * SPOOKY WOODEN CRATE
     * ============================================================
     */

    private renderBlock(
        x: number,
        y: number,
        width: number,
        height: number,
    ): void {
        /*
         * Ground shadow.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.53,
            ),
            vec2(
                width * 0.90,
                9,
            ),
            rgb(
                0.025,
                0.012,
                0.035,
                0.55,
            ),
            0,
            false,
            true,
        );

        /*
         * Main crate body.
         */
        drawRect(
            vec2(x, y),
            vec2(width, height),
            rgb(
                0.29,
                0.12,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Inner wooden face.
         */
        drawRect(
            vec2(
                x,
                y + 1,
            ),
            vec2(
                width * 0.84,
                height * 0.84,
            ),
            rgb(
                0.39,
                0.18,
                0.065,
            ),
            0,
            false,
            true,
        );

        /*
         * Top wooden plank.
         */
        drawRect(
            vec2(
                x,
                y - height * 0.38,
            ),
            vec2(
                width * 0.92,
                height * 0.13,
            ),
            rgb(
                0.52,
                0.25,
                0.08,
            ),
            0,
            false,
            true,
        );

        /*
         * Bottom wooden plank.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.39,
            ),
            vec2(
                width * 0.92,
                height * 0.12,
            ),
            rgb(
                0.22,
                0.08,
                0.035,
            ),
            0,
            false,
            true,
        );

        /*
         * Left vertical reinforcement.
         */
        drawRect(
            vec2(
                x - width * 0.37,
                y,
            ),
            vec2(
                width * 0.095,
                height * 0.91,
            ),
            rgb(
                0.18,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Right vertical reinforcement.
         */
        drawRect(
            vec2(
                x + width * 0.37,
                y,
            ),
            vec2(
                width * 0.095,
                height * 0.91,
            ),
            rgb(
                0.18,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Horizontal center reinforcement.
         */
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                width * 0.82,
                height * 0.065,
            ),
            rgb(
                0.18,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Wooden plank grain.
         */
        drawRect(
            vec2(
                x - width * 0.14,
                y - height * 0.21,
            ),
            vec2(
                width * 0.22,
                4,
            ),
            rgb(
                0.55,
                0.28,
                0.10,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + width * 0.17,
                y + height * 0.20,
            ),
            vec2(
                width * 0.20,
                4,
            ),
            rgb(
                0.55,
                0.28,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Metal corner bolts.
         */
        this.renderBolt(
            x - width * 0.37,
            y - height * 0.34,
            5,
        );

        this.renderBolt(
            x + width * 0.37,
            y - height * 0.34,
            5,
        );

        this.renderBolt(
            x - width * 0.37,
            y + height * 0.34,
            5,
        );

        this.renderBolt(
            x + width * 0.37,
            y + height * 0.34,
            5,
        );

        /*
         * Skull emblem.
         */
        this.renderSkull(
            x,
            y,
            Math.min(
                width,
                height,
            ) * 0.40,
        );
    }

    /*
     * ============================================================
     * HIGH OBSTACLE
     * SPOOKY CARNIVAL JUMP BARRIER
     * ============================================================
     */

    private renderHighObstacle(
        x: number,
        y: number,
        width: number,
        height: number,
    ): void {
        const postWidth =
            width * 0.105;

        const postHeight =
            height * 2.0;

        /*
         * Ground shadow.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.78,
            ),
            vec2(
                width * 0.92,
                8,
            ),
            rgb(
                0.025,
                0.012,
                0.035,
                0.55,
            ),
            0,
            false,
            true,
        );

        /*
         * Left post.
         */
        drawRect(
            vec2(
                x - width * 0.39,
                y + height * 0.24,
            ),
            vec2(
                postWidth,
                postHeight,
            ),
            rgb(
                0.22,
                0.08,
                0.03,
            ),
            0,
            false,
            true,
        );

        /*
         * Left post highlight.
         */
        drawRect(
            vec2(
                x - width * 0.42,
                y + height * 0.24,
            ),
            vec2(
                postWidth * 0.24,
                postHeight * 0.86,
            ),
            rgb(
                0.45,
                0.20,
                0.065,
            ),
            0,
            false,
            true,
        );

        /*
         * Right post.
         */
        drawRect(
            vec2(
                x + width * 0.39,
                y + height * 0.24,
            ),
            vec2(
                postWidth,
                postHeight,
            ),
            rgb(
                0.22,
                0.08,
                0.03,
            ),
            0,
            false,
            true,
        );

        /*
         * Right post highlight.
         */
        drawRect(
            vec2(
                x + width * 0.36,
                y + height * 0.24,
            ),
            vec2(
                postWidth * 0.24,
                postHeight * 0.86,
            ),
            rgb(
                0.45,
                0.20,
                0.065,
            ),
            0,
            false,
            true,
        );

        /*
         * Main barrier.
         */
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                width,
                height,
            ),
            rgb(
                0.30,
                0.12,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Bright top edge.
         */
        drawRect(
            vec2(
                x,
                y - height * 0.37,
            ),
            vec2(
                width * 0.91,
                height * 0.12,
            ),
            rgb(
                0.55,
                0.25,
                0.075,
            ),
            0,
            false,
            true,
        );

        /*
         * Orange carnival stripe.
         */
        drawRect(
            vec2(
                x,
                y - height * 0.10,
            ),
            vec2(
                width * 0.88,
                height * 0.19,
            ),
            rgb(
                0.92,
                0.34,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Dark warning stripe.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.16,
            ),
            vec2(
                width * 0.88,
                height * 0.14,
            ),
            rgb(
                0.09,
                0.025,
                0.035,
            ),
            0,
            false,
            true,
        );

        /*
         * Purple stripe.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.31,
            ),
            vec2(
                width * 0.88,
                height * 0.10,
            ),
            rgb(
                0.30,
                0.075,
                0.34,
            ),
            0,
            false,
            true,
        );

        /*
         * Warning lights.
         */
        this.renderLight(
            x - width * 0.34,
            y - height * 0.22,
            8,
        );

        this.renderLight(
            x + width * 0.34,
            y - height * 0.22,
            8,
        );

        /*
         * Little metal bolts.
         */
        this.renderBolt(
            x - width * 0.38,
            y - height * 0.29,
            4,
        );

        this.renderBolt(
            x + width * 0.38,
            y - height * 0.29,
            4,
        );

        /*
         * Skull warning sign in center.
         */
        this.renderSkull(
            x,
            y + height * 0.10,
            Math.min(
                width,
                height,
            ) * 0.42,
        );
    }

    /*
     * ============================================================
     * LOW OBSTACLE
     * HALLOWEEN MARKET CART / LOW BARRIER
     * ============================================================
     */

    private renderLowObstacle(
        x: number,
        y: number,
        width: number,
        height: number,
    ): void {
        const legWidth =
            width * 0.085;

        /*
         * Ground shadow.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.72,
            ),
            vec2(
                width * 0.88,
                8,
            ),
            rgb(
                0.025,
                0.012,
                0.035,
                0.55,
            ),
            0,
            false,
            true,
        );

        /*
         * Left leg.
         */
        drawRect(
            vec2(
                x - width * 0.34,
                y + height * 0.39,
            ),
            vec2(
                legWidth,
                height * 1.45,
            ),
            rgb(
                0.18,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Right leg.
         */
        drawRect(
            vec2(
                x + width * 0.34,
                y + height * 0.39,
            ),
            vec2(
                legWidth,
                height * 1.45,
            ),
            rgb(
                0.18,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Main wooden cart body.
         */
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                width,
                height,
            ),
            rgb(
                0.31,
                0.13,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Top wooden surface.
         */
        drawRect(
            vec2(
                x,
                y - height * 0.29,
            ),
            vec2(
                width * 0.94,
                height * 0.20,
            ),
            rgb(
                0.53,
                0.26,
                0.085,
            ),
            0,
            false,
            true,
        );

        /*
         * Front wooden panel.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.18,
            ),
            vec2(
                width * 0.86,
                height * 0.48,
            ),
            rgb(
                0.39,
                0.17,
                0.055,
            ),
            0,
            false,
            true,
        );

        /*
         * Panel border - top.
         */
        drawRect(
            vec2(
                x,
                y - height * 0.02,
            ),
            vec2(
                width * 0.88,
                height * 0.06,
            ),
            rgb(
                0.19,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Panel border - bottom.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.38,
            ),
            vec2(
                width * 0.88,
                height * 0.06,
            ),
            rgb(
                0.19,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Vertical panel divider.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.18,
            ),
            vec2(
                width * 0.055,
                height * 0.47,
            ),
            rgb(
                0.19,
                0.065,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Hanging purple festival cloth.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.55,
            ),
            vec2(
                width * 0.72,
                height * 0.25,
            ),
            rgb(
                0.25,
                0.055,
                0.29,
            ),
            0,
            false,
            true,
        );

        /*
         * Orange cloth trim.
         */
        drawRect(
            vec2(
                x,
                y + height * 0.47,
            ),
            vec2(
                width * 0.72,
                height * 0.08,
            ),
            rgb(
                0.86,
                0.28,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Small decorative banner pieces.
         */
        drawRect(
            vec2(
                x - width * 0.26,
                y + height * 0.61,
            ),
            vec2(
                width * 0.11,
                height * 0.14,
            ),
            rgb(
                0.82,
                0.67,
                0.12,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + width * 0.26,
                y + height * 0.61,
            ),
            vec2(
                width * 0.11,
                height * 0.14,
            ),
            rgb(
                0.82,
                0.67,
                0.12,
            ),
            0,
            false,
            true,
        );

        /*
         * Pumpkin decoration.
         */
        this.renderPumpkin(
            x,
            y + height * 0.12,
            Math.min(
                width,
                height,
            ) * 0.42,
        );

        /*
         * Wheels.
         */
        this.renderWheel(
            x - width * 0.34,
            y + height * 0.70,
            10,
        );

        this.renderWheel(
            x + width * 0.34,
            y + height * 0.70,
            10,
        );

        /*
         * Metal bolts.
         */
        this.renderBolt(
            x - width * 0.39,
            y - height * 0.20,
            4,
        );

        this.renderBolt(
            x + width * 0.39,
            y - height * 0.20,
            4,
        );
    }

    /*
     * ============================================================
     * SKULL
     * ============================================================
     */

    private renderSkull(
        x: number,
        y: number,
        size: number,
    ): void {
        /*
         * Skull head.
         */
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                size,
                size * 0.82,
            ),
            rgb(
                0.90,
                0.87,
                0.76,
            ),
            0,
            false,
            true,
        );

        /*
         * Skull forehead.
         */
        drawRect(
            vec2(
                x,
                y - size * 0.27,
            ),
            vec2(
                size * 0.68,
                size * 0.25,
            ),
            rgb(
                0.97,
                0.94,
                0.82,
            ),
            0,
            false,
            true,
        );

        /*
         * Left eye socket.
         */
        drawRect(
            vec2(
                x - size * 0.22,
                y - size * 0.04,
            ),
            vec2(
                size * 0.24,
                size * 0.25,
            ),
            rgb(
                0.045,
                0.018,
                0.055,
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
                x + size * 0.22,
                y - size * 0.04,
            ),
            vec2(
                size * 0.24,
                size * 0.25,
            ),
            rgb(
                0.045,
                0.018,
                0.055,
            ),
            0,
            false,
            true,
        );

        /*
         * Nose.
         */
        drawRect(
            vec2(
                x,
                y + size * 0.13,
            ),
            vec2(
                size * 0.13,
                size * 0.13,
            ),
            rgb(
                0.08,
                0.025,
                0.07,
            ),
            0,
            false,
            true,
        );

        /*
         * Jaw.
         */
        drawRect(
            vec2(
                x,
                y + size * 0.31,
            ),
            vec2(
                size * 0.52,
                size * 0.22,
            ),
            rgb(
                0.80,
                0.77,
                0.66,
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
                x,
                y + size * 0.31,
            ),
            vec2(
                size * 0.36,
                size * 0.075,
            ),
            rgb(
                0.035,
                0.012,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Teeth.
         */
        drawRect(
            vec2(
                x - size * 0.11,
                y + size * 0.29,
            ),
            vec2(
                size * 0.055,
                size * 0.10,
            ),
            rgb(
                0.96,
                0.93,
                0.82,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y + size * 0.29,
            ),
            vec2(
                size * 0.055,
                size * 0.10,
            ),
            rgb(
                0.96,
                0.93,
                0.82,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + size * 0.11,
                y + size * 0.29,
            ),
            vec2(
                size * 0.055,
                size * 0.10,
            ),
            rgb(
                0.96,
                0.93,
                0.82,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * PUMPKIN
     * ============================================================
     */

    private renderPumpkin(
        x: number,
        y: number,
        size: number,
    ): void {
        /*
         * Pumpkin body.
         */
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                size,
                size * 0.78,
            ),
            rgb(
                0.92,
                0.30,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Left pumpkin lobe.
         */
        drawRect(
            vec2(
                x - size * 0.27,
                y + size * 0.02,
            ),
            vec2(
                size * 0.28,
                size * 0.62,
            ),
            rgb(
                0.78,
                0.21,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Right pumpkin lobe.
         */
        drawRect(
            vec2(
                x + size * 0.27,
                y + size * 0.02,
            ),
            vec2(
                size * 0.28,
                size * 0.62,
            ),
            rgb(
                0.78,
                0.21,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Pumpkin stem.
         */
        drawRect(
            vec2(
                x,
                y - size * 0.48,
            ),
            vec2(
                size * 0.15,
                size * 0.24,
            ),
            rgb(
                0.16,
                0.30,
                0.06,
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
                x - size * 0.19,
                y - size * 0.05,
            ),
            vec2(
                size * 0.15,
                size * 0.15,
            ),
            rgb(
                0.035,
                0.012,
                0.018,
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
                x + size * 0.19,
                y - size * 0.05,
            ),
            vec2(
                size * 0.15,
                size * 0.15,
            ),
            rgb(
                0.035,
                0.012,
                0.018,
            ),
            0,
            false,
            true,
        );

        /*
         * Jack-o'-lantern mouth.
         */
        drawRect(
            vec2(
                x,
                y + size * 0.19,
            ),
            vec2(
                size * 0.40,
                size * 0.11,
            ),
            rgb(
                0.035,
                0.012,
                0.018,
            ),
            0,
            false,
            true,
        );

        /*
         * Mouth teeth.
         */
        drawRect(
            vec2(
                x - size * 0.11,
                y + size * 0.18,
            ),
            vec2(
                size * 0.055,
                size * 0.10,
            ),
            rgb(
                0.95,
                0.65,
                0.18,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + size * 0.11,
                y + size * 0.18,
            ),
            vec2(
                size * 0.055,
                size * 0.10,
            ),
            rgb(
                0.95,
                0.65,
                0.18,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * WHEEL
     * ============================================================
     */

    private renderWheel(
        x: number,
        y: number,
        size: number,
    ): void {
        /*
         * Outer wheel.
         */
        drawRect(
            vec2(x, y),
            vec2(size, size),
            rgb(
                0.075,
                0.035,
                0.09,
            ),
            0,
            false,
            true,
        );

        /*
         * Inner wheel.
         */
        drawRect(
            vec2(x, y),
            vec2(size * 0.56, size * 0.56),
            rgb(
                0.38,
                0.18,
                0.08,
            ),
            0,
            false,
            true,
        );

        /*
         * Axle.
         */
        drawRect(
            vec2(x, y),
            vec2(size * 0.20, size * 0.20),
            rgb(
                0.75,
                0.58,
                0.20,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * METAL BOLT
     * ============================================================
     */

    private renderBolt(
        x: number,
        y: number,
        size: number,
    ): void {
        drawRect(
            vec2(x, y),
            vec2(size, size),
            rgb(
                0.40,
                0.40,
                0.43,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(x, y),
            vec2(size * 0.40, size * 0.40),
            rgb(
                0.72,
                0.70,
                0.62,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * WARNING LIGHT
     * ============================================================
     */

    private renderLight(
        x: number,
        y: number,
        size: number,
    ): void {
        /*
         * Outer housing.
         */
        drawRect(
            vec2(x, y),
            vec2(
                size * 1.45,
                size * 1.45,
            ),
            rgb(
                0.16,
                0.045,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Light.
         */
        drawRect(
            vec2(x, y),
            vec2(size, size),
            rgb(
                1.0,
                0.48,
                0.08,
            ),
            0,
            false,
            true,
        );

        /*
         * Bright center.
         */
        drawRect(
            vec2(x, y),
            vec2(
                size * 0.42,
                size * 0.42,
            ),
            rgb(
                1.0,
                0.90,
                0.48,
            ),
            0,
            false,
            true,
        );
    }
}
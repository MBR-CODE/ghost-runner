// RENDERING LAYER
// Draws pickups; reads Pickup's state but never mutates gameplay data.
// Collision, scoring, and game-state logic belong elsewhere.

import {
    drawRect,
    rgb,
    vec2,
} from 'littlejsengine';

import type { Pickup } from '../../entities/Pickup';

import { AssetId } from '../assets/AssetId';
import { drawAsset } from '../assets/AssetRenderer';
import { withScaleAround } from './RenderTransform';

/**
 * Draws coins and Soul Flames.
 *
 * Mirrors ObstacleRenderer exactly: the responsive gameplay scale is applied
 * once as a transform around the pickup's anchor, then artwork is attempted
 * and the procedural version fills in when it is missing.
 *
 * Pickup itself holds no asset ids and no drawing code.
 */

/** Seconds for one full spin cycle. */
const SPIN_PERIOD = 1.1;

export class PickupRenderer {
    /**
     * Advances with the fixed timestep so the spin freezes when the game is
     * paused, exactly like every other animation in the project.
     */
    private spinPhase = 0;

    update(dt: number): void {
        this.spinPhase =
            (this.spinPhase + dt / SPIN_PERIOD) % 1;
    }

    reset(): void {
        this.spinPhase = 0;
    }

    render(pickup: Pickup): void {
        if (pickup.collected) {
            return;
        }

        const position =
            pickup.getScreenPosition();

        withScaleAround(
            position.x,
            position.y,
            pickup.getRenderScale(),
            () => this.drawPickup(pickup, position),
        );
    }

    private drawPickup(
        pickup: Pickup,
        position: { x: number; y: number },
    ): void {
        const size = pickup.getSize();

        if (pickup.type === 'soulFlame') {
            if (
                !drawAsset(
                    AssetId.PICKUP_SOUL_FLAME,
                    position.x,
                    position.y,
                    size.x * 1.3,
                    size.y * 1.23,
                )
            ) {
                this.renderSoulFlame(
                    position.x,
                    position.y,
                    size.x,
                    size.y,
                );
            }

            return;
        }

        /*
         * Fake a spin by squeezing the coin's width. This is a runtime
         * transform rather than an animation frame, so a single asset covers
         * every mode and no sprite sheet is needed.
         */
        const spin = Math.abs(
            Math.cos(this.spinPhase * Math.PI * 2),
        );

        const width =
            size.x * (0.25 + 0.75 * spin);

        if (pickup.type === 'bounty') {
            this.renderBounty(
                position.x,
                position.y,
                width,
                size.y,
            );

            return;
        }

        if (
            !drawAsset(
                AssetId.PICKUP_COIN,
                position.x,
                position.y,
                width,
                size.y,
            )
        ) {
            this.renderCoin(
                position.x,
                position.y,
                width,
                size.y,
            );
        }
    }

    /*
     * ============================================================
     * PROCEDURAL FALLBACKS
     * ============================================================
     */

    private renderCoin(
        x: number,
        y: number,
        width: number,
        height: number,
    ): void {
        const bodyHeight = height * 0.72;

        /* Dark rim. */
        drawRect(
            vec2(x, y),
            vec2(width, bodyHeight),
            rgb(0.35, 0.20, 0.03),
            0,
            false,
            true,
        );

        /* Gold face. */
        drawRect(
            vec2(x, y),
            vec2(width * 0.72, bodyHeight * 0.78),
            rgb(0.98, 0.76, 0.18),
            0,
            false,
            true,
        );

        /* Highlight, offset so the coin reads as rotating. */
        drawRect(
            vec2(x - width * 0.16, y - bodyHeight * 0.16),
            vec2(width * 0.22, bodyHeight * 0.34),
            rgb(1.0, 0.94, 0.62),
            0,
            false,
            true,
        );
    }

    /**
     * A Bounty coin, in the event's neon magenta and lime so it reads as
     * clearly richer than a gold coin even at a glance.
     */
    private renderBounty(
        x: number,
        y: number,
        width: number,
        height: number,
    ): void {
        const bodyHeight = height * 0.78;

        /* Pulsing neon glow, kept wide so the coin stands out in a lane. */
        const pulse =
            0.85 +
            0.15 * Math.sin(this.spinPhase * Math.PI * 4);

        drawRect(
            vec2(x, y),
            vec2(
                Math.max(width, height * 0.5) * 1.7 * pulse,
                bodyHeight * 1.35 * pulse,
            ),
            rgb(0.92, 0.26, 0.66, 0.22),
            0,
            false,
            true,
        );

        /* Lime rim. */
        drawRect(
            vec2(x, y),
            vec2(width, bodyHeight),
            rgb(0.66, 0.95, 0.12),
            0,
            false,
            true,
        );

        /* Plum edge, so the rim reads as an outline. */
        drawRect(
            vec2(x, y),
            vec2(width * 0.84, bodyHeight * 0.86),
            rgb(0.24, 0.07, 0.30),
            0,
            false,
            true,
        );

        /* Magenta face. */
        drawRect(
            vec2(x, y),
            vec2(width * 0.72, bodyHeight * 0.74),
            rgb(0.92, 0.26, 0.66),
            0,
            false,
            true,
        );

        /* Highlight, offset so the coin reads as rotating. */
        drawRect(
            vec2(x - width * 0.16, y - bodyHeight * 0.16),
            vec2(width * 0.22, bodyHeight * 0.34),
            rgb(1.0, 0.82, 0.93),
            0,
            false,
            true,
        );
    }

    private renderSoulFlame(
        x: number,
        y: number,
        width: number,
        height: number,
    ): void {
        /* Soft glow. */
        drawRect(
            vec2(x, y),
            vec2(width * 1.5, height * 1.2),
            rgb(0.35, 0.65, 1.0, 0.22),
            0,
            false,
            true,
        );

        /* Outer flame. */
        drawRect(
            vec2(x, y),
            vec2(width * 0.72, height * 0.86),
            rgb(0.22, 0.52, 0.95),
            0,
            false,
            true,
        );

        /* Inner flame. */
        drawRect(
            vec2(x, y - height * 0.06),
            vec2(width * 0.42, height * 0.56),
            rgb(0.62, 0.88, 1.0),
            0,
            false,
            true,
        );

        /* Bright core. */
        drawRect(
            vec2(x, y - height * 0.10),
            vec2(width * 0.20, height * 0.28),
            rgb(0.96, 1.0, 1.0),
            0,
            false,
            true,
        );
    }
}

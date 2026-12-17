import { mainCanvasSize } from 'littlejsengine';

import {
    getGameplayScale,
    getJumpHeight,
    getLaneCenterX,
    PICKUP_AIR_OFFSET_RATIO,
    PICKUP_COLLISION_HEIGHT,
    PICKUP_COLLISION_WIDTH,
    PICKUP_GROUND_OFFSET,
} from '../core/Constants';

/**
 * `bounty` is a coin worth BOUNTY_VALUE plain coins, laid in a different lane
 * from the ordinary line so collecting it is a choice.
 */
export type PickupType = 'coin' | 'bounty' | 'soulFlame';

/**
 * Vertical band a pickup occupies.
 *
 * Mirrors the obstacle types: `ground` is reachable while running or sliding,
 * `air` only near the top of a jump.
 */
export type PickupHeight = 'ground' | 'air';

export type PickupLane = 0 | 1 | 2;

export interface PickupHitbox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface PickupSize {
    x: number;
    y: number;
}

/**
 * A collectable placed by the coin planner.
 *
 * Gameplay state only - it holds no asset id and does no drawing. PickupRenderer
 * decides how it looks.
 */
export class Pickup {
    readonly lane: PickupLane;

    readonly type: PickupType;

    readonly height: PickupHeight;

    /** Logical lane position: -1 left, 0 centre, +1 right. */
    readonly x: number;

    /** World/screen-space Y, independent of canvas height. */
    y: number;

    /**
     * One-shot guard.
     *
     * Once set, the pickup is skipped by the collection sweep and by the
     * renderer, so it can never be collected twice.
     */
    collected = false;

    private speed: number;

    constructor(
        lane: PickupLane,
        type: PickupType,
        height: PickupHeight,
        y: number,
        speed: number,
    ) {
        this.lane = lane;
        this.type = type;
        this.height = height;

        this.x = lane - 1;
        this.y = y;

        this.speed = speed;
    }

    /** Follows the world's current speed, so everything moves as one. */
    setSpeed(speed: number): void {
        this.speed = speed;
    }

    update(dt: number): void {
        this.y += this.speed * dt;
    }

    isOffScreen(): boolean {
        return (
            this.y >
            mainCanvasSize.y + 120
        );
    }

    /**
     * Vertical offset from the pickup's world Y to where it is drawn and
     * collected.
     *
     * Ground pickups use a fixed nudge scaled with the rest of gameplay; air
     * pickups use a fraction of the jump height, because the jump itself is
     * viewport-relative.
     */
    private getHeightOffset(): number {
        if (this.height === 'air') {
            return (
                PICKUP_AIR_OFFSET_RATIO *
                getJumpHeight(mainCanvasSize.y)
            );
        }

        return (
            PICKUP_GROUND_OFFSET *
            getGameplayScale(mainCanvasSize.x)
        );
    }

    /** Screen-space position used by the renderer and by collection. */
    getScreenPosition(): {
        x: number;
        y: number;
    } {
        return {
            x: getLaneCenterX(
                mainCanvasSize.x,
                this.x,
            ),

            y: this.y + this.getHeightOffset(),
        };
    }

    /** Nominal drawing size, before the responsive gameplay scale. */
    getSize(): PickupSize {
        return {
            x: PICKUP_COLLISION_WIDTH,
            y: PICKUP_COLLISION_HEIGHT,
        };
    }

    /** Uniform scale the renderer should draw this pickup at. */
    getRenderScale(): number {
        return getGameplayScale(mainCanvasSize.x);
    }

    getHitbox(): PickupHitbox {
        const position =
            this.getScreenPosition();

        const scale =
            getGameplayScale(mainCanvasSize.x);

        return {
            x: position.x,
            y: position.y,
            width: PICKUP_COLLISION_WIDTH * scale,
            height: PICKUP_COLLISION_HEIGHT * scale,
        };
    }
}

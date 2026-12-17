import { mainCanvasSize } from 'littlejsengine';

import {
    getGameplayScale,
    getLaneCenterX,
    getPlayerBaseY,
} from '../core/Constants';

export type ObstacleType =
    | 'block'
    | 'high'
    | 'low';

export type ObstacleLane =
    | 0
    | 1
    | 2;

/**
 * How many different looks each obstacle type has.
 *
 * A look is purely cosmetic: every variant of a type shares the same collision
 * box and the same way of being cleared. Renderers decide what each index
 * looks like, so this must match the lists in ObstacleRenderer.
 */
export const OBSTACLE_VARIANT_COUNTS: Readonly<Record<ObstacleType, number>> = {
    block: 4,
    high: 4,
    low: 3,
};

export interface ObstacleHitbox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface ObstacleSize {
    x: number;
    y: number;
}

export interface ObstacleSpec {
    /**
     * Gameplay footprint. Tuned for difficulty - do not change to suit
     * artwork.
     */
    collisionWidth: number;
    collisionHeight: number;

    /**
     * Drawing footprint handed to the renderer.
     *
     * Kept separate from the collision box so artwork can be resized or
     * replaced without altering gameplay. They start equal, which is why this
     * refactor is behaviour-neutral.
     */
    visualWidth: number;
    visualHeight: number;

    /**
     * Screen-space Y nudge applied to both the drawing and the hitbox.
     *
     * Low obstacles sit higher because the player slides underneath them.
     */
    screenYOffset: number;
}

const OBSTACLE_SPECS: Record<ObstacleType, ObstacleSpec> = {
    block: {
        collisionWidth: 82,
        collisionHeight: 82,
        visualWidth: 82,
        visualHeight: 82,
        screenYOffset: 0,
    },

    high: {
        collisionWidth: 110,
        collisionHeight: 42,
        visualWidth: 110,
        visualHeight: 42,
        screenYOffset: 0,
    },

    low: {
        collisionWidth: 110,
        collisionHeight: 38,
        visualWidth: 110,
        visualHeight: 38,
        screenYOffset: -52,
    },
};

/**
 * Read-only access to an obstacle type's gameplay footprint.
 *
 * The coin planner needs collision heights and vertical offsets to work out
 * which cells are safe. Exposing the spec keeps that single source of truth
 * instead of the planner re-declaring the numbers.
 */
export function getObstacleSpec(
    type: ObstacleType,
): Readonly<ObstacleSpec> {
    return OBSTACLE_SPECS[type];
}

/*
 * Vertical band around the player in which collisions are evaluated.
 *
 * Generous on purpose so the test never depends on a hardcoded canvas height.
 */
const COLLISION_BAND_ABOVE = 120;

const COLLISION_BAND_BELOW = 90;

/** Distance past the bottom edge before an obstacle is culled. */
const OFFSCREEN_MARGIN = 120;

export class Obstacle {
    readonly lane: ObstacleLane;

    readonly type: ObstacleType;

    /*
     * Logical lane position:
     *
     * -1 = left
     *  0 = center
     * +1 = right
     */
    readonly x: number;

    /*
     * World/screen-space Y position.
     *
     * Deliberately independent of the current canvas height so the obstacle
     * can keep moving through the world.
     */
    y: number;

    hasHitPlayer = false;

    /** Which of the type's looks this obstacle wears, 0 to OBSTACLE_VARIANT_COUNT - 1. */
    readonly variant: number;

    /**
     * One-shot guard for near-miss scoring.
     *
     * Each obstacle can credit at most one near miss, ever. Because every
     * obstacle instance is unique this removes any need for a cooldown or
     * debounce.
     */
    hasScoredNearMiss = false;

    /**
     * Where this obstacle is in the jump/slide clear bonus: 0 not yet judged,
     * 1 judged as a clean vault and waiting to see it through, 2 finished.
     * Each obstacle pays the bonus at most once.
     */
    clearPhase: 0 | 1 | 2 = 0;

    /**
     * Smallest sideways gap, in pixels, between this obstacle and the player
     * while they overlapped vertically. Only blocks are tracked; it is what a
     * block's near miss is judged on. Infinity until they have overlapped.
     */
    closestLaneGap = Infinity;

    private readonly spec: ObstacleSpec;

    private speed: number;

    constructor(
        lane: ObstacleLane,
        type: ObstacleType,
        y: number,
        speed: number,
        variant = 0,
    ) {
        this.lane = lane;
        this.type = type;
        this.variant = variant;

        this.x = lane - 1;
        this.y = y;

        this.speed = speed;

        this.spec = OBSTACLE_SPECS[type];
    }

    /** Current speed, in pixels per second of simulated time. */
    getSpeed(): number {
        return this.speed;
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
            mainCanvasSize.y + OFFSCREEN_MARGIN
        );
    }

    /**
     * Screen-space position used by the renderer and by collision.
     */
    getScreenPosition(): {
        x: number;
        y: number;
    } {
        const scale =
            getGameplayScale(mainCanvasSize.x);

        return {
            x: getLaneCenterX(
                mainCanvasSize.x,
                this.x,
            ),

            y:
                this.y +
                this.spec.screenYOffset * scale,
        };
    }

    /**
     * Nominal drawing size, before the responsive gameplay scale.
     *
     * The renderer applies that scale as a canvas transform, so this stays at
     * the design size and the drawing code needs no scale factors.
     *
     * Renderers use this and never see the collision box.
     */
    getSize(): ObstacleSize {
        return {
            x: this.spec.visualWidth,
            y: this.spec.visualHeight,
        };
    }

    /** Uniform scale the renderer should draw this obstacle at. */
    getRenderScale(): number {
        return getGameplayScale(mainCanvasSize.x);
    }

    /**
     * Gameplay footprint.
     *
     * Derived from the spec, never from the artwork, so replacing a sprite
     * cannot move a hitbox.
     */
    getHitbox(): ObstacleHitbox {
        const position =
            this.getScreenPosition();

        const scale =
            getGameplayScale(mainCanvasSize.x);

        return {
            x: position.x,
            y: position.y,
            width: this.spec.collisionWidth * scale,
            height: this.spec.collisionHeight * scale,
        };
    }

    canCollide(): boolean {
        const playerY =
            getPlayerBaseY(mainCanvasSize.y);

        return (
            this.y >
                playerY - COLLISION_BAND_ABOVE &&
            this.y <
                playerY + COLLISION_BAND_BELOW
        );
    }
}

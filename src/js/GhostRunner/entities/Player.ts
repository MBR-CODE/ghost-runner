import { mainCanvasSize } from 'littlejsengine';

import type {
    Lane,
    VerticalState,
} from '../core/types';

import {
    ACTION_BUFFER_TIME,
    getGameplayScale,
    getJumpHeight,
    getLaneCenterX,
    getPlayerBaseY,
    INVINCIBLE_DURATION,
    JUMP_DURATION,
    LANE_MOVE_SPEED,
    SLIDE_DURATION,
    SLIDE_RECOVERY,
    STARTING_LIVES,
} from '../core/Constants';

export interface PlayerHitbox {
    x: number;
    y: number;
    width: number;
    height: number;
}

/**
 * Collision box at scale 1.0.
 *
 * Deliberately smaller than the drawn ghost so near misses read as misses.
 * These are gameplay-tuned values and are intentionally independent of the
 * artwork - changing the ghost drawing cannot move the hitbox.
 *
 * The heights were trimmed (standing 58 -> 44) after players felt hit by things that only grazed the ghost's
 * head or hem: a hit now needs a closer brush. The width is unchanged, so lanes and squeezes behave as before.
 */
const HITBOX_WIDTH = 46;

const HITBOX_HEIGHT: Record<VerticalState, number> = {
    normal: 44,
    high: 38,
    low: 26,
};

/** Height of the box a standing player presents to a jump or slide obstacle. */
export const PLAYER_STANDING_HEIGHT = HITBOX_HEIGHT.normal;

export class Player {
    lane: Lane = 1;

    targetLane: Lane = 1;

    /*
     * Logical lane position:
     *
     * -1 = left
     *  0 = center
     * +1 = right
     */
    x = 0;

    verticalState: VerticalState = 'normal';

    /*
     * Vertical offset:
     *
     *  0 = running
     * +1 = top of the jump
     * -0.45 = sliding
     */
    y = 0;

    lives = STARTING_LIVES;

    /**
     * Seconds of invincibility left.
     *
     * Driven by the fixed timestep rather than wall-clock time, so it freezes
     * correctly while the game is paused and behaves identically every run.
     */
    invincibleTimer = 0;

    private jumpTimer = 0;

    private slideTimer = 0;

    /**
     * Brief recovery after a slide ends, before another may begin.
     *
     * Guarantees the player passes back through `normal` between slides. Two
     * things made that necessary: timers were allowed to go negative, leaving
     * a frame where the timer had expired but the state was still `low`; and
     * without a gap, chained slides could still add up to permanent immunity
     * to low obstacles. The window is short enough to be imperceptible in
     * normal play.
     */
    private slideRecoveryTimer = 0;

    /**
     * A jump or slide pressed while it could not start, waiting to be
     * performed the moment it can. See ACTION_BUFFER_TIME.
     */
    private bufferedAction: 'jump' | 'slide' | null = null;

    private bufferTimer = 0;

    update(dt: number): void {
        /*
         * Timers are clamped at zero rather than being allowed to go negative,
         * so "expired" and "not running" are the same state everywhere.
         */
        if (this.invincibleTimer > 0) {
            this.invincibleTimer = Math.max(
                0,
                this.invincibleTimer - dt,
            );
        }

        if (this.slideRecoveryTimer > 0) {
            this.slideRecoveryTimer = Math.max(
                0,
                this.slideRecoveryTimer - dt,
            );
        }

        this.updateBufferedAction(dt);

        /*
         * Smooth movement between lanes.
         */
        const targetX =
            this.targetLane - 1;

        const difference =
            targetX - this.x;

        this.x +=
            difference *
            Math.min(
                1,
                LANE_MOVE_SPEED * dt,
            );

        if (
            Math.abs(difference) <
            0.01
        ) {
            this.x = targetX;

            this.lane =
                this.targetLane;
        }

        /*
         * Jump animation.
         */
        if (
            this.jumpTimer > 0
        ) {
            this.jumpTimer = Math.max(
                0,
                this.jumpTimer - dt,
            );

            const progress =
                1 -
                this.jumpTimer /
                    JUMP_DURATION;

            this.y =
                Math.sin(
                    progress *
                        Math.PI,
                );

            this.verticalState =
                'high';

            return;
        }

        /*
         * Slide animation.
         */
        if (
            this.slideTimer > 0
        ) {
            this.slideTimer = Math.max(
                0,
                this.slideTimer - dt,
            );

            /*
             * The slide has just finished on this frame - open the recovery
             * window so the next one cannot start back-to-back.
             */
            if (this.slideTimer === 0) {
                this.slideRecoveryTimer =
                    SLIDE_RECOVERY;
            }

            this.y = -0.45;

            this.verticalState =
                'low';

            return;
        }

        /*
         * Normal state.
         */
        this.y = 0;

        this.verticalState =
            'normal';
    }

    moveLeft(): void {
        if (
            this.targetLane <= 0
        ) {
            return;
        }

        this.targetLane =
            (
                this.targetLane - 1
            ) as Lane;
    }

    moveRight(): void {
        if (
            this.targetLane >= 2
        ) {
            return;
        }

        this.targetLane =
            (
                this.targetLane + 1
            ) as Lane;
    }

    jump(): void {
        if (!this.canJump()) {
            this.bufferAction('jump');

            return;
        }

        this.jumpTimer = JUMP_DURATION;
    }

    private canJump(): boolean {
        return (
            this.jumpTimer <= 0 &&
            this.slideTimer <= 0
        );
    }

    slide(): void {
        /*
         * A slide cannot be started while jumping, and - the fix - cannot be
         * restarted while already sliding.
         *
         * Without the second check, tapping Down repeatedly re-armed the timer
         * and held verticalState at 'low' forever, making the player
         * permanently immune to every low obstacle.
         *
         * A short recovery window then keeps the next slide from starting
         * back-to-back, so the player always returns to the running state in
         * between. At 0.12s this is far below the cadence anyone slides at, so
         * it does not read as input lag.
         */
        if (!this.canSlide()) {
            this.bufferAction('slide');

            return;
        }

        this.slideTimer = SLIDE_DURATION;
    }

    private canSlide(): boolean {
        return (
            this.jumpTimer <= 0 &&
            this.slideTimer <= 0 &&
            this.slideRecoveryTimer <= 0
        );
    }

    /*
     * The latest press wins: pressing slide while a jump is buffered replaces
     * it, because that is what the player wants now.
     */
    private bufferAction(action: 'jump' | 'slide'): void {
        this.bufferedAction = action;
        this.bufferTimer = ACTION_BUFFER_TIME;
    }

    /**
     * Performs a buffered action as soon as the same rules that refused it
     * allow it. It goes through jump()/slide() themselves, so a buffered
     * action can never do anything a direct press could not.
     */
    private updateBufferedAction(dt: number): void {
        if (!this.bufferedAction) {
            return;
        }

        this.bufferTimer -= dt;

        if (this.bufferTimer < 0) {
            this.bufferedAction = null;

            return;
        }

        const action = this.bufferedAction;

        if (action === 'jump' ? this.canJump() : this.canSlide()) {
            this.bufferedAction = null;

            if (action === 'jump') {
                this.jump();
            } else {
                this.slide();
            }
        }
    }

    /**
     * Applies a hit. Returns false if the player was still invincible.
     */
    hit(): boolean {
        if (this.invincibleTimer > 0) {
            return false;
        }

        this.lives--;

        this.invincibleTimer =
            INVINCIBLE_DURATION;

        return true;
    }

    /**
     * How far through the current jump or slide the player is, in seconds
     * since it began and seconds until it ends; null while neither is running.
     *
     * Near-miss detection reads it to see how much spare time an action had.
     */
    getActionTiming(): {
        elapsed: number;
        remaining: number;
    } | null {
        if (this.jumpTimer > 0) {
            return {
                elapsed: JUMP_DURATION - this.jumpTimer,
                remaining: this.jumpTimer,
            };
        }

        if (this.slideTimer > 0) {
            return {
                elapsed: SLIDE_DURATION - this.slideTimer,
                remaining: this.slideTimer,
            };
        }

        return null;
    }

    isInvincible(): boolean {
        return this.invincibleTimer > 0;
    }

    /** Seconds since the current invincibility window began. */
    getInvincibleElapsed(): number {
        return (
            INVINCIBLE_DURATION -
            this.invincibleTimer
        );
    }

    /*
     * Returns the player's position
     * using the current responsive canvas.
     */
    getScreenPosition(): {
        x: number;
        y: number;
    } {
        const width = mainCanvasSize.x;
        const height = mainCanvasSize.y;

        return {
            x: getLaneCenterX(
                width,
                this.x,
            ),

            y:
                getPlayerBaseY(height) -
                this.y *
                    getJumpHeight(height),
        };
    }

    getHitbox(): PlayerHitbox {
        const position =
            this.getScreenPosition();

        /*
         * The hitbox scales with the lane so the player occupies the same
         * proportion of a lane on every viewport.
         */
        const scale =
            getGameplayScale(
                mainCanvasSize.x,
            );

        return {
            x: position.x,

            y: position.y,

            width: HITBOX_WIDTH * scale,

            height:
                HITBOX_HEIGHT[
                    this.verticalState
                ] * scale,
        };
    }

    reset(): void {
        this.lane = 1;

        this.targetLane = 1;

        this.x = 0;

        this.y = 0;

        this.verticalState =
            'normal';

        this.lives = STARTING_LIVES;

        this.invincibleTimer = 0;

        this.jumpTimer = 0;

        this.slideTimer = 0;

        this.slideRecoveryTimer = 0;

        this.bufferedAction = null;

        this.bufferTimer = 0;
    }
}

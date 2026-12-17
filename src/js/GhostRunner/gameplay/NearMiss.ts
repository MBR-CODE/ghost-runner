import { mainCanvasSize } from 'littlejsengine';

import type { Obstacle } from '../entities/Obstacle';
import type { Player } from '../entities/Player';

import {
    getGameplayScale,
    getPlayerBaseY,
    NEAR_MISS_GAP_LANE,
    NEAR_MISS_TIME_SLACK,
} from '../core/Constants';

import { PLAYER_STANDING_HEIGHT } from '../entities/Player';

/**
 * Near-miss detection.
 *
 * A near miss is credited at most once per obstacle, at the moment the
 * obstacle crosses the player's anchor line. The one-shot flag lives on the
 * obstacle itself, so no cooldown or debounce is needed - each obstacle
 * instance is unique and is evaluated exactly once.
 *
 * This is a hidden mechanic: it feeds the multiplier timer and nothing else.
 * No counter, no stat, no score.
 */

/**
 * Whether the obstacle has just crossed behind the player this frame.
 *
 * Using the anchor as the trigger means the verdict is taken at the closest
 * point of approach, once the outcome is actually known.
 */
export function hasPassedAnchor(
    obstacle: Obstacle,
): boolean {
    return (
        obstacle.getScreenPosition().y >
        getPlayerBaseY(mainCanvasSize.y)
    );
}

/**
 * Whether the obstacle is in the ghost's lane: close enough sideways that it
 * could have hit it. A hurdle in the next lane over is nothing to do with a
 * ghost that is jumping in this one.
 */
export function isInPlayersLane(
    obstacle: Obstacle,
    player: Player,
): boolean {
    const playerBox = player.getHitbox();
    const obstacleBox = obstacle.getHitbox();

    return (
        Math.abs(playerBox.x - obstacleBox.x) <
        (playerBox.width + obstacleBox.width) / 2
    );
}

/**
 * Records, on the obstacle, the smallest sideways gap between it and the ghost
 * over the frames when they overlap vertically - the frames in which the ghost
 * could have been hit.
 */
function trackLaneGap(
    obstacle: Obstacle,
    player: Player,
): void {
    const playerBox = player.getHitbox();
    const obstacleBox = obstacle.getHitbox();

    const overlapsVertically =
        Math.abs(playerBox.y - obstacleBox.y) <
        (playerBox.height + obstacleBox.height) / 2;

    if (!overlapsVertically) {
        return;
    }

    const gap =
        Math.abs(playerBox.x - obstacleBox.x) -
        (playerBox.width + obstacleBox.width) / 2;

    obstacle.closestLaneGap = Math.min(
        obstacle.closestLaneGap,
        gap,
    );
}

/**
 * Tests one obstacle and credits a near miss if it qualifies.
 *
 * @returns true when a near miss was credited this call.
 */
export function evaluateNearMiss(
    obstacle: Obstacle,
    player: Player,
): boolean {
    if (obstacle.hasScoredNearMiss) {
        return false;
    }

    /*
     * A block is judged on the closest the ghost came to it while it was
     * passing, not on where the ghost happened to be at the single frame it
     * crosses the anchor. A lane change is fast: by that frame the ghost is
     * long gone, so a check made only then could never fire.
     */
    if (obstacle.type === 'block') {
        trackLaneGap(obstacle, player);
    }

    if (!hasPassedAnchor(obstacle)) {
        return false;
    }

    /*
     * Whatever the outcome, this obstacle is now behind the player and must
     * never be reconsidered. Marking before the proximity test is what makes
     * repeat triggering structurally impossible.
     */
    obstacle.hasScoredNearMiss = true;

    /*
     * An obstacle that made contact never counts - including one ploughed
     * through during invincibility, which is flagged the same way. Near misses
     * are otherwise allowed while invincible: dodging is still dodging.
     */
    if (obstacle.hasHitPlayer) {
        return false;
    }

    const scale = getGameplayScale(mainCanvasSize.x);

    if (obstacle.type === 'block') {
        /*
         * Horizontal squeeze. Parked in an adjacent lane the gap is roughly
         * 190px, far outside the threshold, so this can only be earned by
         * cutting a lane change fine. Infinity - never overlapped vertically,
         * as when jumping over - never qualifies.
         */
        return (
            obstacle.closestLaneGap <=
            NEAR_MISS_GAP_LANE * scale
        );
    }

    if (obstacle.type === 'high') {
        if (player.verticalState !== 'high') {
            return false;
        }
    } else if (player.verticalState !== 'low') {
        return false;
    }

    /* Only an obstacle that was actually in the way can be a close call. */
    if (!isInPlayersLane(obstacle, player)) {
        return false;
    }

    /*
     * Jump or slide: judged on timing, not distance.
     *
     * Either is cleared by being in the matching state while the obstacle
     * passes, so what makes a clear close is how little spare time the action
     * had: how long it had been running when the obstacle arrived, or how long
     * it still had to run once the obstacle had gone. The smaller of the two
     * is the slack.
     *
     * Distance cannot say this. A slide drops the ghost a fixed 52px below the
     * bar however it was timed, so the gap between the boxes was always the
     * same and every slide counted as a near miss.
     */
    const timing = player.getActionTiming();

    if (!timing) {
        return false;
    }

    /*
     * The seconds the obstacle spends in the danger zone either side of the
     * moment it crosses the anchor: half the heights of the two boxes it
     * would otherwise collide with, at the obstacle's speed.
     */
    const obstacleBox = obstacle.getHitbox();

    const halfWindow =
        (obstacleBox.height + PLAYER_STANDING_HEIGHT * scale) /
        2 /
        obstacle.getSpeed();

    const slack =
        Math.min(timing.elapsed, timing.remaining) - halfWindow;

    return slack <= NEAR_MISS_TIME_SLACK;
}

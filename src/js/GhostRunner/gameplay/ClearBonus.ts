import type { Obstacle } from '../entities/Obstacle';
import type { Player } from '../entities/Player';

import { mainCanvasSize } from 'littlejsengine';

import { getGameplayScale, getPlayerBaseY } from '../core/Constants';
import { PLAYER_STANDING_HEIGHT } from '../entities/Player';

import { hasPassedAnchor, isInPlayersLane } from './NearMiss';

/**
 * Whether the obstacle has fully left the zone where it could still hit a
 * standing ghost: past the anchor by half the two boxes' heights, which is how
 * far its trailing edge has to travel to clear the ghost.
 */
function hasLeftDangerZone(obstacle: Obstacle): boolean {
    const scale = getGameplayScale(mainCanvasSize.x);

    const halfWindow =
        (obstacle.getHitbox().height + PLAYER_STANDING_HEIGHT * scale) / 2;

    return (
        obstacle.getScreenPosition().y >
        getPlayerBaseY(mainCanvasSize.y) + halfWindow + 2
    );
}

/**
 * The jump/slide clear bonus.
 *
 * Getting past a hurdle by jumping it, or past an overhead bar by sliding
 * under it, pays CLEAR_BONUS_COINS. Without it a jump or slide was only a way
 * to avoid a hit; with it, a hurdle in your lane is something to go for.
 *
 * It is judged in two steps, because a move is only a clean vault if it holds
 * all the way past:
 *
 * 1. When the obstacle crosses the player's anchor line (the same moment a
 *    near miss is judged) it must be a jump or slide obstacle, in the ghost's
 *    lane, not already hit, with the ghost in the matching state - jumping for
 *    a hurdle, sliding for an overhead bar. If so it is marked as a vault in
 *    progress.
 * 2. The bonus is paid once the obstacle has fully left the ghost's danger
 *    zone WITHOUT hitting it. Paying at step 1 would hand out coins to a
 *    ghost that then landed on the obstacle's far half and lost a life.
 *
 * Standing in another lane while a hurdle passes, or changing lane to avoid
 * it, pays nothing: the point is to do the move, not to dodge.
 */

/**
 * @returns true when the clear bonus is due for this obstacle this call.
 */
export function evaluateClear(
    obstacle: Obstacle,
    player: Player,
): boolean {
    if (obstacle.type === 'block' || obstacle.clearPhase === 2) {
        return false;
    }

    if (obstacle.clearPhase === 0) {
        if (!hasPassedAnchor(obstacle)) {
            return false;
        }

        const vaulting =
            !obstacle.hasHitPlayer &&
            isInPlayersLane(obstacle, player) &&
            (obstacle.type === 'high'
                ? player.verticalState === 'high'
                : player.verticalState === 'low');

        /* Not a vault: nothing more to decide about this obstacle. */
        obstacle.clearPhase = vaulting ? 1 : 2;

        return false;
    }

    /* A vault in progress: see it through. */
    if (!hasLeftDangerZone(obstacle)) {
        return false;
    }

    obstacle.clearPhase = 2;

    return !obstacle.hasHitPlayer;
}

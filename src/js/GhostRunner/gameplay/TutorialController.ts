import { mainCanvasSize } from 'littlejsengine';

import type { Obstacle } from '../entities/Obstacle';
import type { Player } from '../entities/Player';

import { getPlayerBaseY } from '../core/Constants';
import type { GameWorld } from './GameWorld';
import type { PatternObstacle } from './ObstaclePatterns';
import {
    clearTutorialCompleted,
    hasCompletedTutorial,
    saveTutorialCompleted,
} from '../storage/TutorialStorage';

/**
 * First-run tutorial.
 *
 * The tutorial is the opening of a real run, not a separate mode. While it is
 * active it switches GameWorld's random generator off and spawns one lesson at
 * a time through the normal spawn path, watching the player's actual state to
 * decide whether each lesson was passed. When the last lesson is passed it
 * switches the generator back on and steps aside - the run simply continues.
 *
 * A lesson is forgiving by design: Game.ts does not take a life for a hit
 * while the tutorial is active, and a failed lesson is just spawned again once
 * the track is clear. Nothing can get stuck - every attempt resolves when its
 * obstacles have passed the player.
 *
 * It teaches before it tests: the jump and slide cues are shown on an empty
 * track first, and the cue pulses when the obstacle is close enough that now
 * is the moment to act.
 */

export type TutorialStage =
    | 'laneChange'
    | 'jump'
    | 'slide'
    | 'complete';

export type TutorialLesson = Exclude<TutorialStage, 'complete'>;

const LESSONS: readonly TutorialLesson[] = [
    'laneChange',
    'jump',
    'slide',
];

/**
 * - waiting  the lead-in before the first lesson, or the breather after a
 *            passed one while its feedback is on screen
 * - demo     the lesson's cue is up but its obstacles are not spawned yet;
 *            they spawn once the cue has had its time and the track is clear
 * - active   the lesson's obstacles are on the track
 */
type LessonPhase = 'waiting' | 'demo' | 'active';

export interface TutorialPrompt {
    lesson: TutorialLesson;

    /** Seconds the prompt has been on screen. */
    age: number;

    /** The lesson's obstacle is close: act now. */
    urgent: boolean;

    /** Failed attempts at this lesson so far. */
    retries: number;

    /** Seconds since the last failed attempt. */
    retryAge: number;
}

/**
 * Brief confirmation after a passed lesson. `ready` marks the last one, the
 * hand-off into the normal run.
 */
export interface TutorialFeedback {
    kind: 'good' | 'ready';

    /** Seconds the feedback has been on screen. */
    age: number;

    /** Seconds it stays on screen in total. */
    duration: number;
}

/** Everything the tutorial overlay draws, for one frame. */
export interface TutorialOverlay {
    prompt: TutorialPrompt | null;

    feedback: TutorialFeedback | null;

    lessonsCompleted: number;

    lessonCount: number;
}

/* =====================================================================
 * TIMING
 * ===================================================================== */

/** Running time before the first lesson. */
const LEAD_IN_DELAY = 1.0;

/**
 * Seconds a jump or slide cue is shown on an empty track before its
 * obstacles spawn, the first time the lesson is offered.
 *
 * The lane-change cue has no demo: moving early is harmless, and the crate is
 * placed in whichever lane the player is in when it spawns.
 */
const FIRST_DEMO_DURATION = 1.0;

/** Shorter demo before a failed lesson is tried again. */
const RETRY_DEMO_DURATION = 0.5;

/** How long the GOOD! confirmation shows - also the pause between lessons. */
const GOOD_DURATION = 0.7;

/** How long READY! shows. The normal run is already under way beneath it. */
const READY_DURATION = 1.1;

/**
 * Seconds before the obstacle reaches the player at which the cue starts
 * pulsing. Leaves time to react and still have the jump or slide cover the
 * whole overlap.
 */
const URGENT_LEAD_TIME = 0.5;

const NEXT_STAGE: Record<TutorialLesson, TutorialStage> = {
    laneChange: 'jump',
    jump: 'slide',
    slide: 'complete',
};

/** A full row of one obstacle type, so the only way past is the action. */
function fullRow(
    type: 'high' | 'low',
): PatternObstacle[] {
    return [0, 1, 2].map((lane) => ({
        lane: lane as PatternObstacle['lane'],
        type,
        offset: 0,
    }));
}

/**
 * Whether an obstacle is behind the player and out of collision range.
 *
 * Judging a lesson only after this - rather than when the obstacle crosses the
 * player - is what stops a too-early jump from being called a pass and then
 * clipping the obstacle on the way down.
 */
function hasCleared(
    obstacle: Obstacle,
): boolean {
    return (
        obstacle.y > getPlayerBaseY(mainCanvasSize.y) &&
        !obstacle.canCollide()
    );
}

export class TutorialController {
    private readonly world: GameWorld;

    private readonly player: Player;

    private stage: TutorialStage = 'complete';

    private phase: LessonPhase = 'waiting';

    private phaseTimer = 0;

    /** Obstacles of the current or most recent failed attempt. */
    private lessonObstacles: Obstacle[] = [];

    /** The lane the lane-change lesson's block was placed in. */
    private lessonLane = 1;

    /** Whether the taught action has been seen during the current attempt. */
    private actionSeen = false;

    private prompt: TutorialPrompt | null = null;

    private feedback: TutorialFeedback | null = null;

    /**
     * Remembered in memory too, so completing the tutorial sticks for the
     * session even when storage is unavailable.
     */
    private completed = hasCompletedTutorial();

    constructor(
        world: GameWorld,
        player: Player,
    ) {
        this.world = world;
        this.player = player;
    }

    /**
     * Called at the start of every run, after the world and player reset.
     *
     * Does nothing once the tutorial has been completed, leaving the run to the
     * generator from the first frame.
     */
    start(): void {
        this.lessonObstacles = [];
        this.prompt = null;
        this.feedback = null;

        if (this.completed) {
            this.stage = 'complete';

            return;
        }

        this.stage = 'laneChange';

        this.world.setGeneratorEnabled(false);

        this.enterWaiting(LEAD_IN_DELAY);
    }

    isActive(): boolean {
        return this.stage !== 'complete';
    }

    /**
     * What the overlay should draw, or null once the tutorial and its final
     * READY! are both over - from then on nothing of it is drawn again.
     */
    getOverlay(): TutorialOverlay | null {
        if (!this.isActive() && !this.feedback) {
            return null;
        }

        return {
            prompt: this.prompt,
            feedback: this.feedback,
            lessonsCompleted:
                this.stage === 'complete'
                    ? LESSONS.length
                    : LESSONS.indexOf(this.stage),
            lessonCount: LESSONS.length,
        };
    }

    /**
     * Development helper: shows the tutorial again from the next run.
     */
    forgetCompletion(): void {
        this.completed = false;

        clearTutorialCompleted();
    }

    /**
     * Runs after the collision sweep, so a hit taken this frame is already
     * flagged on the obstacle.
     */
    update(dt: number): void {
        /*
         * Feedback outlives the tutorial itself: READY! is still fading out
         * while the normal run is already under way.
         */
        if (this.feedback) {
            this.feedback.age += dt;

            if (this.feedback.age >= this.feedback.duration) {
                this.feedback = null;
            }
        }

        if (this.stage === 'complete') {
            return;
        }

        if (this.prompt) {
            this.prompt.age += dt;
            this.prompt.retryAge += dt;
        }

        if (this.phase === 'waiting') {
            this.updateWaiting(dt);

            return;
        }

        if (this.phase === 'demo') {
            this.updateDemo(dt);

            return;
        }

        this.updateActive();
    }

    /* =================================================================
     * PHASES
     * ================================================================= */

    private enterWaiting(delay: number): void {
        this.phase = 'waiting';

        this.phaseTimer = delay;
    }

    private updateWaiting(dt: number): void {
        this.phaseTimer -= dt;

        if (this.phaseTimer > 0) {
            return;
        }

        const lesson = this.stage as TutorialLesson;

        this.enterDemo(
            lesson === 'laneChange' ? 0 : FIRST_DEMO_DURATION,
        );
    }

    /**
     * Puts the lesson's cue up. A retry keeps the prompt that is already up
     * rather than flashing it again.
     */
    private enterDemo(duration: number): void {
        const lesson = this.stage as TutorialLesson;

        if (this.prompt?.lesson !== lesson) {
            this.prompt = {
                lesson,
                age: 0,
                urgent: false,
                retries: 0,
                retryAge: 0,
            };
        }

        this.prompt.urgent = false;

        this.phase = 'demo';

        this.phaseTimer = duration;
    }

    /**
     * Holds the attempt until the cue has had its time and a failed
     * attempt's obstacles are gone. Waiting for the track to clear means a
     * retry can never share the screen with the attempt it replaces.
     */
    private updateDemo(dt: number): void {
        this.phaseTimer -= dt;

        if (
            this.phaseTimer > 0 ||
            !this.lessonObstacles.every(hasCleared)
        ) {
            return;
        }

        this.startAttempt(this.stage as TutorialLesson);
    }

    private startAttempt(lesson: TutorialLesson): void {
        /*
         * The block goes wherever the player is now, so it always demands a
         * move regardless of which lane they drifted to.
         */
        this.lessonLane = this.player.targetLane;

        this.lessonObstacles =
            this.world.spawnScriptedObstacles(
                this.buildLesson(lesson),
            );

        this.actionSeen = false;

        this.phase = 'active';
    }

    private updateActive(): void {
        const lesson = this.stage as TutorialLesson;

        if (this.isPerformingAction(lesson)) {
            this.actionSeen = true;
        }

        if (
            this.lessonObstacles.some(
                (obstacle) => obstacle.hasHitPlayer,
            )
        ) {
            this.failAttempt();

            return;
        }

        if (
            lesson === 'laneChange' &&
            this.hasSettledOutOfLessonLane()
        ) {
            this.completeLesson(lesson);

            return;
        }

        if (!this.lessonObstacles.every(hasCleared)) {
            this.updateUrgency(lesson);

            return;
        }

        /*
         * Cleared without a hit. That should only be possible by doing the
         * action, but the lesson is only passed if the action was actually
         * seen - otherwise it is simply offered again.
         */
        if (this.actionSeen) {
            this.completeLesson(lesson);
        } else {
            this.failAttempt();
        }
    }

    /* =================================================================
     * LESSONS
     * ================================================================= */

    private buildLesson(
        lesson: TutorialLesson,
    ): PatternObstacle[] {
        if (lesson === 'laneChange') {
            return [
                {
                    lane: this.player.targetLane,
                    type: 'block',
                    offset: 0,
                },
            ];
        }

        return fullRow(lesson === 'jump' ? 'high' : 'low');
    }

    private isPerformingAction(
        lesson: TutorialLesson,
    ): boolean {
        if (lesson === 'laneChange') {
            return this.player.targetLane !== this.lessonLane;
        }

        if (lesson === 'jump') {
            return this.player.verticalState === 'high';
        }

        return this.player.verticalState === 'low';
    }

    /**
     * The lane change is passed the moment the player has finished moving
     * into another lane, rather than when the block goes by, so the prompt
     * clears as soon as the move is made. Once settled elsewhere the block
     * can no longer reach them.
     */
    private hasSettledOutOfLessonLane(): boolean {
        return (
            this.actionSeen &&
            this.player.lane === this.player.targetLane &&
            this.player.lane !== this.lessonLane
        );
    }

    /**
     * Flags the cue as urgent while the lesson's obstacle is about to reach
     * the player and they are not already doing the action.
     *
     * Measured between the real hitboxes, so it tracks the actual moment of
     * contact for every obstacle type and viewport size.
     */
    private updateUrgency(lesson: TutorialLesson): void {
        if (!this.prompt) {
            return;
        }

        if (this.isPerformingAction(lesson)) {
            this.prompt.urgent = false;

            return;
        }

        const playerHitbox = this.player.getHitbox();

        const leadDistance =
            this.world.speed * URGENT_LEAD_TIME;

        this.prompt.urgent = this.lessonObstacles.some(
            (obstacle) => {
                if (obstacle.hasHitPlayer || hasCleared(obstacle)) {
                    return false;
                }

                const hitbox = obstacle.getHitbox();

                const gap =
                    playerHitbox.y -
                    hitbox.y -
                    (playerHitbox.height + hitbox.height) / 2;

                return gap <= leadDistance;
            },
        );
    }

    private failAttempt(): void {
        if (this.prompt) {
            this.prompt.retries += 1;
            this.prompt.retryAge = 0;
        }

        this.enterDemo(RETRY_DEMO_DURATION);
    }

    private completeLesson(lesson: TutorialLesson): void {
        this.prompt = null;

        /*
         * A passed attempt's obstacles can no longer fail anything, so the
         * next lesson does not wait for them to leave the screen.
         */
        this.lessonObstacles = [];

        this.stage = NEXT_STAGE[lesson];

        if (this.stage === 'complete') {
            this.feedback = {
                kind: 'ready',
                age: 0,
                duration: READY_DURATION,
            };

            this.finish();

            return;
        }

        this.feedback = {
            kind: 'good',
            age: 0,
            duration: GOOD_DURATION,
        };

        this.enterWaiting(GOOD_DURATION);
    }

    /**
     * Hands the run back to the generator.
     *
     * Nothing is reset: the player, the world and the score carry straight on,
     * and the generator starts from its normal opening beat - which is the
     * pause READY! is shown in.
     */
    private finish(): void {
        this.completed = true;

        saveTutorialCompleted();

        this.world.setGeneratorEnabled(true);
    }
}

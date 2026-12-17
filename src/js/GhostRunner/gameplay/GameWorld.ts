import { mainCanvasSize } from 'littlejsengine';

import {
    Obstacle,
    OBSTACLE_VARIANT_COUNTS,
    type ObstacleType,
} from '../entities/Obstacle';
import { Pickup } from '../entities/Pickup';

import { planPickups } from './CoinPlanner';
import {
    BOUNTY_CHANCE,
    getGameplayScale,
    getJumpHeight,
    TEMPO_BASE,
    TEMPO_ENDURANCE_GAIN,
    TEMPO_RAMP_GAIN,
    WORLD_BASE_SPEED,
} from '../core/Constants';
import {
    RunEvents,
    type RunEventChange,
} from './RunEvents';
import {
    getPatternLength,
    getRandomPattern,
    getTransitionGap,
    resetPatternHistory,
    type ObstaclePattern,
    type PatternObstacle,
} from './ObstaclePatterns';

/* =====================================================================
 * DIFFICULTY TUNING
 * ===================================================================== */

const BASE_SPEED = WORLD_BASE_SPEED;

/** Speed added across the opening ramp. */
const RAMP_SPEED_GAIN = 160;

/** Further speed added across the endurance curve, on top of the ramp. */
const ENDURANCE_SPEED_GAIN = 130;

const BASE_SPAWN_INTERVAL = 1.1;

const RAMP_SPAWN_GAIN = 0.36;

const ENDURANCE_SPAWN_GAIN = 0.2;

/**
 * Hard floor on the spawn interval, so the track stays readable. Exported for anything that needs the fastest
 * possible spawn rate, such as working out the highest score a run could plausibly reach.
 */
export const MIN_SPAWN_INTERVAL = 0.66;

/** How quickly the tempo eases toward its target, per second. */
const TEMPO_EASE_RATE = 2.5;

/**
 * Distance over which the opening ramp reaches full difficulty - about 30
 * seconds of running at the faster pace. The run now opens quicker, so the
 * ramp is shorter than the 15000 it used to be.
 */
const RAMP_DISTANCE = 10000;

/**
 * Scale of the endurance curve.
 *
 * Larger means a slower late-game climb. At this value a run reaches roughly
 * half of the remaining headroom about 70 seconds after the ramp completes.
 */
const ENDURANCE_DISTANCE = 60000;

/**
 * How much of a pattern's authored duration is enforced at full difficulty.
 *
 * Long patterns stay readable, but late in a run they are allowed to crowd in
 * a little rather than keeping their full leisurely spacing.
 */
const MIN_DURATION_FACTOR = 0.8;

/** Delay before the first generated pattern of a run. */
const FIRST_SPAWN_DELAY = 0.7;

/** Patterns spawn just above the visible screen. */
const SPAWN_Y = -100;

/**
 * Ceiling on world speed during a Monster Mash.
 *
 * The obstacle patterns were authored against the normal speed curve, which
 * tops out near 560. The event pushes past that, but not by enough to make a
 * late-run pattern unfair.
 */
const MAX_EVENT_SPEED = 760;

export class GameWorld {
    obstacles: Obstacle[] = [];

    /**
     * Coins and Soul Flames currently in the world.
     *
     * Deliberately alongside the obstacles rather than in a separate system:
     * they are produced by spawnPattern() from the same pattern, share the
     * same world Y axis, and are culled by the same rule.
     */
    pickups: Pickup[] = [];

    /** Total distance travelled. */
    distance = 0;

    /** Obstacle movement speed in pixels/second. */
    speed = BASE_SPEED;

    /**
     * How much faster than real time the simulation should run this frame.
     * Game.ts multiplies its fixed timestep by this. 1 while the tutorial's
     * hand-placed lessons run, easing up to the run's pace afterwards.
     */
    tempo = 1;

    /**
     * Opening ramp, 0 to 1.
     *
     * Drives the obstacle pattern mix. Reaches 1 after RAMP_DISTANCE and then
     * stays there - the pattern tiers have nothing further to unlock.
     */
    difficulty = 0;

    /**
     * Endurance curve, 0 to 1, asymptotic.
     *
     * Begins at 0 exactly where the ramp finishes and keeps climbing for the
     * rest of the run, which is what stops difficulty from flatlining. It
     * approaches 1 without reaching it, so speed and spawn rate stay bounded.
     */
    endurance = 0;

    /** Scheduled mid-run events: coin rushes and speed-ups. */
    readonly events = new RunEvents();

    /**
     * The event that started or ended during the latest update, if any, so the
     * game can announce it. Cleared at the start of every update.
     */
    eventChange: RunEventChange | null = null;

    /** The look each obstacle type last wore, so a look never repeats back to back. */
    private readonly lastVariant: Record<ObstacleType, number> = {
        block: -1,
        high: -1,
        low: -1,
    };

    private spawnTimer = 0;

    private nextSpawnTime = FIRST_SPAWN_DELAY;

    /**
     * Whether the random pattern generator - and with it the difficulty
     * progression - is running.
     *
     * The first-run tutorial switches it off while it places its own teaching
     * obstacles, then back on. Distance only accumulates while it is on, so
     * normal play starts at difficulty 0 exactly as a run without a tutorial
     * does.
     */
    private generatorEnabled = true;

    /** The pattern last placed, for judging the next one against. */
    private previousPattern: ObstaclePattern | null = null;

    /** A pattern chosen for the next slot and waiting for room. */
    private pendingPattern: ObstaclePattern | null = null;

    update(dt: number): void {
        /*
         * =====================================================
         * DISTANCE AND DIFFICULTY
         * =====================================================
         */

        this.eventChange = null;

        if (this.generatorEnabled) {
            this.distance +=
                this.speed * dt;

            /*
             * Events only run while the generator does, so the first-run
             * tutorial is never interrupted by one.
             */
            this.eventChange = this.events.update(dt);
        }

        /*
         * The ramp follows a smoothstep rather than a straight line: the first
         * stretch stays forgiving, the middle climbs steadily - which is where
         * the speed-up is most noticeable - and it levels off into the
         * endurance curve with no kink, since both start flat at the join.
         */
        const rampProgress = Math.min(
            1,
            this.distance / RAMP_DISTANCE,
        );

        this.difficulty =
            rampProgress *
            rampProgress *
            (3 - 2 * rampProgress);

        /*
         * The endurance curve only starts once the ramp is done, so the two
         * never stack at the beginning of a run.
         *
         * 1 - e^-x is continuous at the junction (it is 0 there) and its slope
         * is far gentler than the ramp's, so difficulty never jumps - it just
         * keeps creeping.
         */
        const enduranceDistance = Math.max(
            0,
            this.distance - RAMP_DISTANCE,
        );

        this.endurance =
            1 -
            Math.exp(
                -enduranceDistance /
                    ENDURANCE_DISTANCE,
            );

        /*
         * =====================================================
         * SPEED
         * =====================================================
         */

        const normalSpeed =
            BASE_SPEED +
            this.difficulty * RAMP_SPEED_GAIN +
            this.endurance * ENDURANCE_SPEED_GAIN;

        const eventBonus = this.events.getSpeedBonus();

        this.updateTempo(dt);

        this.speed =
            eventBonus > 0
                ? Math.min(
                      normalSpeed * (1 + eventBonus),
                      Math.max(normalSpeed, MAX_EVENT_SPEED),
                  )
                : normalSpeed;

        /*
         * =====================================================
         * UPDATE OBSTACLES
         * =====================================================
         */

        /*
         * Everything on the track moves at the world's current speed, not the
         * speed it spawned with. That keeps the gaps between patterns constant
         * as the speed changes, so a speed-up never closes a gap that was
         * authored to be fair.
         */
        for (
            const obstacle of
            this.obstacles
        ) {
            obstacle.setSpeed(this.speed);

            obstacle.update(dt);
        }

        this.obstacles =
            this.obstacles.filter(
                (obstacle) =>
                    !obstacle.isOffScreen(),
            );

        /*
         * =====================================================
         * UPDATE PICKUPS
         * =====================================================
         */

        for (
            const pickup of
            this.pickups
        ) {
            pickup.setSpeed(this.speed);

            pickup.update(dt);
        }

        this.pickups =
            this.pickups.filter(
                (pickup) =>
                    !pickup.collected &&
                    !pickup.isOffScreen(),
            );

        /*
         * =====================================================
         * SPAWNING
         * =====================================================
         */

        if (!this.generatorEnabled) {
            return;
        }

        this.spawnTimer += dt;

        if (
            this.spawnTimer <
            this.nextSpawnTime
        ) {
            return;
        }

        /*
         * The next pattern is chosen once, when its slot comes up, and then
         * held until it can be placed fairly after the previous one.
         */
        this.pendingPattern ??= getRandomPattern(
            this.difficulty,
        );

        if (
            this.spawnTimer <
            this.getTransitionTime(this.pendingPattern)
        ) {
            return;
        }

        this.spawnPattern(this.pendingPattern);

        this.pendingPattern = null;

        this.spawnTimer = 0;
    }

    private updateTempo(dt: number): void {
        const target = this.generatorEnabled
            ? TEMPO_BASE +
              this.difficulty * TEMPO_RAMP_GAIN +
              this.endurance * TEMPO_ENDURANCE_GAIN
            : 1;

        this.tempo +=
            (target - this.tempo) *
            Math.min(1, TEMPO_EASE_RATE * dt);
    }

    /**
     * Seconds after the previous spawn at which `next` may be placed so the
     * clear time between the two meets getTransitionGap(). Usually less than
     * the normal schedule, in which case it changes nothing.
     */
    private getTransitionTime(
        next: ObstaclePattern,
    ): number {
        const previous = this.previousPattern;

        if (!previous) {
            return 0;
        }

        /*
         * The previous pattern's last row trails its first by its length, so
         * it reaches the player that much later than the spawn.
         */
        return (
            getTransitionGap(previous, next) +
            getPatternLength(previous) / this.speed
        );
    }

    private spawnPattern(
        pattern: ObstaclePattern,
    ): void {
        this.previousPattern = pattern;

        this.spawnObstacles(pattern.obstacles);

        /*
         * Pickups come from the same spawn event, planned against the pattern
         * that was just placed. There is no second spawner.
         */
        for (
            const pickup of
            planPickups(pattern, {
                baseY: SPAWN_Y,
                speed: this.speed,
                scale: getGameplayScale(
                    mainCanvasSize.x,
                ),
                jumpHeight: getJumpHeight(
                    mainCanvasSize.y,
                ),
                lineChance:
                    this.events.getLineChance() ??
                    undefined,
                extraCoins: this.events.getExtraCoins(),
                bountyChance:
                    BOUNTY_CHANCE *
                    this.events.getBountyFactor(),
            })
        ) {
            this.pickups.push(pickup);
        }

        this.scheduleNextSpawn(pattern.duration);
    }

    /**
     * Chooses when the next pattern may spawn.
     *
     * Two constraints, whichever is longer:
     *
     * 1. The difficulty interval, which tightens from 1.25s toward 0.72s as
     *    the run progresses.
     * 2. The pattern's own authored duration, so a long multi-stage pattern is
     *    never overlapped by the next one.
     *
     * A third, which depends on what comes next, is applied when the next
     * pattern is chosen: see getTransitionTime().
     */
    private scheduleNextSpawn(
        patternDuration: number,
    ): void {
        const difficultyInterval = Math.max(
            MIN_SPAWN_INTERVAL,
            BASE_SPAWN_INTERVAL -
                this.difficulty * RAMP_SPAWN_GAIN -
                this.endurance * ENDURANCE_SPAWN_GAIN,
        );

        /*
         * Late in a run the authored spacing is compressed slightly, so long
         * patterns still contribute pressure instead of becoming a rest.
         */
        const durationFactor =
            1 -
            (1 - MIN_DURATION_FACTOR) *
                this.endurance;

        this.nextSpawnTime = Math.max(
            difficultyInterval,
            patternDuration * durationFactor,
        );
    }

    private spawnObstacles(
        patternObstacles: readonly PatternObstacle[],
    ): Obstacle[] {
        const spawned: Obstacle[] = [];

        /*
         * One look per obstacle type per pattern, so a row of jump hurdles is
         * one clean row rather than a mismatched mix, while the next pattern
         * still looks different.
         */
        const variants = new Map<ObstacleType, number>();

        for (
            const patternObstacle of
            patternObstacles
        ) {
            if (!variants.has(patternObstacle.type)) {
                variants.set(
                    patternObstacle.type,
                    this.pickVariant(patternObstacle.type),
                );
            }

            /*
             * The offset in ObstaclePatterns is already measured in pixels.
             *
             * DO NOT multiply it by speed.
             */
            const obstacle = new Obstacle(
                patternObstacle.lane,
                patternObstacle.type,
                SPAWN_Y - patternObstacle.offset,
                this.speed,
                variants.get(patternObstacle.type),
            );

            this.obstacles.push(obstacle);

            spawned.push(obstacle);
        }

        return spawned;
    }

    /** A random look for this type that differs from the last one it wore. */
    private pickVariant(type: ObstacleType): number {
        const last = this.lastVariant[type];
        const count = OBSTACLE_VARIANT_COUNTS[type];

        /* Draw from the looks other than the last, then skip over it. */
        let variant = Math.floor(
            Math.random() * (last < 0 ? count : count - 1),
        );

        if (last >= 0 && variant >= last) {
            variant++;
        }

        this.lastVariant[type] = variant;

        return variant;
    }

    /**
     * Places obstacles chosen by someone other than the generator.
     *
     * Used by the tutorial while the generator is off. Shares the normal spawn
     * path, so the obstacles are ordinary in every respect; it just skips
     * pickups and scheduling, which belong to generated patterns.
     */
    spawnScriptedObstacles(
        patternObstacles: readonly PatternObstacle[],
    ): Obstacle[] {
        return this.spawnObstacles(patternObstacles);
    }

    setGeneratorEnabled(enabled: boolean): void {
        /*
         * Resuming starts from the same opening beat as a fresh run, so the
         * first generated pattern arrives after a short, familiar pause.
         */
        if (enabled && !this.generatorEnabled) {
            this.spawnTimer = 0;

            this.nextSpawnTime = FIRST_SPAWN_DELAY;

            this.previousPattern = null;

            this.pendingPattern = null;
        }

        this.generatorEnabled = enabled;
    }

    getObstacles(): Obstacle[] {
        return this.obstacles;
    }

    getPickups(): Pickup[] {
        return this.pickups;
    }

    reset(): void {
        this.obstacles = [];

        this.pickups = [];

        this.distance = 0;

        this.speed = BASE_SPEED;

        this.tempo = 1;

        this.difficulty = 0;

        this.endurance = 0;

        this.events.reset();

        this.eventChange = null;

        this.lastVariant.block = -1;
        this.lastVariant.high = -1;
        this.lastVariant.low = -1;

        this.spawnTimer = 0;

        this.nextSpawnTime = FIRST_SPAWN_DELAY;

        this.generatorEnabled = true;

        this.previousPattern = null;

        this.pendingPattern = null;

        resetPatternHistory();
    }
}

// RENDERING LAYER
// Turns gameplay events into visual effects. Reads the player, world and
// tutorial feedback but never writes to them, so no effect can change
// collision, movement, scoring or timing.

import { mainCanvasSize } from 'littlejsengine';

import type { Lane, VerticalState } from '../../core/types';
import type { Obstacle, ObstacleType } from '../../entities/Obstacle';
import type { Pickup } from '../../entities/Pickup';
import type { Player } from '../../entities/Player';
import type { GameWorld } from '../../gameplay/GameWorld';
import type {
    RunEventChange,
    RunEventKind,
} from '../../gameplay/RunEvents';
import type { TutorialFeedback } from '../../gameplay/TutorialController';

import {
    clamp,
    getGameplayScale,
    getPlayerBaseY,
    getRoadWidth,
    WORLD_BASE_SPEED,
} from '../../core/Constants';

import { getHudAnchors } from '../../ui/HUD';

import { VFX_TONES, type Tone } from './VfxPalette';
import * as P from './VfxPresets';
import {
    ScoreMilestoneTracker,
    type ScoreMilestone,
} from './ScoreMilestones';
import {
    VfxSystem,
    type BurstPreset,
    type FloatingText,
} from './VfxSystem';

/** What the game tells the effects about the current frame. */
export interface VfxFrame {
    score: number;
    tutorialActive: boolean;
    tutorialFeedback: TutorialFeedback | null;
}

/** Horizontal and vertical stretch for the ghost, 1 when at rest. */
export interface PlayerStretch {
    x: number;
    y: number;
}

/*
 * Durations of the ghost's squash and stretch, in seconds. All short enough
 * to read as snap rather than wobble.
 */
const LANE_STRETCH_TIME = 0.14;
const TAKEOFF_STRETCH_TIME = 0.12;
const LANDING_SQUASH_TIME = 0.16;

/** Seconds between trail particles while airborne or sliding. */
const JUMP_TRAIL_INTERVAL = 0.07;
const SLIDE_TRAIL_INTERVAL = 0.08;

/** Coins collected closer together than this share one sparkle budget. */
const COIN_CHAIN_WINDOW = 0.1;

/** A "+N" label keeps counting while coins keep coming within this time. */
const COIN_TEXT_MERGE_TIME = 0.5;

/**
 * Near misses this close together form a chain, and each one in a chain is
 * a little more spectacular than the last: CLOSE!, CLOSE! x2, CLOSE! x3...
 * The label updates in place, so a chain is one growing label, not a pile.
 */
const NEAR_MISS_CHAIN_WINDOW = 2.5;

/** Chain length past which the effect stops growing. */
const NEAR_MISS_CHAIN_CAP = 5;

/**
 * Every time the existing speed curve gains this much, a short rush of speed
 * lines marks it, so the player sees the moment the run gets faster.
 */
const SPEED_BAND = 40;

/** Speed lines in one surge. */
const SPEED_SURGE_LINES = 8;

/**
 * Priority of the label under the ghost - a more important one replaces a
 * less important one rather than stacking on it.
 */
const TEXT_PRIORITY = {
    coin: 0,
    nearMiss: 1,
    multiplier: 2,
} as const;

/** Ambient particles per second, at the start and at full intensity. */
const AMBIENT_RATE_MIN = 2.2;
const AMBIENT_RATE_MAX = 5.2;

/** Ceiling on live ambient particles, at the start and at full intensity. */
const AMBIENT_CAP_MIN = 18;
const AMBIENT_CAP_MAX = 30;

/** Intensity above which speed lines begin. */
const SPEED_LINE_THRESHOLD = 0.35;

/** Run-start world speed, the reference for speed-scaled streaks. */
const BASE_SPEED = WORLD_BASE_SPEED;

/** How each event is announced: its banner, its coin note, its colours. */
const EVENT_BANNERS: Record<
    RunEventKind,
    { title: string; note: string; tone: Tone; core: Tone }
> = {
    coinRush: {
        title: 'GOLD RUSH!',
        note: 'GOLD x2',
        tone: VFX_TONES.lime,
        core: VFX_TONES.limeCore,
    },
    monsterMash: {
        title: 'MONSTER MASH!',
        note: 'GOLD x3 - HOLD ON!',
        tone: VFX_TONES.magenta,
        core: VFX_TONES.magentaCore,
    },
};

/** Seconds between wisps of mist rolling over the roadside. */
const MIST_GAP: readonly [number, number] = [1.4, 2.6];

function between(range: readonly [number, number]): number {
    return range[0] + Math.random() * (range[1] - range[0]);
}

/** Font unit, matching the tutorial and overlay text. */
function textUnit(): number {
    return clamp(mainCanvasSize.y * 0.055, 16, 34);
}

export class GameVfx {
    private readonly system = new VfxSystem();

    private readonly milestones = new ScoreMilestoneTracker();

    private readonly player: Player;

    private readonly world: GameWorld;

    /* Player state seen last frame, to detect transitions. */
    private lastTargetLane: Lane = 1;
    private lastVerticalState: VerticalState = 'normal';

    private trailTimer = 0;
    private ambientTimer = 0;
    private speedLineTimer = 0;

    /** Seconds until the next wisp of mist rolls in. */
    private mistTimer = 0;

    private laneStretchTimer = 0;
    private takeoffStretchTimer = 0;
    private landingSquashTimer = 0;
    private readonly stretch: PlayerStretch = { x: 1, y: 1 };

    private sinceLastCoin = 1;
    private coinTextTotal = 0;

    private nearMissChain = 0;
    private sinceNearMiss = Infinity;

    private lastSpeedBand = 0;

    /** The label currently under the ghost, and how important it is. */
    private playerText: FloatingText | null = null;
    private playerTextId = 0;
    private playerTextPriority = 0;

    private lastFeedback: TutorialFeedback | null = null;

    private tutorialActive = false;

    constructor(
        player: Player,
        world: GameWorld,
    ) {
        this.player = player;
        this.world = world;
    }

    /* =================================================================
     * RUN LIFECYCLE
     * ================================================================= */

    /**
     * Called once the run's state has been reset. Clears every effect left
     * from the previous run, then sends the ghost off.
     */
    startRun(): void {
        this.system.clear();
        this.milestones.reset();

        this.syncPlayerState();

        this.trailTimer = 0;
        this.ambientTimer = 0;
        this.speedLineTimer = 0;
        this.mistTimer = 0;
        this.laneStretchTimer = 0;
        this.takeoffStretchTimer = 0;
        this.landingSquashTimer = 0;
        this.sinceLastCoin = 1;
        this.coinTextTotal = 0;
        this.nearMissChain = 0;
        this.sinceNearMiss = Infinity;
        this.lastSpeedBand = 0;
        this.playerText = null;
        this.lastFeedback = null;

        /* The roadside is already alive on the first frame. */
        for (let index = 0; index < AMBIENT_CAP_MIN / 2; index++) {
            this.spawnAmbient(0);
        }

        const scale = this.scale();
        const { x, y } = this.player.getScreenPosition();

        this.system.emit(P.START_STREAKS, x, y, { scale });
        this.system.emit(P.GROUND_RING, x, this.groundY(), { scale });

        this.system.text(
            'GO!',
            mainCanvasSize.x / 2,
            mainCanvasSize.y * 0.4,
            {
                size: textUnit() * 1.5,
                tone: VFX_TONES.orange,
                life: 0.75,
                rise: textUnit() * 0.6,
            },
        );
    }

    /**
     * @param running false on the game-over screen: effects finish playing
     *                out over the stopped world, but nothing new starts.
     *
     * @returns the score milestone celebrated this frame, if any, so the HUD
     *          can light up with it.
     */
    update(
        dt: number,
        running: boolean,
        frame: VfxFrame,
    ): ScoreMilestone | null {
        this.tutorialActive = frame.tutorialActive;

        let celebrated: ScoreMilestone | null = null;

        this.sinceLastCoin += dt;
        this.sinceNearMiss += dt;
        this.laneStretchTimer = Math.max(0, this.laneStretchTimer - dt);
        this.takeoffStretchTimer = Math.max(0, this.takeoffStretchTimer - dt);
        this.landingSquashTimer = Math.max(0, this.landingSquashTimer - dt);

        if (running) {
            this.observePlayer(dt);
            this.observeTutorial(frame.tutorialFeedback);
            this.observeSpeed();
            this.updateAmbient(dt);
            this.updateHalloween(dt);

            /*
             * No milestones during the tutorial. It banks no coins anyway,
             * but this keeps the two from ever competing for the screen.
             */
            if (!frame.tutorialActive) {
                const milestone = this.milestones.check(frame.score);

                if (milestone) {
                    this.celebrate(milestone);

                    celebrated = milestone;
                }
            }
        }

        this.system.update(dt, running ? this.world.speed : 0);

        return celebrated;
    }

    /* =================================================================
     * GAMEPLAY EVENTS - called from Game.ts where they already happen
     * ================================================================= */

    onCoinCollected(
        pickup: Pickup,
        value: number,
        multiplierLevel: number,
    ): void {
        const { x, y } = pickup.getScreenPosition();
        const scale = this.scale();

        /*
         * A coin line is collected one coin every few frames. Back-to-back
         * coins get a smaller sparkle and no glow, so a line reads as a
         * shimmer rather than a string of explosions.
         */
        const chained = this.sinceLastCoin < COIN_CHAIN_WINDOW;

        this.sinceLastCoin = 0;

        const bounty = pickup.type === 'bounty';

        this.system.emit(
            bounty ? P.BOUNTY_SPARKLE : P.COIN_SPARKLE,
            x,
            y,
            {
                scale,
                countScale:
                    (chained ? 0.6 : 1) * (1 + this.intensity() * 0.4),
            },
        );

        if (!chained) {
            this.system.emit(
                bounty ? P.BOUNTY_GLOW : P.COIN_GLOW,
                x,
                y,
                { scale },
            );
        }

        /* A Bounty coin is a pumpkin patch: it bursts into little jack-o'-lanterns. */
        if (bounty && !chained) {
            this.system.emit(P.PUMPKIN_BURST, x, y, { scale });
        }

        /*
         * The value only shows when something makes it worth reading - a
         * multiplier, a Bounty or a running event; a plain coin is already
         * counted on the sign.
         */
        if (multiplierLevel < 2 && value <= 1) {
            return;
        }

        const label = this.currentPlayerText();

        if (
            label &&
            this.playerTextPriority === TEXT_PRIORITY.coin &&
            label.age < COIN_TEXT_MERGE_TIME
        ) {
            this.coinTextTotal += value;

            label.refresh(`+${this.coinTextTotal}`);

            return;
        }

        this.coinTextTotal = value;

        this.showPlayerText(
            `+${value}`,
            bounty ? VFX_TONES.magentaCore : VFX_TONES.gold,
            TEXT_PRIORITY.coin,
            bounty ? 0.75 : 0.62,
            0.75,
        );
    }

    onSoulFlameCollected(
        pickup: Pickup,
        previousLevel: number,
        level: number,
    ): void {
        const { x, y } = pickup.getScreenPosition();
        const scale = this.scale();

        /* At the cap a Flame only refreshes the timer: a smaller burst. */
        if (level <= previousLevel) {
            this.system.emit(P.FLAME_SPARKS, x, y, { scale, countScale: 0.6 });

            return;
        }

        /* 0 for 1x -> 2x, rising with each level above that. */
        const step = level - 2;

        this.system.emit(P.FLAME_SPARKS, x, y, {
            scale,
            countScale: 1 + step * 0.35,
        });

        this.system.emit(P.FLAME_RING, x, y, {
            scale: scale * (1 + step * 0.15),
        });

        const hud = getHudAnchors();

        this.system.emit(P.BADGE_SPARKS, hud.badge.x, hud.badge.y, {
            scale: hud.scale,
            countScale: 1 + step * 0.3,
        });

        /* Same "2x" format as the badge on the sign. */
        this.showPlayerText(
            `${level}x`,
            VFX_TONES.flameCore,
            TEXT_PRIORITY.multiplier,
            0.8 + step * 0.08,
            0.9,
        );

        if (step >= 1) {
            this.system.flash(VFX_TONES.flameCore, 0.05 + step * 0.02, 0.25);
        }

        if (step >= 2) {
            this.system.shake((2.5 + (step - 2) * 1.5) * scale, 0.15);
        }
    }

    /**
     * A jump or slide cleared for its bonus: a pop above the ghost naming the
     * move and the coins, in the colour of that move's icon - lime for a jump,
     * magenta for a slide.
     *
     * It floats above the ghost on its own, so it never fights the label under
     * the ghost (a near miss, a multiplier) for the same spot.
     */
    onClear(type: ObstacleType, bonus: number): void {
        const { x, y } = this.player.getScreenPosition();
        const scale = this.scale();
        const unit = textUnit();

        const jump = type === 'high';

        this.system.emit(P.BOUNTY_SPARKLE, x, y, {
            scale,
            countScale: 1.3,
        });

        this.system.text(
            `${jump ? 'JUMP' : 'SLIDE'} +${bonus}`,
            x,
            Math.max(unit * 1.5, y - 74 * scale),
            {
                size: unit * 0.82,
                tone: jump ? VFX_TONES.lime : VFX_TONES.magenta,
                life: 0.95,
                rise: unit * 0.9,
            },
        );
    }

    /**
     * @param bonus coins the near miss paid out, shown on the label.
     */
    onNearMiss(obstacle: Obstacle, bonus = 0): void {
        const scale = this.scale();
        const playerPos = this.player.getScreenPosition();
        const obstaclePos = obstacle.getScreenPosition();

        /* Between the two, where the gap was. */
        const x = (playerPos.x + obstaclePos.x) / 2;
        const y = (playerPos.y + obstaclePos.y) / 2;

        this.nearMissChain =
            this.sinceNearMiss < NEAR_MISS_CHAIN_WINDOW
                ? this.nearMissChain + 1
                : 1;

        this.sinceNearMiss = 0;

        const chain = this.nearMissChain;
        const boost = Math.min(chain, NEAR_MISS_CHAIN_CAP) - 1;

        this.system.emit(P.NEAR_MISS_STREAKS, x, y, {
            scale,
            speedScale: this.speedRatio(),
            countScale: 1 + 0.35 * boost,
        });

        this.system.emit(P.NEAR_MISS_WISPS, x, y, {
            scale,
            countScale: 1 + 0.3 * boost,
        });

        /* From the third in a chain, gold joins the green. */
        if (chain >= 3) {
            this.system.emit(P.COIN_SPARKLE, x, y, {
                scale,
                countScale: 0.6 + 0.2 * boost,
            });
        }

        /* The tutorial has its own text on screen. */
        if (this.tutorialActive) {
            return;
        }

        const text =
            (chain > 1 ? `BOO! x${chain}` : 'BOO!') +
            (bonus > 0 ? ` +${bonus}` : '');
        const color = chain >= 3 ? VFX_TONES.gold : VFX_TONES.spectral;
        const sizeUnits = 0.7 + 0.05 * boost;

        /* A chain grows one label rather than stacking new ones. */
        const label = this.currentPlayerText();

        if (
            label &&
            chain > 1 &&
            this.playerTextPriority === TEXT_PRIORITY.nearMiss
        ) {
            label.refresh(text);
            label.tone = color;
            label.size = textUnit() * sizeUnits;

            return;
        }

        this.showPlayerText(
            text,
            color,
            TEXT_PRIORITY.nearMiss,
            sizeUnits,
            0.8,
        );
    }

    /** A mid-run event starting: announce it loudly. Ending is quiet. */
    onRunEvent(change: RunEventChange): void {
        if (change.type !== 'start') {
            return;
        }

        const banner = EVENT_BANNERS[change.kind];
        const unit = textUnit();
        const x = mainCanvasSize.x / 2;
        const y = mainCanvasSize.y * 0.32;

        const fit = (text: string, units: number): number =>
            Math.min(
                unit * units,
                (mainCanvasSize.x * 0.9) / (text.length * 0.68),
            );

        this.system.text(banner.title, x, y, {
            size: fit(banner.title, 1.35),
            tone: banner.tone,
            life: 1.8,
            rise: unit * 0.5,
        });

        this.system.text(banner.note, x, y + unit * 1.3, {
            size: fit(banner.note, 0.7),
            tone: banner.core,
            life: 1.8,
            rise: unit * 0.3,
        });

        this.system.emit(
            change.kind === 'coinRush'
                ? P.EVENT_SPARKLES_LIME
                : P.EVENT_SPARKLES_MAGENTA,
            x,
            y,
            { scale: unit / 34 },
        );

        this.system.flash(banner.tone, 0.1, 0.4);

        if (change.kind === 'monsterMash') {
            this.system.shake(4 * this.scale(), 0.3);

            /* The storm breaks: lightning from the top of the screen and a white flash. */
            this.system.emit(
                P.LIGHTNING_BOLT,
                mainCanvasSize.x * (0.2 + Math.random() * 0.6),
                0,
                { scale: this.scale() },
            );

            this.system.flash(VFX_TONES.white, 0.35, 0.18);
        }
    }

    /**
     * @param isTutorial a tutorial hit costs nothing, and its feedback stays
     *                   deliberately small to match.
     */
    onHit(
        obstacle: Obstacle,
        isTutorial: boolean,
    ): void {
        const scale = this.scale();
        const { x, y } = this.player.getScreenPosition();
        const impact = obstacle.getScreenPosition();

        /* Debris flies away from whatever was hit. */
        const away = Math.atan2(y - impact.y, x - impact.x);

        if (isTutorial) {
            this.system.emit(P.TUTORIAL_HIT_PUFF, x, y, { scale, angle: away });

            return;
        }

        this.system.emit(P.HIT_SPARKS, x, y, { scale, angle: away });
        this.system.emit(P.HIT_RING, x, y, { scale });

        /* And a splat of green slime. */
        this.system.emit(P.SLIME_SPLAT, x, y, { scale, angle: away });

        /* White on top of the existing red flash, for the moment of impact. */
        this.system.flash(VFX_TONES.white, 0.32, 0.1);

        this.system.shake(7 * scale, 0.25);

        /* The skull that just went out, on the sign. */
        const hud = getHudAnchors();
        const skull = hud.skulls[this.player.lives];

        if (skull) {
            this.system.emit(P.SKULL_SHARDS, skull.x, skull.y, {
                scale: hud.scale,
            });
        }
    }

    onGameOver(): void {
        const scale = this.scale();
        const { x, y } = this.player.getScreenPosition();

        this.system.emit(P.DEATH_RING, x, y, { scale });
        this.system.emit(P.DEATH_WISPS, x, y, { scale });
        this.system.emit(P.RISING_GHOSTS, x, y, { scale, countScale: 1.2 });

        this.system.flash(VFX_TONES.spirit, 0.12, 0.5);

        this.system.shake(9 * scale, 0.35);
    }

    /* =================================================================
     * RENDERING
     * ================================================================= */

    /** Draws the world with the current screen shake applied. */
    renderWorld(draw: () => void): void {
        this.system.withShake(draw);
    }

    /** Roadside atmosphere, behind obstacles, pickups and the ghost. */
    renderAmbient(): void {
        this.system.render('ambient');
    }

    /** Effects around the ghost, in front of everything in the world. */
    renderForeground(): void {
        this.system.render('world');
    }

    /** Flashes, labels and milestones, under the HUD. */
    renderScreen(): void {
        this.system.render('screen');
    }

    /** Small effects aimed at the HUD, drawn just over it. */
    renderHud(): void {
        this.system.render('hud');
    }

    getPlayerStretch(): PlayerStretch {
        const lane = this.laneStretchTimer / LANE_STRETCH_TIME;
        const takeoff = this.takeoffStretchTimer / TAKEOFF_STRETCH_TIME;
        const landing = this.landingSquashTimer / LANDING_SQUASH_TIME;

        this.stretch.x =
            (1 + 0.1 * lane) *
            (1 - 0.08 * takeoff) *
            (1 + 0.14 * landing);

        this.stretch.y =
            (1 - 0.06 * lane) *
            (1 + 0.1 * takeoff) *
            (1 - 0.12 * landing);

        return this.stretch;
    }

    /* =================================================================
     * PLAYER MOVEMENT - detected from state transitions
     * ================================================================= */

    private syncPlayerState(): void {
        this.lastTargetLane = this.player.targetLane;
        this.lastVerticalState = this.player.verticalState;
    }

    private observePlayer(dt: number): void {
        const scale = this.scale();
        const { x, y } = this.player.getScreenPosition();
        const groundY = this.groundY();
        const vertical = this.player.verticalState;

        if (this.player.targetLane !== this.lastTargetLane) {
            this.onLaneChange(
                this.player.targetLane > this.lastTargetLane ? 1 : -1,
                x,
                y,
                vertical === 'high',
            );
        }

        const previous = this.lastVerticalState;

        if (previous !== vertical) {
            if (vertical === 'high') {
                this.system.emit(P.JUMP_DUST, x, groundY, { scale });
                this.system.emit(P.GROUND_RING, x, groundY, { scale });

                this.takeoffStretchTimer = TAKEOFF_STRETCH_TIME;
            } else if (previous === 'high') {
                this.onLanding(x, groundY, scale);
            }

            if (vertical === 'low') {
                this.system.emit(P.SLIDE_STREAK, x, y, {
                    scale,
                    speedScale: this.speedRatio(),
                });

                this.system.emit(P.SLIDE_DUST, x, groundY, { scale });
            } else if (previous === 'low') {
                this.system.emit(P.SLIDE_END, x, y, { scale });
            }

            this.trailTimer = 0;
        }

        this.updateTrail(dt, vertical, x, y, groundY, scale);

        this.syncPlayerState();
    }

    private onLaneChange(
        direction: 1 | -1,
        x: number,
        y: number,
        airborne: boolean,
    ): void {
        const scale = this.scale();
        const behind = direction > 0 ? P.LEFT : P.RIGHT;

        this.system.emit(P.LANE_STREAK, x, y, {
            scale,
            angle: behind,
            speedScale: this.speedRatio(),
        });

        /* No dust in mid-air. */
        if (!airborne) {
            this.system.emit(P.LANE_DUST, x, this.groundY(), {
                scale,
                angle: behind,
            });
        }

        this.laneStretchTimer = LANE_STRETCH_TIME;
    }

    private onLanding(
        x: number,
        groundY: number,
        scale: number,
    ): void {
        this.system.emit(P.LAND_DUST, x, groundY, { scale, angle: P.LEFT });
        this.system.emit(P.LAND_DUST, x, groundY, { scale, angle: P.RIGHT });
        this.system.emit(P.GROUND_RING, x, groundY, { scale: scale * 1.3 });

        this.landingSquashTimer = LANDING_SQUASH_TIME;
    }

    /** A light trail while airborne or sliding - a wisp, not a stream. */
    private updateTrail(
        dt: number,
        vertical: VerticalState,
        x: number,
        y: number,
        groundY: number,
        scale: number,
    ): void {
        if (vertical === 'normal') {
            return;
        }

        this.trailTimer -= dt;

        if (this.trailTimer > 0) {
            return;
        }

        if (vertical === 'high') {
            this.trailTimer = JUMP_TRAIL_INTERVAL;

            this.system.emit(P.JUMP_TRAIL, x, y + 30 * scale, { scale });

            return;
        }

        this.trailTimer = SLIDE_TRAIL_INTERVAL;

        this.system.emit(P.SLIDE_TRAIL, x, groundY - 5 * scale, { scale });
    }

    /* =================================================================
     * TUTORIAL - reacts to the tutorial's own feedback, changes nothing
     * ================================================================= */

    private observeTutorial(
        feedback: TutorialFeedback | null,
    ): void {
        if (!feedback || feedback === this.lastFeedback) {
            return;
        }

        this.lastFeedback = feedback;

        const scale = this.scale();
        const { x, y } = this.player.getScreenPosition();

        if (feedback.kind === 'good') {
            this.system.emit(P.LESSON_SPARKLE, x, y, { scale });
            this.system.emit(P.LESSON_RING, x, y, { scale });

            return;
        }

        /* READY!: the tutorial is done and the real run is on. */
        this.system.emit(P.LESSON_SPARKLE, x, y, { scale, countScale: 1.6 });
        this.system.emit(P.LESSON_RING, x, y, { scale: scale * 1.4 });
        this.system.emit(P.RISING_GHOSTS, x, y, { scale });
    }

    /* =================================================================
     * SCORE MILESTONES
     * ================================================================= */

    /**
     * Encouragement high over the track, where obstacles are still far
     * away. Bigger milestones get more ghosts, more sparkle and a little
     * longer on screen - never long enough to get in the way.
     */
    private celebrate(milestone: ScoreMilestone): void {
        const unit = textUnit();
        const tier = milestone.tier;
        const x = mainCanvasSize.x / 2;
        const y = mainCanvasSize.y * 0.24;
        const uiScale = unit / 34;

        const preferredSize = unit * (1.05 + 0.12 * tier);

        const fittedSize = Math.min(
            preferredSize,
            (mainCanvasSize.x * 0.9) / (milestone.message.length * 0.68),
        );

        this.system.text(milestone.message, x, y, {
            size: fittedSize,
            tone: tier >= 3 ? VFX_TONES.gold : VFX_TONES.orange,
            life: 1.5 + 0.15 * tier,
            rise: unit * 0.8,
        });

        this.system.emit(P.MILESTONE_SPARKLES, x, y, {
            scale: uiScale,
            countScale: 1 + 0.35 * tier,
        });

        this.system.emit(P.MILESTONE_GHOSTS, x, y, {
            scale: uiScale,
            countScale: 1 + 0.5 * tier,
        });

        this.system.flash(VFX_TONES.gold, 0.04 + 0.015 * tier, 0.35);

        const hud = getHudAnchors();

        this.system.emit(P.SCORE_SPARKLES, hud.score.x, hud.score.y, {
            scale: hud.scale,
            countScale: 1 + 0.3 * tier,
        });

        if (tier >= 3) {
            this.system.shake((2 + tier) * this.scale(), 0.2);
        }
    }

    /* =================================================================
     * SPEED - a rush of speed lines each time the run gets faster
     * ================================================================= */

    private observeSpeed(): void {
        const band = Math.floor(
            (this.world.speed - BASE_SPEED) / SPEED_BAND,
        );

        if (band <= this.lastSpeedBand) {
            return;
        }

        this.lastSpeedBand = band;

        const scale = this.scale();

        for (let index = 0; index < SPEED_SURGE_LINES; index++) {
            const x = this.roadsideX();

            if (x === null) {
                return;
            }

            this.system.emit(
                P.SPEED_LINE,
                x,
                Math.random() * mainCanvasSize.y * 0.7,
                { scale },
            );
        }
    }

    /* =================================================================
     * AMBIENT - roadside embers, wisps and carnival sparkles
     * ================================================================= */

    /**
     * The Halloween atmosphere: wisps of mist rolling over the roadside. Cosmetic, drawn behind the HUD and never
     * over the lanes' pickups, and it doesn't run during the tutorial's quiet lessons.
     */
    private updateHalloween(dt: number): void {
        if (this.tutorialActive) {
            return;
        }

        this.mistTimer -= dt;

        if (this.mistTimer <= 0) {
            this.mistTimer = between(MIST_GAP);

            const x = this.roadsideX();

            if (x !== null && this.system.countOn('ambient') < 40) {
                this.system.emit(
                    P.AMBIENT_MIST,
                    x,
                    mainCanvasSize.y * (0.45 + Math.random() * 0.5),
                    { scale: this.scale() },
                );
            }
        }
    }

    private updateAmbient(dt: number): void {
        const intensity = this.intensity();

        const rate =
            AMBIENT_RATE_MIN +
            (AMBIENT_RATE_MAX - AMBIENT_RATE_MIN) * intensity;

        const cap =
            AMBIENT_CAP_MIN +
            (AMBIENT_CAP_MAX - AMBIENT_CAP_MIN) * intensity;

        this.ambientTimer += dt * rate;

        while (this.ambientTimer >= 1) {
            this.ambientTimer -= 1;

            if (this.system.countOn('ambient') < cap) {
                this.spawnAmbient(intensity);
            }
        }

        if (intensity <= SPEED_LINE_THRESHOLD) {
            return;
        }

        this.speedLineTimer +=
            dt * (intensity - SPEED_LINE_THRESHOLD) * 5;

        while (this.speedLineTimer >= 1) {
            this.speedLineTimer -= 1;

            const x = this.roadsideX();

            if (x !== null) {
                this.system.emit(
                    P.SPEED_LINE,
                    x,
                    Math.random() * mainCanvasSize.y * 0.5,
                    { scale: this.scale() },
                );
            }
        }
    }

    private spawnAmbient(intensity: number): void {
        const x = this.roadsideX();

        if (x === null) {
            return;
        }

        const roll = Math.random();

        /* Embers grow more common as the run speeds up. */
        const preset: BurstPreset =
            roll < 0.4 + intensity * 0.15
                ? P.AMBIENT_EMBER
                : roll < 0.7
                  ? P.AMBIENT_SPARKLE
                  : P.AMBIENT_WISP;

        this.system.emit(
            preset,
            x,
            Math.random() * mainCanvasSize.y,
            { scale: this.scale() },
        );
    }

    /**
     * A random x beside the road, never over the lanes, or null if the
     * viewport leaves no roadside at all.
     */
    private roadsideX(): number | null {
        const width = mainCanvasSize.x;
        const margin = 8;
        const roadHalf = getRoadWidth(width) / 2;
        const sideWidth = width / 2 - roadHalf - margin * 2;

        if (sideWidth < 12) {
            return null;
        }

        const offset = margin + Math.random() * sideWidth;

        return Math.random() < 0.5
            ? offset
            : width - offset;
    }

    /* =================================================================
     * HELPERS
     * ================================================================= */

    /**
     * One label under the ghost at a time. Under, because that is the part
     * of the track already passed - it never hides what is coming.
     */
    private showPlayerText(
        text: string,
        color: Tone,
        priority: number,
        sizeUnits: number,
        life: number,
    ): void {
        const current = this.currentPlayerText();

        if (current && this.playerTextPriority > priority) {
            return;
        }

        if (current) {
            current.active = false;
        }

        const size = textUnit() * sizeUnits;
        const { x } = this.player.getScreenPosition();

        const y = Math.min(
            getPlayerBaseY(mainCanvasSize.y) + 62 * this.scale(),
            mainCanvasSize.y - size * 0.75,
        );

        this.playerText = this.system.text(text, x, y, {
            size,
            tone: color,
            life,
            rise: size * 0.5,
        });

        this.playerTextId = this.playerText?.id ?? 0;
        this.playerTextPriority = priority;
    }

    /** The label under the ghost, if it is still showing and still ours. */
    private currentPlayerText(): FloatingText | null {
        const text = this.playerText;

        return text?.active && text.id === this.playerTextId
            ? text
            : null;
    }

    private scale(): number {
        return getGameplayScale(mainCanvasSize.x);
    }

    /** Just under the ghost's hem when it is on the ground. */
    private groundY(): number {
        return getPlayerBaseY(mainCanvasSize.y) + 45 * this.scale();
    }

    /**
     * 0 at the start of a run, about 0.6 once the opening ramp is done, and
     * creeping towards 1 over a long run - read from the existing difficulty
     * curves, never fed back into them.
     */
    private intensity(): number {
        return clamp(
            this.world.difficulty * 0.6 + this.world.endurance * 0.4,
            0,
            1,
        );
    }

    private speedRatio(): number {
        return this.world.speed / BASE_SPEED;
    }
}

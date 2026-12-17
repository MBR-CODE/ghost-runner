import {
    engineInit,
    setCanvasMaxSize,
    setCanvasPixelated,
    setCanvasClearColor,
    setDebugKey,
    setDebugWatermark,
    setFontDefault,
    setInputPreventDefault,
    rgb,
    vec2,
} from 'littlejsengine';

import { Player } from '../entities/Player';
import { Input } from '../input/Input';
import { GameWorld } from '../gameplay/GameWorld';
import { hitboxesOverlap } from './Hitbox';
import { MultiplierState } from '../gameplay/MultiplierState';
import { evaluateClear } from '../gameplay/ClearBonus';
import { evaluateNearMiss } from '../gameplay/NearMiss';
import { TutorialController } from '../gameplay/TutorialController';
import {
    clearLegacyBestScore,
    loadBestScore,
    saveBestScore,
} from '../storage/ScoreStorage';
import type { GameState } from './types';
import {
    BOUNTY_VALUE,
    COIN_BASE_VALUE,
    CLEAR_BONUS_COINS,
    NEAR_MISS_BONUS_COINS,
} from './Constants';

import { PlayerRenderer } from '../rendering/renderers/PlayerRenderer';
import { TrackRenderer } from '../rendering/renderers/TrackRenderer';
import { BackgroundRenderer } from '../rendering/renderers/BackgroundRenderer';
import { ObstacleRenderer } from '../rendering/renderers/ObstacleRenderer';
import { PickupRenderer } from '../rendering/renderers/PickupRenderer';

import { HUD } from '../ui/HUD';
import {
    renderHitFlash,
    renderStateScreen,
    type SaveStatusLine,
} from '../ui/StateScreens';
import { renderTutorialOverlay } from '../ui/TutorialPrompt';
import { GAME_FONT_STACK, loadGameFont } from '../ui/GameFont';
import {
    getSoundToggleRect,
    renderSoundToggle,
} from '../ui/SoundToggle';
import {
    getPauseButtonRect,
    renderPauseButton,
} from '../ui/PauseButton';

import { AudioDirector, type AudioFrame } from '../audio/AudioDirector';
import { LittleJsBackend } from '../audio/LittleJsBackend';
import { openSoundLab } from '../audio/SoundLab';
import { loadMuted, saveMuted } from '../storage/AudioStorage';

import { AssetResolver } from '../rendering/assets/AssetResolver';
import { GameVfx, type VfxFrame } from '../rendering/vfx/GameVfx';

/** Seconds the hit flash takes to fade out. */
const HIT_FLASH_DURATION = 0.42;

/** Share of the full hit flash shown for a missed tutorial lesson. */
const TUTORIAL_HIT_FLASH_SCALE = 0.5;

declare global {
    interface Window {
        /** Dev server only: shows the first-run tutorial again next run. */
        resetGhostRunnerTutorial?: () => void;

        /** Dev server only: triggers effects on demand, to look at them without playing for a minute. */
        ghostRunnerDebug?: {
            /** Announces a mid-run event: `coinRush` or `monsterMash` (lightning and a flock of bats). */
            event: (kind: 'coinRush' | 'monsterMash') => void;

            /** Keeps the ghost from being hit, so a run lasts long enough to look at the HUD and effects. */
            immortal: (on: boolean) => void;

            /** The game's current state, so a test can wait for it instead of guessing from a screenshot. */
            state: () => GameState;
        };
    }
}

/**
 * What an embedding host page gives the game. Everything is optional-by-absence: with no host the game runs on
 * its own - best score in localStorage, nothing reported anywhere.
 *
 * The game only REPORTS. Whether a score counts, and what it is worth, is decided by the host.
 */
export interface GhostRunnerHost {
    /** The player's best accepted score, from the server. Replaces localStorage while hosted. */
    bestScore: number;

    /** The engine is up and the ready screen is showing. */
    onReady?: (state: GameState) => void;

    /** The game moved to another state (ready, playing, paused, gameover). */
    onStateChange?: (state: GameState) => void;

    /** A run has just begun. */
    onRunStart?: () => void;

    /** A run has just ended: the coins it banked, and how long it was actually played (pauses excluded). */
    onRunEnd?: (result: { score: number; durationMs: number }) => void;
}

/** The hosting page, when there is one. */
let host: GhostRunnerHost | null = null;

/** Fixed 1/60 s steps simulated this run; the run's play time, with pauses left out. */
let runFrames = 0;

/** What to tell the player about saving the result to a host. Null when the game runs on its own. */
let saveStatus: SaveStatusLine | null = null;

/** Lines nudging the player to share their result while sharing still pays. Null when there is nothing to say. */
let shareHint: readonly string[] | null = null;

/** Pixels at the bottom of the screen the page's button dock occupies (see setGhostRunnerReservedBottom). */
let reservedBottom = 0;

let gameState: GameState = 'ready';

/** Dev server only, set through `ghostRunnerDebug.immortal`. */
let debugImmortal = false;

let player: Player;
let input: Input;
let world: GameWorld;
let tutorial: TutorialController;

let playerRenderer: PlayerRenderer;
let trackRenderer: TrackRenderer;
let backgroundRenderer: BackgroundRenderer;
let obstacleRenderer: ObstacleRenderer;
let pickupRenderer: PickupRenderer;

let hud: HUD;

let audio: AudioDirector;

let vfx: GameVfx;

/** The player's score: coins banked this run. */
let coinsBanked = 0;

let bestScore = 0;
let isNewBest = false;

const multiplier = new MultiplierState();

let hitFlashTimer = 0;

/**
 * Seconds since the game state last changed. Drives the state screens' own
 * small animations - the game-over count-up and the breathing prompts.
 */
let stateTime = 0;

/**
 * Switches state and drops any buffered input.
 *
 * Clearing on every transition is what stops input aimed at one state leaking
 * into the next: mashing Left on the game-over screen no longer jerks the
 * ghost sideways the instant the next run begins, and the Space that started
 * the run cannot also register as a jump.
 */
function setGameState(
    next: GameState,
): void {
    gameState = next;

    stateTime = 0;

    input.clear();

    host?.onStateChange?.(next);
}

/**
 * A fresh Input, wired to the on-screen buttons: a tap on the speaker mutes
 * instead of starting a run, and a tap on the pause button (only there while a
 * run is going) pauses instead of doing nothing.
 */
function createInput(): Input {
    const created = new Input();

    created.setMuteRegion(getSoundToggleRect);

    created.setPauseRegion(() =>
        gameState === 'playing' ? getPauseButtonRect() : null,
    );

    return created;
}

function gameInit(): void {
    /*
     * Start loading artwork for the active render mode. Fire-and-forget:
     * anything missing or still loading falls back to procedural drawing.
     */
    AssetResolver.preload();

    /*
     * Every drawTextScreen call without an explicit font - the HUD, the screens, the floating words - uses this
     * stack. The face loads in the background; each frame draws with whatever is ready, so text switches to
     * Bangers the moment the file arrives.
     */
    setFontDefault(GAME_FONT_STACK);

    void loadGameFont();

    player = new Player();
    input = createInput();
    world = new GameWorld();
    tutorial = new TutorialController(world, player);

    playerRenderer = new PlayerRenderer(player);
    trackRenderer = new TrackRenderer();
    backgroundRenderer = new BackgroundRenderer();
    obstacleRenderer = new ObstacleRenderer();

    pickupRenderer = new PickupRenderer();

    hud = new HUD(player);

    vfx = new GameVfx(player, world);

    audio = new AudioDirector(new LittleJsBackend(), loadMuted());

    /* ?sound=lab opens a panel to audition every sound and music layer. */
    if (new URLSearchParams(window.location.search).get('sound') === 'lab') {
        openSoundLab(audio);
    }

    /*
     * The distance-based best score is a different unit entirely and could
     * never be beaten by a coin total, so it is deleted rather than migrated.
     */
    clearLegacyBestScore();

    /* Hosted, the server's accepted best is the truth; a local one could say anything. */
    bestScore = host ? host.bestScore : loadBestScore();

    gameState = 'ready';
    coinsBanked = 0;
    isNewBest = false;
    hitFlashTimer = 0;
    multiplier.reset();
    pickupRenderer.reset();

    host?.onReady?.(gameState);
}

function gameUpdate(): void {
    const dt = 1 / 60;

    stateTime += dt;

    /*
     * The hit flash is presentation only, but it is driven by the fixed
     * timestep so it freezes with everything else while paused.
     */
    if (hitFlashTimer > 0) {
        hitFlashTimer = Math.max(
            0,
            hitFlashTimer - dt,
        );
    }

    if (input.wasPressed('mute')) {
        saveMuted(audio.toggleMuted());
    }

    audio.update(dt, getAudioFrame());

    if (gameState === 'ready') {
        if (input.wasPressed('confirm')) {
            startGame();
        }

        return;
    }

    if (gameState === 'gameover') {
        /*
         * The death effect plays out over the stopped world, and the HUD
         * finishes any count-up or life-loss animation it was in.
         */
        vfx.update(dt, false, getVfxFrame());

        hud.update(dt, coinsBanked, multiplier);

        if (input.wasPressed('confirm')) {
            startGame();
        }

        return;
    }

    if (gameState === 'paused') {
        if (
            input.wasPressed('pause', 'confirm')
        ) {
            setGameState('playing');
        }

        return;
    }

    if (input.wasPressed('pause')) {
        setGameState('paused');

        return;
    }

    if (input.wasPressed('left')) {
        player.moveLeft();
    }

    if (input.wasPressed('right')) {
        player.moveRight();
    }

    if (input.wasPressed('jump')) {
        player.jump();
    }

    if (input.wasPressed('slide')) {
        player.slide();
    }

    /*
     * ==================================================================
     * FRAME ORDER
     * ==================================================================
     *
     * 2. player   3. world   4. pickups   5. collisions   5b. tutorial
     * 6. near miss   7. multiplier decay    8. score   9. effects
     *
     * The ordering is load-bearing:
     *
     * - pickups before collisions, so a coin reached on the frame of a hit
     *   still banks at the multiplier it was collected under;
     * - collisions before near miss, so a hit wins and the near miss then
     *   lands on an already-reset 1x multiplier, where it does nothing;
     * - collisions before the tutorial, so a lesson sees a hit on the frame
     *   it happens;
     * - near miss before decay, so topping up on the expiry frame rescues
     *   the level instead of losing it by a frame.
     */

    /*
     * The run plays faster than real time by the world's tempo. Everything in
     * the simulation uses `simDt`; the hit flash, state screens and HUD
     * animations keep real time so they never look rushed.
     */
    const simDt = dt * world.tempo;

    runFrames += 1;

    player.update(simDt);

    if (import.meta.env.DEV && debugImmortal) {
        player.invincibleTimer = 1;
    }

    world.update(simDt);

    if (world.eventChange) {
        vfx.onRunEvent(world.eventChange);
        audio.onRunEvent(world.eventChange);
    }

    backgroundRenderer.update(
        simDt,
        world.speed,
    );

    trackRenderer.update(
        simDt,
        world.speed,
    );

    pickupRenderer.update(simDt);

    const playerHitbox =
        player.getHitbox();

    /*
     * ---- 4. PICKUP SWEEP ---------------------------------------------
     */
    for (
        const pickup of
        world.getPickups()
    ) {
        if (pickup.collected) {
            continue;
        }

        if (
            !hitboxesOverlap(
                playerHitbox,
                pickup.getHitbox(),
            )
        ) {
            continue;
        }

        pickup.collected = true;

        if (pickup.type === 'soulFlame') {
            /*
             * Multiplier only - a Soul Flame is never worth coins.
             */
            const previousLevel = multiplier.level;

            multiplier.applySoulFlame();

            vfx.onSoulFlameCollected(
                pickup,
                previousLevel,
                multiplier.level,
            );

            audio.onSoulFlame(multiplier.level, previousLevel);

            continue;
        }

        /*
         * A Bounty coin is worth several plain ones, and a running event
         * scales every coin on top. Both stack with the multiplier.
         */
        const coinValue =
            COIN_BASE_VALUE *
            (pickup.type === 'bounty' ? BOUNTY_VALUE : 1) *
            multiplier.level *
            world.events.getCoinFactor();

        coinsBanked += coinValue;

        vfx.onCoinCollected(
            pickup,
            coinValue,
            multiplier.level,
        );

        audio.onCoin(pickup.type === 'bounty');
    }

    /*
     * ---- 5. COLLISION SWEEP ------------------------------------------
     */
    let ranOutOfLives = false;

    for (
        const obstacle of
        world.getObstacles()
    ) {
        if (obstacle.hasHitPlayer) {
            continue;
        }

        if (!obstacle.canCollide()) {
            continue;
        }

        /*
         * Vertical dodges are resolved by state, not geometry: being in the
         * matching state clears the obstacle outright.
         */
        if (
            obstacle.type === 'high' &&
            player.verticalState === 'high'
        ) {
            continue;
        }

        if (
            obstacle.type === 'low' &&
            player.verticalState === 'low'
        ) {
            continue;
        }

        if (
            !hitboxesOverlap(
                playerHitbox,
                obstacle.getHitbox(),
            )
        ) {
            continue;
        }

        obstacle.hasHitPlayer = true;

        /*
         * The first-run tutorial is forgiving: a missed lesson costs no life
         * and is simply offered again. A softer flash still says it was a
         * miss, without reading as a punishment.
         */
        if (tutorial.isActive()) {
            hitFlashTimer =
                HIT_FLASH_DURATION * TUTORIAL_HIT_FLASH_SCALE;

            vfx.onHit(obstacle, true);

            audio.onHit(true);

            continue;
        }

        const wasHit = player.hit();

        /*
         * Only an actual life loss breaks the streak. Ploughing through an
         * obstacle while already invincible costs nothing and keeps the
         * multiplier, because no life was lost.
         */
        if (wasHit) {
            hitFlashTimer = HIT_FLASH_DURATION;

            vfx.onHit(obstacle, false);

            audio.onHit(false);

            multiplier.onLifeLost();

            if (player.lives <= 0) {
                ranOutOfLives = true;

                break;
            }
        }
    }

    /*
     * ---- 5b. TUTORIAL ------------------------------------------------
     */
    tutorial.update(simDt);

    /*
     * ---- 6. NEAR-MISS SWEEP ------------------------------------------
     */
    for (
        const obstacle of
        world.getObstacles()
    ) {
        /*
         * Vaulting a hurdle or sliding under a bar pays a flat bonus, scaled
         * by the multiplier and any event like every other coin. It is
         * judged before the near miss, which is a separate reward on top.
         */
        if (
            evaluateClear(obstacle, player) &&
            !tutorial.isActive()
        ) {
            const clearBonus =
                CLEAR_BONUS_COINS *
                multiplier.level *
                world.events.getCoinFactor();

            coinsBanked += clearBonus;

            vfx.onClear(obstacle.type, clearBonus);

            audio.onClear(obstacle.type);
        }

        if (evaluateNearMiss(obstacle, player)) {
            multiplier.applyNearMiss();

            /*
             * Cutting it fine pays out at any multiplier, tutorial aside:
             * that run banks no coins at all.
             */
            const bonus = tutorial.isActive()
                ? 0
                : NEAR_MISS_BONUS_COINS *
                  multiplier.level *
                  world.events.getCoinFactor();

            coinsBanked += bonus;

            vfx.onNearMiss(obstacle, bonus);

            if (!tutorial.isActive()) {
                audio.onNearMiss();
            }
        }
    }

    /*
     * ---- 7. MULTIPLIER DECAY -----------------------------------------
     */
    multiplier.update(simDt);

    /*
     * ---- 9. EFFECTS --------------------------------------------------
     *
     * Last, so they react to everything this frame decided. They only read
     * gameplay state, so their position in the order cannot change it.
     */
    const milestone = vfx.update(simDt, true, getVfxFrame());

    if (milestone) {
        hud.onMilestone(milestone.tier);

        audio.onMilestone(milestone.tier);
    }

    hud.update(dt, coinsBanked, multiplier);

    if (ranOutOfLives) {
        endGame();
    }
}

/** What the audio needs to know about this frame. */
function getAudioFrame(): AudioFrame {
    return {
        state: gameState,
        tempo: world.tempo,
        multiplierLevel: multiplier.level,
        event: world.events.active,
        tutorialActive: tutorial.isActive(),
        tutorialFeedback:
            tutorial.getOverlay()?.feedback?.kind ?? null,
        targetLane: player.targetLane,
        verticalState: player.verticalState,
    };
}

/** What the effects need to know about this frame. */
function getVfxFrame(): VfxFrame {
    return {
        score: coinsBanked,
        tutorialActive: tutorial.isActive(),
        tutorialFeedback:
            tutorial.getOverlay()?.feedback ?? null,
    };
}

function startGame(): void {
    world.reset();
    player.reset();

    coinsBanked = 0;
    isNewBest = false;
    hitFlashTimer = 0;

    multiplier.reset();
    pickupRenderer.reset();

    tutorial.start();

    vfx.startRun();

    audio.onRunStart();

    hud.reset();

    runFrames = 0;
    saveStatus = null;

    setGameState('playing');

    host?.onRunStart?.();
}

function endGame(): void {
    /*
     * The multiplier is deliberately NOT reset here - it freezes as it was
     * until the next run starts.
     */
    if (coinsBanked > bestScore) {
        isNewBest = true;

        /*
         * Hosted, the best only moves once the server has accepted the run (setBestScore), so a run it
         * rejects never shows as the player's best.
         */
        if (!host) {
            bestScore = coinsBanked;

            saveBestScore(bestScore);
        }
    }

    vfx.onGameOver();

    audio.onGameOver(isNewBest);

    setGameState('gameover');

    host?.onRunEnd?.({
        score: coinsBanked,
        durationMs: Math.round((runFrames * 1000) / 60),
    });
}

function gameRender(): void {
    /*
     * The world shakes; the HUD and overlays drawn in gameRenderPost never
     * do, so the score and prompts stay steady.
     */
    vfx.renderWorld(renderScene);
}

function renderScene(): void {
    backgroundRenderer.render();

    trackRenderer.render();

    /* Roadside atmosphere, behind everything that matters to play. */
    vfx.renderAmbient();

    for (
        const obstacle of
        world.getObstacles()
    ) {
        obstacleRenderer.render(obstacle);
    }

    /*
     * Pickups sit between obstacles and the player, so a coin reads as being
     * in front of a crate but behind the ghost collecting it.
     */
    for (
        const pickup of
        world.getPickups()
    ) {
        pickupRenderer.render(pickup);
    }

    playerRenderer.render(
        vfx.getPlayerStretch(),
    );

    vfx.renderForeground();
}

function gameRenderPost(): void {
    /* Under the HUD, so no effect can cover the score or lives. */
    vfx.renderScreen();

    hud.render(
        coinsBanked,
        bestScore,
        multiplier,
    );

    vfx.renderHud();

    renderTutorialOverlay(
        tutorial.getOverlay(),
    );

    renderHitFlash(
        hitFlashTimer / HIT_FLASH_DURATION,
    );

    renderStateScreen({
        state: gameState,
        score: coinsBanked,
        bestScore,
        isNewBest,
        stateTime,
        saveStatus,
        shareHint,
        reservedBottom,
    });

    /* Last, so the screens' dimming never covers them. */
    renderSoundToggle(audio.isMuted());

    if (gameState === 'playing') {
        renderPauseButton();
    }
}

/**
 * Whether the LittleJS engine has been started. The engine has no way to be
 * stopped or re-initialised, so it is started once per page load.
 */
let engineStarted = false;

/**
 * Dev server only: `resetGhostRunnerTutorial()` in the console shows the
 * first-run tutorial again from the next run, without a page reload.
 */
function registerDevHelpers(): void {
    if (import.meta.env.DEV) {
        window.resetGhostRunnerTutorial = () => {
            tutorial?.forgetCompletion();
        };

        window.ghostRunnerDebug = {
            event: (kind) => {
                vfx?.onRunEvent({ type: 'start', kind });
            },
            immortal: (on) => {
                debugImmortal = on;
            },
            state: () => gameState,
        };
    }
}

function stopGhostRunner(): void {
    input?.destroy();

    host = null;

    delete window.resetGhostRunnerTutorial;
    delete window.ghostRunnerDebug;
}

/**
 * Pauses a run in progress (opening the leaderboard does this). A paused or finished game is left alone.
 */
export function pauseGhostRunner(): void {
    if (input && gameState === 'playing') {
        setGameState('paused');
    }
}

/** The state the game is in right now. */
export function getGhostRunnerState(): GameState {
    return gameState;
}

/**
 * Hosted only: the server accepted a run, so its score is now the player's best. Never lowers the best.
 */
export function setGhostRunnerBestScore(score: number): void {
    if (Number.isFinite(score) && score > bestScore) {
        bestScore = Math.floor(score);
    }
}

/**
 * Pixels along the bottom edge taken by the page's button dock. The ready, paused and game-over panels are laid
 * out above it, so a panel and the buttons can never overlap, whatever the screen size.
 */
export function setGhostRunnerReservedBottom(pixels: number): void {
    reservedBottom = Math.max(0, pixels);
}

/** Hosted only: what sharing pays, as short lines for the game-over panel. Null stops showing it. */
export function setGhostRunnerShareHint(
    lines: readonly string[] | null,
): void {
    shareHint = lines;
}

/** Hosted only: what to show under the score about the result's journey to the server. */
export function setGhostRunnerSaveStatus(
    status: SaveStatusLine | null,
): void {
    saveStatus = status;
}

/**
 * @param hostPage Given when the game is embedded in a host page. Omit it and the game runs on its own.
 */
export function startGhostRunner(hostPage?: GhostRunnerHost): (
    () => void
) {
    host = hostPage ?? null;

    /*
     * Remounting the page must not start a second engine loop and canvas. The
     * running engine and its game state are reused; only the input listeners,
     * which cleanup removes, need attaching again.
     */
    if (engineStarted) {
        input = createInput();

        registerDevHelpers();

        host?.onReady?.(gameState);

        return stopGhostRunner;
    }

    engineStarted = true;

    /* A game in a hidden tab must go quiet. */
    document.addEventListener('visibilitychange', () => {
        audio?.setSuspended(document.hidden);
    });

    /*
     * IMPORTANT:
     *
     * Do not use a fixed canvas size.
     *
     * Give LittleJS a very large maximum so the actual browser viewport
     * determines the canvas dimensions.
     */
    setCanvasMaxSize(
        vec2(
            10000,
            10000,
        ),
    );

    setCanvasPixelated(true);

    setCanvasClearColor(
        rgb(
            0.015,
            0.01,
            0.025,
        ),
    );

    /*
     * Suppress the engine's development UI.
     *
     * LittleJS binds its debug overlay to Escape by default, which collided
     * with the game's pause key - pausing also toggled a red debug border and
     * engine gizmos. Rebinding it to an unused key frees Escape for the game.
     *
     * The FPS/stats watermark is likewise hidden, since the dev build is what
     * the bundler resolves. Both are restored by setting VITE_GAME_DEBUG=true,
     * which keeps engine debugging available without leaking into normal play.
     */
    const debugEnabled =
        import.meta.env.VITE_GAME_DEBUG === 'true';

    setDebugWatermark(debugEnabled);
    setDebugKey(debugEnabled ? 'Backquote' : '');

    /*
     * LittleJS calls preventDefault on EVERY touch and on Tab/Space/arrows, from a document-level listener that
     * runs before ours. On a phone that cancels the click a tap would become, so the real DOM buttons over the
     * canvas (Leaderboard, Exit, Share, the dialogs) never fired - and Tab could not reach them either. Input
     * already swallows the touches and keys that belong to the game (and leaves those on a `data-game-ui`
     * control alone), so the engine's blanket version has to go.
     */
    setInputPreventDefault(false);

    registerDevHelpers();

    engineInit(
        gameInit,
        gameUpdate,
        () => {},
        gameRender,
        gameRenderPost,
    );

    return stopGhostRunner;
}

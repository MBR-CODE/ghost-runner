/**
 * Input is expressed as game ACTIONS, not raw keys.
 *
 * Working in actions fixes a class of bugs the raw-key version had:
 *
 * 1. Keys were stored twice, as `event.key` AND `event.code`. Consuming one
 *    spelling left the other behind, so pressing Space to start the game left
 *    a stray ' ' in the buffer that fired a jump on the very next tick. Only
 *    `event.code` is read now, so a physical key produces exactly one token.
 *
 * 2. Actions that no state consumed stayed buffered forever and leaked into
 *    the next state. `clear()` is called on every state transition.
 *
 * Keyboard and touch feed the same action buffer, and both are recognised the
 * moment the intent is unambiguous - keys on keydown, swipes as soon as the
 * finger crosses the distance threshold. Neither waits for the input to end.
 *
 * 3. One horizontal swipe used to be able to move more than one lane. The
 *    gesture anchor was reset every time a swipe fired, so a single fast drag
 *    kept clearing the distance threshold again and again and streamed 'left'
 *    or 'right' on consecutive frames. A hard swipe from lane 1 could land in
 *    lane 3. Lane changes are now latched to at most ONE per gesture - see
 *    `horizontalFired` - so a further lane change needs a genuinely new touch.
 *    Vertical swipes are deliberately NOT latched: jump and slide stay
 *    repeatable inside one continuous drag, exactly as before.
 */

export type GameAction =
    | 'left'
    | 'right'
    | 'jump'
    | 'slide'
    | 'confirm'
    | 'pause'
    | 'mute';

/** A rectangle in screen pixels. */
export interface ScreenRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

function rectContains(
    rect: ScreenRect,
    x: number,
    y: number,
): boolean {
    return (
        x >= rect.x &&
        x <= rect.x + rect.width &&
        y >= rect.y &&
        y <= rect.y + rect.height
    );
}

/**
 * Physical key (event.code) to action.
 *
 * event.code is layout independent, so WASD works on AZERTY hardware too.
 *
 * Space intentionally maps to BOTH 'jump' and 'confirm'. The game state
 * decides which one matters, and because every state transition clears the
 * buffer the unused one can never leak into the next state.
 */
const KEY_ACTIONS: Record<string, GameAction[]> = {
    ArrowLeft: ['left'],
    KeyA: ['left'],

    ArrowRight: ['right'],
    KeyD: ['right'],

    ArrowUp: ['jump'],
    KeyW: ['jump'],

    ArrowDown: ['slide'],
    KeyS: ['slide'],

    Space: ['jump', 'confirm'],

    Enter: ['confirm'],
    NumpadEnter: ['confirm'],

    Escape: ['pause'],

    KeyM: ['mute'],
};

/**
 * The game page puts real DOM controls (Leaderboard, Exit, a result link) over the canvas, marked
 * `data-game-ui`. They must stay usable, and Input listens on the whole window and calls preventDefault on
 * touches and keys - which would silently kill their taps and activation. So input that belongs to them is
 * left alone:
 *
 * - a touch that STARTS on a control is theirs (a gesture that started on the canvas stays the game's);
 * - Space and Enter on a focused control activate that control, not the game;
 * - while a panel is open (`data-game-modal`) it owns the keyboard, so Escape closes it without also
 *   resuming the paused run underneath.
 */
const ACTIVATION_KEYS = new Set([
    'Space',
    'Enter',
    'NumpadEnter',
]);

function isGameUi(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest('[data-game-ui]') !== null
    );
}

function modalOpen(): boolean {
    return document.querySelector('[data-game-modal]') !== null;
}

function leavesKeyToUi(event: KeyboardEvent): boolean {
    return (
        modalOpen() ||
        (isGameUi(event.target) &&
            ACTIVATION_KEYS.has(event.code))
    );
}

/** Minimum travel, in CSS pixels, before a touch counts as a swipe. */
const SWIPE_MIN_DISTANCE = 28;

/**
 * A gesture slower than this is a drag, not a swipe.
 *
 * Measured from the point the current gesture started tracking. That anchor is
 * reset every time a swipe fires, so a slow continuous drag cannot accumulate
 * into an unintended extra action.
 */
const SWIPE_MAX_DURATION_MS = 700;

export class Input {
    private readonly pressedActions = new Set<GameAction>();

    private touchStartX = 0;

    private touchStartY = 0;

    private touchStartTime = 0;

    private touchActive = false;

    /**
     * Identifier of the finger currently driving the game.
     *
     * Only the first finger down is tracked. Without this, a second finger
     * landing mid-swipe would re-anchor the origin and swallow the gesture in
     * progress.
     */
    private touchId: number | null = null;

    /**
     * Whether the tracked finger has already produced a swipe.
     *
     * Separates "lifted after swiping" from "lifted without moving", so a
     * completed swipe never also registers as a tap.
     */
    private gestureFired = false;

    /**
     * Whether this gesture has already spent its single lane change.
     *
     * The game has three lanes and one swipe must move exactly one lane, so a
     * longer or faster swipe has to be worth no more than a short one. Set on
     * the first horizontal swipe of a gesture and cleared only when the touch
     * ends, is cancelled, or the window loses focus - never mid-drag. Holding
     * a finger down or dragging further therefore cannot move a second lane.
     *
     * Tracked separately from `gestureFired` because that flag also covers
     * vertical swipes, which stay repeatable within one gesture.
     */
    private horizontalFired = false;

    /**
     * Where the on-screen mute button is, if one is showing. A tap or click
     * inside it is a 'mute', not a 'confirm', so touching the speaker never
     * starts a run.
     */
    private muteRegion: (() => ScreenRect) | null = null;

    /** @param region where the mute button is, read fresh each time. */
    setMuteRegion(region: () => ScreenRect): void {
        this.muteRegion = region;
    }

    private isOnMuteButton(x: number, y: number): boolean {
        return !!this.muteRegion && rectContains(this.muteRegion(), x, y);
    }

    /**
     * Where the on-screen pause button is, or null while it isn't showing (it only exists during a run). A tap
     * or click inside it is a 'pause', never a 'confirm'.
     */
    private pauseRegion: (() => ScreenRect | null) | null = null;

    /** @param region where the pause button is right now, or null when there is none. */
    setPauseRegion(region: () => ScreenRect | null): void {
        this.pauseRegion = region;
    }

    private isOnPauseButton(x: number, y: number): boolean {
        const rect = this.pauseRegion?.() ?? null;

        return rect !== null && rectContains(rect, x, y);
    }

    /** Mouse clicks only ever matter on the on-screen buttons; the game has no other pointer controls. */
    private handleClick = (event: MouseEvent): void => {
        if (this.isOnMuteButton(event.clientX, event.clientY)) {
            this.pressedActions.add('mute');
        } else if (this.isOnPauseButton(event.clientX, event.clientY)) {
            this.pressedActions.add('pause');
        }
    };

    constructor() {
        window.addEventListener('click', this.handleClick);
        window.addEventListener('keydown', this.handleKeyDown);
        window.addEventListener('keyup', this.handleKeyUp);
        window.addEventListener('blur', this.handleBlur);

        /*
         * passive:false is required so the swipe can call preventDefault and
         * stop the page from scrolling or rubber-banding mid-run.
         */
        window.addEventListener(
            'touchstart',
            this.handleTouchStart,
            { passive: false },
        );

        window.addEventListener(
            'touchmove',
            this.handleTouchMove,
            { passive: false },
        );

        window.addEventListener(
            'touchend',
            this.handleTouchEnd,
            { passive: false },
        );

        window.addEventListener(
            'touchcancel',
            this.handleTouchCancel,
            { passive: false },
        );
    }

    /* =================================================================
     * KEYBOARD
     * ================================================================= */

    private handleKeyDown = (
        event: KeyboardEvent,
    ): void => {
        /*
         * Ignore auto-repeat so holding a key does not stream commands.
         */
        if (event.repeat) {
            return;
        }

        if (leavesKeyToUi(event)) {
            return;
        }

        const actions =
            KEY_ACTIONS[event.code];

        if (!actions) {
            return;
        }

        /*
         * Stop the browser acting on keys the game owns - Space scrolling the
         * page is the obvious one.
         */
        event.preventDefault();

        for (const action of actions) {
            this.pressedActions.add(action);
        }
    };

    private handleKeyUp = (
        event: KeyboardEvent,
    ): void => {
        /*
         * Browsers activate a button on the keyup of Space, so preventing it here would swallow the click.
         */
        if (leavesKeyToUi(event)) {
            return;
        }

        if (KEY_ACTIONS[event.code]) {
            event.preventDefault();
        }
    };

    private handleBlur = (): void => {
        this.clearAll();
    };

    /* =================================================================
     * TOUCH
     * ================================================================= */

    /** Finds the tracked finger among the touches this event changed. */
    private findTrackedTouch(
        event: TouchEvent,
    ): Touch | null {
        for (
            let index = 0;
            index < event.changedTouches.length;
            index++
        ) {
            const touch =
                event.changedTouches[index];

            if (touch.identifier === this.touchId) {
                return touch;
            }
        }

        return null;
    }

    /**
     * Anchors gesture tracking at a point.
     *
     * Called when a finger lands, and again after every threshold crossing so
     * distance is always measured from the last thing the gesture did rather
     * than from where the finger first touched down. Re-anchoring is what
     * keeps vertical swipes repeatable mid-drag; it no longer grants a second
     * lane change, because `horizontalFired` latches those independently.
     */
    private beginGesture(
        x: number,
        y: number,
    ): void {
        this.touchStartX = x;
        this.touchStartY = y;
        this.touchStartTime = performance.now();
    }

    private handleTouchStart = (
        event: TouchEvent,
    ): void => {
        /*
         * A touch that lands on a UI control belongs to the control. Swallowing it here would stop the tap
         * from ever becoming a click.
         */
        if (isGameUi(event.target)) {
            return;
        }

        /*
         * Always swallow the touch so iOS cannot start a scroll, a
         * rubber-band, or a double-tap zoom on top of the game.
         */
        event.preventDefault();

        if (this.touchActive) {
            return;
        }

        const touch = event.changedTouches[0];

        if (!touch) {
            return;
        }

        this.beginGesture(
            touch.clientX,
            touch.clientY,
        );

        this.touchId = touch.identifier;
        this.touchActive = true;
        this.gestureFired = false;
        this.horizontalFired = false;
    };

    /**
     * Swipes are recognised HERE, mid-gesture, the instant the finger crosses
     * the distance threshold.
     *
     * This is the fix for mobile latency. Recognising on touchend meant the
     * action waited for the finger to LIFT, so the delay was the whole length
     * of the swipe - typically 120-300ms - while the keyboard fired on
     * keydown. Firing on movement cuts the wait to the time it takes to travel
     * SWIPE_MIN_DISTANCE, and the action is then picked up by the very next
     * simulation tick.
     */
    private handleTouchMove = (
        event: TouchEvent,
    ): void => {
        if (!this.touchActive) {
            return;
        }

        /*
         * Swallow the move so the page never scrolls while playing.
         */
        event.preventDefault();

        const touch = this.findTrackedTouch(event);

        if (!touch) {
            return;
        }

        const dx =
            touch.clientX - this.touchStartX;

        const dy =
            touch.clientY - this.touchStartY;

        const absX = Math.abs(dx);
        const absY = Math.abs(dy);

        if (
            absX < SWIPE_MIN_DISTANCE &&
            absY < SWIPE_MIN_DISTANCE
        ) {
            return;
        }

        const elapsed =
            performance.now() -
            this.touchStartTime;

        if (elapsed > SWIPE_MAX_DURATION_MS) {
            /*
             * Too slow to be a flick. Re-anchor so the player can still start
             * a real swipe from wherever the finger now is.
             */
            this.beginGesture(
                touch.clientX,
                touch.clientY,
            );

            return;
        }

        /*
         * Dominant axis wins, so a sloppy diagonal still reads as the swipe
         * the player intended.
         */
        if (absX > absY) {
            /*
             * At most one lane per gesture. Once this gesture has moved a
             * lane every later horizontal crossing is swallowed, so swiping
             * harder, farther, or simply holding on cannot skip a lane. The
             * next lane change needs a new touch.
             */
            if (!this.horizontalFired) {
                this.pressedActions.add(
                    dx > 0 ? 'right' : 'left',
                );

                this.horizontalFired = true;
                this.gestureFired = true;
            }
        } else {
            this.pressedActions.add(
                dy > 0 ? 'slide' : 'jump',
            );

            this.gestureFired = true;
        }

        /*
         * Re-anchor at the current position even when the crossing was
         * swallowed. Distance then accrues from here, so a spent horizontal
         * gesture that turns into a vertical one still reads as a clean swipe
         * instead of inheriting the horizontal travel already made.
         */
        this.beginGesture(
            touch.clientX,
            touch.clientY,
        );
    };

    private handleTouchEnd = (
        event: TouchEvent,
    ): void => {
        if (!this.touchActive) {
            return;
        }

        const touch = this.findTrackedTouch(event);

        if (!touch) {
            return;
        }

        event.preventDefault();

        const fired = this.gestureFired;

        this.touchActive = false;
        this.touchId = null;
        this.gestureFired = false;
        this.horizontalFired = false;

        /*
         * The swipe was already delivered from touchmove, so lifting must not
         * also count as a tap.
         */
        if (fired) {
            return;
        }

        const elapsed =
            performance.now() -
            this.touchStartTime;

        if (elapsed > SWIPE_MAX_DURATION_MS) {
            return;
        }

        /*
         * A short press that never crossed the threshold is a tap, which
         * confirms - so a phone player can start and restart with no
         * on-screen buttons. A tap can only be resolved on release, because
         * until then it is indistinguishable from the start of a swipe.
         */
        this.pressedActions.add(
            this.isOnMuteButton(touch.clientX, touch.clientY)
                ? 'mute'
                : this.isOnPauseButton(touch.clientX, touch.clientY)
                  ? 'pause'
                  : 'confirm',
        );
    };

    private handleTouchCancel = (): void => {
        this.touchActive = false;
        this.touchId = null;
        this.gestureFired = false;
        this.horizontalFired = false;
    };

    /* =================================================================
     * QUERY
     * ================================================================= */

    /**
     * True once per press. The action is consumed, so the same press can never
     * satisfy two different checks.
     */
    wasPressed(
        ...actions: GameAction[]
    ): boolean {
        let pressed = false;

        for (const action of actions) {
            if (this.pressedActions.delete(action)) {
                pressed = true;
            }
        }

        return pressed;
    }

    /**
     * Drop every buffered action.
     *
     * Called on every game-state transition so input aimed at one state can
     * never be applied by the next one.
     */
    clear(): void {
        this.pressedActions.clear();
    }

    /**
     * Drops buffered actions AND abandons any gesture in progress.
     *
     * Used on blur and teardown, so a finger still down when the page loses
     * focus cannot deliver a stale swipe when focus returns.
     */
    private clearAll(): void {
        this.clear();
        this.handleTouchCancel();
    }

    destroy(): void {
        window.removeEventListener('click', this.handleClick);
        window.removeEventListener('keydown', this.handleKeyDown);
        window.removeEventListener('keyup', this.handleKeyUp);
        window.removeEventListener('blur', this.handleBlur);
        window.removeEventListener('touchstart', this.handleTouchStart);
        window.removeEventListener('touchmove', this.handleTouchMove);
        window.removeEventListener('touchend', this.handleTouchEnd);
        window.removeEventListener('touchcancel', this.handleTouchCancel);

        this.clearAll();
    }
}

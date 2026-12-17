export type Lane = 0 | 1 | 2;

export type VerticalState = 'high' | 'normal' | 'low';

/**
 * Top-level game state.
 *
 * Lives here rather than in Game.ts so the UI layer can react to it without
 * importing the module that owns the game loop.
 */
export type GameState =
    | 'ready'
    | 'playing'
    | 'paused'
    | 'gameover';

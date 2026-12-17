/**
 * First-run tutorial persistence.
 *
 * A single flag, stored client side alongside the best score and guarded the
 * same way: localStorage can throw in Safari private browsing, with site data
 * disabled, or in a sandboxed iframe. If storage is unavailable the tutorial
 * simply shows again next page load, which is the safe failure.
 *
 * To see the tutorial again during development, either delete this key in the
 * browser devtools (Application > Local Storage) or, on the Vite dev server,
 * run `resetGhostRunnerTutorial()` in the console - see Game.ts.
 */

const STORAGE_KEY = 'ghostRunner.tutorialCompleted';

export function hasCompletedTutorial(): boolean {
    try {
        return (
            window.localStorage.getItem(STORAGE_KEY) ===
            'true'
        );
    } catch {
        return false;
    }
}

export function saveTutorialCompleted(): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, 'true');
    } catch {
        /*
         * Storage blocked or full. The controller still remembers completion
         * for the rest of the session.
         */
    }
}

export function clearTutorialCompleted(): void {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        /* Storage blocked - nothing stored that we could reach. */
    }
}

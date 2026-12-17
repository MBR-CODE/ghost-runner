/**
 * Mute preference.
 *
 * Client side only, and guarded the same way as the score: localStorage can
 * throw in Safari private browsing, with site data disabled, or in a sandboxed
 * iframe. If it is unavailable the game simply starts with sound on.
 */

const STORAGE_KEY = 'ghostRunner.muted';

export function loadMuted(): boolean {
    try {
        return window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
        return false;
    }
}

export function saveMuted(muted: boolean): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
        /* Storage blocked or full. The choice lasts for this page load. */
    }
}

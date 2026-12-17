/**
 * Best-score persistence.
 *
 * Client side only - there is deliberately no backend. Every access is wrapped
 * because localStorage throws rather than returning null in a few real
 * situations: Safari private browsing, disabled site data, and sandboxed
 * iframes. A storage failure must never break the game, so all of it degrades
 * to an in-memory best score.
 */

/** Best coin total. The score is coins, so this is the only best we keep. */
const STORAGE_KEY = 'ghostRunner.bestCoins';

/**
 * The retired distance-based key.
 *
 * Distance bests ran into the thousands while coin totals sit in the hundreds,
 * so an old value could never be beaten. The data is incompatible rather than
 * convertible: it is deleted on first load and never read.
 */
const LEGACY_STORAGE_KEY = 'ghostRunner.bestScore';

/**
 * Upper bound on a trusted stored value.
 *
 * Guards against a corrupted or hand-edited entry showing an absurd best score
 * that no run could ever beat.
 */
const MAX_REASONABLE_SCORE = 1_000_000_000;

/**
 * Removes the retired distance-based best score.
 *
 * Safe to call repeatedly; does nothing once the key is gone.
 */
export function clearLegacyBestScore(): void {
    try {
        window.localStorage.removeItem(
            LEGACY_STORAGE_KEY,
        );
    } catch {
        /* Storage blocked - nothing to clean up that we can reach. */
    }
}

/**
 * Reads the stored best coin total.
 *
 * Returns 0 for anything missing, malformed, negative, non-finite or
 * implausible, so a corrupted entry fails safe instead of propagating.
 */
export function loadBestScore(): number {
    try {
        const raw =
            window.localStorage.getItem(STORAGE_KEY);

        if (raw === null) {
            return 0;
        }

        const parsed = Number.parseInt(raw, 10);

        if (
            !Number.isFinite(parsed) ||
            parsed < 0 ||
            parsed > MAX_REASONABLE_SCORE
        ) {
            return 0;
        }

        return parsed;
    } catch {
        return 0;
    }
}

/**
 * Persists the best coin total. Silently does nothing if storage is
 * unavailable.
 */
export function saveBestScore(
    score: number,
): void {
    if (
        !Number.isFinite(score) ||
        score < 0
    ) {
        return;
    }

    try {
        window.localStorage.setItem(
            STORAGE_KEY,
            String(Math.floor(score)),
        );
    } catch {
        /*
         * Storage blocked or full. The in-memory best score still works for
         * the rest of the session.
         */
    }
}

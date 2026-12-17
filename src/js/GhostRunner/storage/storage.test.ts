import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    clearLegacyBestScore,
    loadBestScore,
    saveBestScore,
} from './ScoreStorage';
import {
    clearTutorialCompleted,
    hasCompletedTutorial,
    saveTutorialCompleted,
} from './TutorialStorage';

const BEST_KEY = 'ghostRunner.bestCoins';
const LEGACY_KEY = 'ghostRunner.bestScore';
const TUTORIAL_KEY = 'ghostRunner.tutorialCompleted';

let data: Map<string, string>;

function stubStorage(overrides: Partial<Storage> = {}): void {
    vi.stubGlobal('window', {
        localStorage: {
            getItem: (key: string) => data.get(key) ?? null,
            setItem: (key: string, value: string) => {
                data.set(key, value);
            },
            removeItem: (key: string) => {
                data.delete(key);
            },
            ...overrides,
        },
    });
}

/** Storage that throws on every access, like Safari private browsing. */
function stubBlockedStorage(): void {
    const blocked = () => {
        throw new Error('blocked');
    };

    stubStorage({
        getItem: blocked,
        setItem: blocked,
        removeItem: blocked,
    });
}

beforeEach(() => {
    data = new Map();

    stubStorage();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('ScoreStorage', () => {
    it('returns 0 when nothing is stored', () => {
        expect(loadBestScore()).toBe(0);
    });

    it('round-trips a saved score', () => {
        saveBestScore(123);

        expect(loadBestScore()).toBe(123);
    });

    it('floors fractional scores when saving', () => {
        saveBestScore(41.9);

        expect(data.get(BEST_KEY)).toBe('41');
    });

    it('does not save invalid scores', () => {
        saveBestScore(Number.NaN);
        saveBestScore(Number.POSITIVE_INFINITY);
        saveBestScore(-5);

        expect(data.has(BEST_KEY)).toBe(false);
    });

    it.each(['abc', '', '-10', '1000000001'])(
        'fails safe to 0 for the stored value %j',
        (raw) => {
            data.set(BEST_KEY, raw);

            expect(loadBestScore()).toBe(0);
        },
    );

    it('removes the retired distance-based key', () => {
        data.set(LEGACY_KEY, '5000');

        clearLegacyBestScore();

        expect(data.has(LEGACY_KEY)).toBe(false);
    });

    it('never throws when storage is blocked', () => {
        stubBlockedStorage();

        expect(loadBestScore()).toBe(0);
        expect(() => saveBestScore(10)).not.toThrow();
        expect(() => clearLegacyBestScore()).not.toThrow();
    });
});

describe('TutorialStorage', () => {
    it('is not completed by default', () => {
        expect(hasCompletedTutorial()).toBe(false);
    });

    it('remembers completion until cleared', () => {
        saveTutorialCompleted();

        expect(data.get(TUTORIAL_KEY)).toBe('true');
        expect(hasCompletedTutorial()).toBe(true);

        clearTutorialCompleted();

        expect(hasCompletedTutorial()).toBe(false);
    });

    it('treats any other stored value as not completed', () => {
        data.set(TUTORIAL_KEY, 'yes');

        expect(hasCompletedTutorial()).toBe(false);
    });

    it('shows the tutorial again and never throws when storage is blocked', () => {
        stubBlockedStorage();

        expect(hasCompletedTutorial()).toBe(false);
        expect(() => saveTutorialCompleted()).not.toThrow();
        expect(() => clearTutorialCompleted()).not.toThrow();
    });
});

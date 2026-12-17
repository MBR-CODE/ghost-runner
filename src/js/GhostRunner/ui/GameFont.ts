/**
 * The game's lettering: Bangers (SIL Open Font License 1.1, from @fontsource/bangers, imported in style.css),
 * with chunky system faces behind it for the instant before it has loaded.
 *
 * LittleJS draws text with whatever font the CSS stack names at the moment of each draw, so once the file has
 * loaded every later frame simply uses it - there is nothing to re-render.
 */

export const GAME_FONT = 'Bangers';

/** What canvas text and the DOM controls use. */
export const GAME_FONT_STACK = `${GAME_FONT}, "Arial Black", Impact, sans-serif`;

/**
 * Starts loading the font and resolves when it is usable (or after `timeoutMs`, so a blocked file can never
 * hold the game up - it just stays on the fallback). Safe to call more than once.
 */
export function loadGameFont(timeoutMs = 4000): Promise<boolean> {
    if (typeof document === 'undefined' || !document.fonts) {
        return Promise.resolve(false);
    }

    const loaded = document.fonts
        .load(`48px ${GAME_FONT}`)
        .then((faces) => faces.length > 0)
        .catch(() => false);

    const timeout = new Promise<boolean>((resolve) => {
        setTimeout(() => resolve(false), timeoutMs);
    });

    return Promise.race([loaded, timeout]);
}

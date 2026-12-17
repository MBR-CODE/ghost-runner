// UI LAYER
// The slot for a logo at the top of the screen whenever the game isn't running (before the first run, paused,
// game over). This build ships without a logo: nothing is drawn, and the panel gets the whole screen.
//
// To add one back, draw it in renderTopLogo() and return how far down the screen it reaches (plus a gap) from
// getTopLogoReserve(), so StateScreens starts the panel below it.

/** How far down the screen the logo reaches, plus a gap: the panel must start below this. 0 with no logo. */
export function getTopLogoReserve(): number {
    return 0;
}

/** Draws the logo. There is none in this build. */
export function renderTopLogo(): void {}

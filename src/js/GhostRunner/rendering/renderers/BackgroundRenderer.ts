// RENDERING LAYER
// Draws the scrolling ground and roadside scenery. Gameplay, collision,
// scoring, and game-state logic belong elsewhere.

import {
    drawCircle,
    drawRect,
    mainCanvasSize,
    mainContext,
    rgb,
    vec2,
} from 'littlejsengine';

import { AssetId } from '../assets/AssetId';
import { drawAsset } from '../assets/AssetRenderer';
import { withRotationAround } from './RenderTransform';

import { SECTION_HEIGHT } from '../../core/Constants';

const GRASS_TEXTURE_COUNT = 70;

/* =====================================================================
 * LIVING LIGHTS
 * =====================================================================
 *
 * The artwork already contains every light source - lanterns, the tent's
 * roof lantern and windows, the haunted house's windows, the strings of
 * small lights on trees and fences. Nothing new is drawn on top of the art
 * except a soft additive glow at those exact spots, so the existing lights
 * flicker and breathe. Positions come from the procedural fallback drawing,
 * which the artwork was made to match.
 *
 * Glows are drawn with the scenery, before the track, so the road always
 * covers any glow that would spill into a lane.
 */

type LightKind = 'lantern' | 'window' | 'string';

interface SceneryLight {
    x: number;
    y: number;
    radius: number;
    kind: LightKind;
    seed: number;
}

/** Plenty for four sections of scenery; extra lights are simply skipped. */
const MAX_LIGHTS = 64;

const LIGHT_TONES: Record<LightKind, readonly [number, number, number]> = {
    lantern: [1.0, 0.55, 0.16],
    window: [0.95, 0.35, 0.08],
    string: [1.0, 0.62, 0.22],
};

/**
 * Every few seconds a wave of brightness rolls down the roadside, lighting
 * each lamp in turn - the carnival's lights chasing the runner.
 */
const LIGHT_WAVE_PERIOD = 9;

const LIGHT_WAVE_WIDTH = 140;

/** Trees sway by at most about one degree. */
const TREE_SWAY = 0.016;

/**
 * Deterministic pseudo-random value in [0, 1) for a section.
 *
 * Every section used to draw the identical scenery at identical offsets, so
 * the same tree/tent/house/fence arrangement scrolled past roughly once a
 * second. Seeding the layout on the section's index breaks that up while
 * keeping everything reproducible: the same section always looks the same, so
 * nothing shimmers or pops as it scrolls.
 */
function sectionRandom(
    sectionIndex: number,
    salt: number,
): number {
    let h = Math.imul(
        sectionIndex ^ 0x9e3779b9,
        0x85ebca6b,
    );

    h ^= Math.imul(salt + 1, 0xc2b2ae35);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2545f491);
    h ^= h >>> 13;

    return (h >>> 0) / 4294967296;
}

/** Deterministic value in [min, max) for a section. */
function sectionRange(
    sectionIndex: number,
    salt: number,
    min: number,
    max: number,
): number {
    return (
        min +
        sectionRandom(sectionIndex, salt) *
            (max - min)
    );
}

export class BackgroundRenderer {
    private scroll = 0;

    /**
     * Animation clock for the lights and trees. Advanced by update(), so it
     * stops on the pause screen with everything else.
     */
    private time = 0;

    private readonly lights: SceneryLight[] = Array.from(
        { length: MAX_LIGHTS },
        () => ({ x: 0, y: 0, radius: 0, kind: 'string' as LightKind, seed: 0 }),
    );

    private lightCount = 0;

    /** The section whose scenery is being drawn, to seed its lights. */
    private currentSectionId = 0;

    /**
     * Counts how many sections have scrolled past.
     *
     * Combined with the slot index this gives every section a stable id that
     * travels with it, so a section's scenery stays attached as it moves down
     * the screen and a genuinely new layout enters at the top.
     */
    private sectionIndex = 0;

    update(
        dt: number,
        speed: number,
    ): void {
        this.time += dt;

        /*
         * Everything on the ground belongs to the
         * scrolling world, so scenery moves downward
         * together instead of appearing to fall from
         * the sky.
         */
        this.scroll += speed * dt;

        while (this.scroll >= SECTION_HEIGHT) {
            this.scroll -= SECTION_HEIGHT;
            this.sectionIndex++;
        }
    }

    render(): void {
        const width = mainCanvasSize.x;
        const height = mainCanvasSize.y;

        this.lightCount = 0;

        // The ground is now the entire background.
        this.renderMovingGround(
            width,
            height,
        );

        this.renderLights(height);
    }

    /* ============================================================
     * LIVING LIGHTS
     * ============================================================ */

    private addLight(
        x: number,
        y: number,
        radius: number,
        kind: LightKind,
    ): void {
        if (this.lightCount >= MAX_LIGHTS) {
            return;
        }

        const light = this.lights[this.lightCount++];

        light.x = x;
        light.y = y;
        light.radius = radius;
        light.kind = kind;

        /* Stable per light, so each keeps its own rhythm as it scrolls. */
        light.seed =
            sectionRandom(this.currentSectionId, Math.round(x)) * 100;
    }

    /**
     * Soft additive glows over this frame's light sources.
     *
     * Two circles each - a wide halo and a brighter core - which is all a
     * glow needs at this size, and cheap enough for a phone.
     */
    private renderLights(height: number): void {
        const context = mainContext;

        if (!context || this.lightCount === 0) {
            return;
        }

        const t = this.time;

        const waveY =
            ((t % LIGHT_WAVE_PERIOD) / LIGHT_WAVE_PERIOD) *
                (height + 600) -
            300;

        context.save();
        context.globalCompositeOperation = 'lighter';

        for (let index = 0; index < this.lightCount; index++) {
            const light = this.lights[index];

            if (
                light.y < -light.radius * 2 ||
                light.y > height + light.radius * 2
            ) {
                continue;
            }

            const seed = light.seed;

            let level: number;

            if (light.kind === 'lantern') {
                /* A candle: quick, uneven flicker. */
                level =
                    0.78 +
                    0.14 * Math.sin(t * 9.1 + seed) +
                    0.08 * Math.sin(t * 23.7 + seed * 2.1);
            } else if (light.kind === 'window') {
                /*
                 * A haunted window breathes slowly and, now and then, nearly
                 * goes out for a moment.
                 */
                const cycle = (t * 0.11 + seed * 0.37) % 1;

                level =
                    (0.7 + 0.3 * Math.sin(t * 1.7 + seed)) *
                    (cycle < 0.035 ? 0.2 : 1);
            } else {
                /* Fairy lights twinkle. */
                level = 0.6 + 0.4 * Math.sin(t * 3.3 + seed * 1.3);
            }

            const wave = Math.exp(
                -(((light.y - waveY) / LIGHT_WAVE_WIDTH) ** 2),
            );

            const strength = level * (1 + 0.6 * wave);
            const radius = light.radius * (1 + 0.15 * wave);
            const [r, g, b] = LIGHT_TONES[light.kind];
            const pos = vec2(light.x, light.y);

            drawCircle(
                pos,
                radius * 2,
                rgb(r, g, b, 0.16 * strength),
                0,
                undefined,
                false,
                true,
            );

            drawCircle(
                pos,
                radius * 0.9,
                rgb(r, g, b, 0.3 * strength),
                0,
                undefined,
                false,
                true,
            );
        }

        context.restore();
    }

    /*
     * ============================================================
     * MOVING GROUND
     * ============================================================
     */

    private renderMovingGround(
        width: number,
        height: number,
    ): void {
        const firstTop =
            -SECTION_HEIGHT +
            this.scroll;

        const secondTop =
            firstTop +
            SECTION_HEIGHT;

        const thirdTop =
            secondTop +
            SECTION_HEIGHT;

        const fourthTop =
            thirdTop +
            SECTION_HEIGHT;

        const tops = [
            firstTop,
            secondTop,
            thirdTop,
            fourthTop,
        ];

        for (let slot = 0; slot < tops.length; slot++) {
            /*
             * `sectionIndex - slot` is the id that travels with a section.
             * When the scroll wraps, slot N takes over the content that slot
             * N-1 held and sectionIndex has grown by one, so the id is
             * unchanged - the scenery stays glued to its patch of ground while
             * a brand new id enters at the top.
             */
            this.renderGroundSection(
                width,
                height,
                tops[slot],
                this.sectionIndex - slot,
            );
        }
    }

    private renderGroundSection(
        width: number,
        height: number,
        top: number,
        sectionId: number,
    ): void {
        const bottom =
            top + SECTION_HEIGHT;

        if (bottom <= 0) {
            return;
        }

        const visibleTop =
            Math.max(
                top,
                0,
            );

        const visibleBottom =
            Math.min(
                bottom,
                height,
            );

        const visibleHeight =
            visibleBottom -
            visibleTop;

        if (visibleHeight <= 0) {
            return;
        }

        /*
         * The ground tile carries the base grass, the tonal bands and the
         * grass texture as one asset.
         *
         * A section is CLIPPED at the screen edge, never squashed, so the
         * matching slice of the source image is selected rather than scaling
         * the whole tile into a shorter rectangle.
         */
        const groundDrawn = drawAsset(
            AssetId.GROUND_GRASS_TILE,
            width / 2,
            visibleTop +
                visibleHeight / 2,
            width,
            visibleHeight,
            {
                srcFracY:
                    (visibleTop - top) /
                    SECTION_HEIGHT,

                srcFracHeight:
                    visibleHeight /
                    SECTION_HEIGHT,
            },
        );

        if (groundDrawn) {
            this.renderRoadsideScenery(
                width,
                top,
                sectionId,
            );

            return;
        }

        /*
         * Base grass.
         */

        drawRect(
            vec2(
                width / 2,
                visibleTop +
                    visibleHeight / 2,
            ),
            vec2(
                width,
                visibleHeight,
            ),
            rgb(
                0.014,
                0.052,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Subtle alternating ground bands.
         */

        drawRect(
            vec2(
                width / 2,
                visibleTop +
                    visibleHeight * 0.30,
            ),
            vec2(
                width,
                visibleHeight * 0.16,
            ),
            rgb(
                0.018,
                0.064,
                0.030,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                width / 2,
                visibleTop +
                    visibleHeight * 0.72,
            ),
            vec2(
                width,
                visibleHeight * 0.12,
            ),
            rgb(
                0.012,
                0.044,
                0.022,
            ),
            0,
            false,
            true,
        );

        this.renderGrassTexture(
            width,
            visibleTop,
            visibleBottom,
            sectionId,
        );

        this.renderRoadsideScenery(
            width,
            top,
            sectionId,
        );
    }

    /*
     * ============================================================
     * GRASS TEXTURE
     * ============================================================
     */

    private renderGrassTexture(
        width: number,
        top: number,
        bottom: number,
        sectionId: number,
    ): void {
        /*
         * Offsetting the seed per section stops all four sections carrying an
         * identical grass pattern.
         */
        const seedOffset =
            Math.floor(
                sectionRandom(sectionId, 91) * 997,
            );

        const patches = [
            55,
            155,
            280,
            405,
        ];

        for (const offset of patches) {
            const y = top + offset;

            if (
                y < top ||
                y > bottom
            ) {
                continue;
            }

            drawRect(
                vec2(
                    width / 2,
                    y,
                ),
                vec2(
                    width,
                    9,
                ),
                rgb(
                    0.010,
                    0.040,
                    0.019,
                ),
                0,
                false,
                true,
            );
        }

        for (
            let i = 0;
            i < GRASS_TEXTURE_COUNT;
            i++
        ) {
            const seed =
                i * 47 + 19 + seedOffset;

            const xRatio =
                ((seed * 37) % 1000) /
                1000;

            const yRatio =
                ((seed * 73) % 1000) /
                1000;

            const x =
                width * xRatio;

            const y =
                top +
                yRatio *
                    SECTION_HEIGHT;

            if (
                y < top ||
                y > bottom
            ) {
                continue;
            }

            const size =
                3 +
                ((seed * 11) % 6);

            drawRect(
                vec2(
                    x,
                    y,
                ),
                vec2(
                    size * 2,
                    size,
                ),
                rgb(
                    0.022,
                    0.082,
                    0.037,
                ),
                0,
                false,
                true,
            );
        }

        /*
         * Brighter individual blades.
         */

        for (let i = 0; i < 26; i++) {
            const seed =
                i * 91 + 31 + seedOffset;

            const xRatio =
                ((seed * 29) % 1000) /
                1000;

            const yRatio =
                ((seed * 61) % 1000) /
                1000;

            const y =
                top +
                yRatio *
                    SECTION_HEIGHT;

            if (
                y < top ||
                y > bottom
            ) {
                continue;
            }

            drawRect(
                vec2(
                    width * xRatio,
                    y,
                ),
                vec2(
                    3,
                    9,
                ),
                rgb(
                    0.035,
                    0.115,
                    0.045,
                ),
                0,
                false,
                true,
            );
        }
    }

    /*
     * ============================================================
     * ROADSIDE SCENERY
     * ============================================================
     */

    private renderRoadsideScenery(
        width: number,
        top: number,
        sectionId: number,
    ): void {
        this.currentSectionId = sectionId;

        /*
         * Every section used to place the identical set of props at identical
         * offsets, so the player saw the same arrangement cycle past about
         * once a second. The layout is now seeded on the section id: which
         * props appear, which side the buildings take, and their exact
         * position and scale all vary, while the density and the Halloween
         * festival mix stay the same.
         */

        /* Buildings swap sides so the skyline is not a fixed mirror. */
        const tentOnLeft =
            sectionRandom(sectionId, 1) < 0.5;

        const tentX = tentOnLeft
            ? width * 0.16
            : width * 0.84;

        const houseX = tentOnLeft
            ? width * 0.84
            : width * 0.16;

        /*
         * Roughly one section in six drops a building entirely, which creates
         * an occasional clearing and stops the rhythm feeling mechanical.
         */
        const showTent =
            sectionRandom(sectionId, 2) < 0.82;

        const showHouse =
            sectionRandom(sectionId, 3) < 0.82;

        const showLeftTree =
            sectionRandom(sectionId, 4) < 0.88;

        const showRightTree =
            sectionRandom(sectionId, 5) < 0.88;

        const showLeftFence =
            sectionRandom(sectionId, 6) < 0.72;

        const showRightFence =
            sectionRandom(sectionId, 7) < 0.72;

        const showLeftPumpkins =
            sectionRandom(sectionId, 8) < 0.70;

        const showRightPumpkins =
            sectionRandom(sectionId, 9) < 0.70;

        const showLeftLantern =
            sectionRandom(sectionId, 10) < 0.78;

        const showRightLantern =
            sectionRandom(sectionId, 11) < 0.78;

        /*
         * LEFT.
         */

        if (showLeftTree) {
            const y =
                top +
                sectionRange(sectionId, 12, 88, 132);

            if (y > 0) {
                this.renderTree(
                    width *
                        sectionRange(sectionId, 13, 0.055, 0.10),
                    y,
                    sectionRange(sectionId, 14, 0.88, 1.12),
                );
            }
        }

        if (showTent) {
            const y =
                top +
                sectionRange(sectionId, 15, 185, 225);

            if (y > 0) {
                this.renderFestivalTent(
                    tentX,
                    y,
                );
            }
        }

        if (showLeftFence) {
            const y =
                top +
                sectionRange(sectionId, 16, 285, 320);

            if (y > 0) {
                this.renderFence(
                    width *
                        sectionRange(sectionId, 17, 0.27, 0.33),
                    y,
                    sectionRange(sectionId, 18, 0.74, 0.94),
                );
            }
        }

        if (showLeftPumpkins) {
            const y =
                top +
                sectionRange(sectionId, 19, 345, 385);

            if (y > 0) {
                this.renderPumpkinPatch(
                    width *
                        sectionRange(sectionId, 20, 0.055, 0.10),
                    y,
                    sectionRange(sectionId, 21, 0.82, 1.14),
                );
            }
        }

        /*
         * RIGHT.
         */

        if (showRightTree) {
            const y =
                top +
                sectionRange(sectionId, 22, 100, 145);

            if (y > 0) {
                this.renderTree(
                    width *
                        sectionRange(sectionId, 23, 0.90, 0.95),
                    y,
                    sectionRange(sectionId, 24, 0.90, 1.16),
                );
            }
        }

        if (showHouse) {
            const y =
                top +
                sectionRange(sectionId, 25, 178, 215);

            if (y > 0) {
                this.renderHauntedHouse(
                    houseX,
                    y,
                );
            }
        }

        if (showRightFence) {
            const y =
                top +
                sectionRange(sectionId, 26, 292, 330);

            if (y > 0) {
                this.renderFence(
                    width *
                        sectionRange(sectionId, 27, 0.67, 0.73),
                    y,
                    sectionRange(sectionId, 28, 0.72, 0.92),
                );
            }
        }

        if (showRightPumpkins) {
            const y =
                top +
                sectionRange(sectionId, 29, 355, 395);

            if (y > 0) {
                this.renderPumpkinPatch(
                    width *
                        sectionRange(sectionId, 30, 0.90, 0.95),
                    y,
                    sectionRange(sectionId, 31, 0.82, 1.14),
                );
            }
        }

        /*
         * Smaller foreground decorations.
         */

        if (showLeftLantern) {
            const y =
                top +
                sectionRange(sectionId, 32, 405, 438);

            if (y > 0) {
                this.renderLantern(
                    width *
                        sectionRange(sectionId, 33, 0.27, 0.33),
                    y,
                    sectionRange(sectionId, 34, 0.76, 0.94),
                );
            }
        }

        if (showRightLantern) {
            const y =
                top +
                sectionRange(sectionId, 35, 412, 445);

            if (y > 0) {
                this.renderLantern(
                    width *
                        sectionRange(sectionId, 36, 0.67, 0.73),
                    y,
                    sectionRange(sectionId, 37, 0.76, 0.94),
                );
            }
        }
    }

    /*
     * ============================================================
     * TREE
     * ============================================================
     */

    /**
     * A tree sways gently around its base; its two hanging lights twinkle.
     */
    private renderTree(
        x: number,
        baseY: number,
        scale: number,
    ): void {
        const seed = x * 0.013;

        const sway =
            TREE_SWAY * Math.sin(this.time * 1.1 + seed) +
            TREE_SWAY * 0.4 * Math.sin(this.time * 2.7 + seed * 1.9);

        withRotationAround(x, baseY, sway, () =>
            this.drawTree(x, baseY, scale),
        );

        this.addLight(x - 42 * scale, baseY - 116 * scale, 10 * scale, 'string');
        this.addLight(x + 42 * scale, baseY - 142 * scale, 10 * scale, 'string');
    }

    private drawTree(
        x: number,
        baseY: number,
        scale: number,
    ): void {
        /*
         * Asset covers the whole tree: trunk, all foliage masses and the two
         * hanging lights. Extent runs 202.5 above baseY to 14 below it.
         */
        if (
            drawAsset(
                AssetId.SCENERY_TREE,
                x,
                baseY - 94.25 * scale,
                145 * scale,
                216.5 * scale,
            )
        ) {
            return;
        }

        const trunkWidth =
            30 * scale;

        const trunkHeight =
            115 * scale;

        /*
         * Shadow.
         */

        drawRect(
            vec2(
                x,
                baseY + 5 * scale,
            ),
            vec2(
                105 * scale,
                18 * scale,
            ),
            rgb(
                0.008,
                0.020,
                0.012,
            ),
            0,
            false,
            true,
        );

        /*
         * Trunk dark outline.
         */

        drawRect(
            vec2(
                x,
                baseY -
                    trunkHeight / 2,
            ),
            vec2(
                trunkWidth + 10 * scale,
                trunkHeight + 8 * scale,
            ),
            rgb(
                0.035,
                0.018,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Trunk.
         */

        drawRect(
            vec2(
                x,
                baseY -
                    trunkHeight / 2,
            ),
            vec2(
                trunkWidth,
                trunkHeight,
            ),
            rgb(
                0.13,
                0.060,
                0.035,
            ),
            0,
            false,
            true,
        );

        /*
         * Trunk highlight.
         */

        drawRect(
            vec2(
                x - 6 * scale,
                baseY -
                    trunkHeight / 2,
            ),
            vec2(
                7 * scale,
                trunkHeight -
                    12 * scale,
            ),
            rgb(
                0.22,
                0.095,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Large foliage silhouette.
         */

        drawRect(
            vec2(
                x,
                baseY -
                    118 * scale,
            ),
            vec2(
                125 * scale,
                125 * scale,
            ),
            rgb(
                0.018,
                0.065,
                0.030,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x - 30 * scale,
                baseY -
                    155 * scale,
            ),
            vec2(
                85 * scale,
                85 * scale,
            ),
            rgb(
                0.025,
                0.085,
                0.038,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 30 * scale,
                baseY -
                    165 * scale,
            ),
            vec2(
                80 * scale,
                75 * scale,
            ),
            rgb(
                0.030,
                0.100,
                0.043,
            ),
            0,
            false,
            true,
        );

        /*
         * Purple Halloween highlights.
         */

        drawRect(
            vec2(
                x - 37 * scale,
                baseY -
                    125 * scale,
            ),
            vec2(
                25 * scale,
                18 * scale,
            ),
            rgb(
                0.075,
                0.025,
                0.085,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 25 * scale,
                baseY -
                    150 * scale,
            ),
            vec2(
                28 * scale,
                16 * scale,
            ),
            rgb(
                0.095,
                0.030,
                0.095,
            ),
            0,
            false,
            true,
        );

        /*
         * Hanging orange lights.
         */

        this.renderTinyLight(
            x - 42 * scale,
            baseY - 116 * scale,
        );

        this.renderTinyLight(
            x + 42 * scale,
            baseY - 142 * scale,
        );
    }

    /*
     * ============================================================
     * FESTIVAL TENT
     * ============================================================
     */

    private renderFestivalTent(
        x: number,
        baseY: number,
    ): void {
        this.addLight(x - 56, baseY - 63, 12, 'string');
        this.addLight(x + 56, baseY - 63, 12, 'string');

        /* The roof lantern, drawn by renderLantern in the fallback only. */
        this.addLight(x, baseY - 142 - 83 * 0.55, 26 * 0.55, 'lantern');

        /*
         * Asset covers the tent, its roof lantern and both glowing windows.
         * Extent runs 200.8 above baseY to 14 below it.
         */
        if (
            drawAsset(
                AssetId.SCENERY_FESTIVAL_TENT,
                x,
                baseY - 93.4,
                180,
                214.8,
            )
        ) {
            return;
        }

        /*
         * Shadow.
         */

        drawRect(
            vec2(
                x,
                baseY + 4,
            ),
            vec2(
                180,
                20,
            ),
            rgb(
                0.008,
                0.018,
                0.010,
            ),
            0,
            false,
            true,
        );

        /*
         * Main dark silhouette.
         */

        drawRect(
            vec2(
                x,
                baseY - 56,
            ),
            vec2(
                160,
                110,
            ),
            rgb(
                0.055,
                0.018,
                0.065,
            ),
            0,
            false,
            true,
        );

        /*
         * Colored tent panels.
         */

        drawRect(
            vec2(
                x - 48,
                baseY - 58,
            ),
            vec2(
                42,
                98,
            ),
            rgb(
                0.38,
                0.055,
                0.16,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                baseY - 58,
            ),
            vec2(
                42,
                98,
            ),
            rgb(
                0.13,
                0.035,
                0.24,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 48,
                baseY - 58,
            ),
            vec2(
                42,
                98,
            ),
            rgb(
                0.38,
                0.055,
                0.16,
            ),
            0,
            false,
            true,
        );

        /*
         * Roof.
         */

        drawRect(
            vec2(
                x,
                baseY - 113,
            ),
            vec2(
                178,
                32,
            ),
            rgb(
                0.22,
                0.035,
                0.25,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                baseY - 132,
            ),
            vec2(
                105,
                18,
            ),
            rgb(
                0.85,
                0.25,
                0.08,
            ),
            0,
            false,
            true,
        );

        /*
         * Center roof light.
         */

        this.renderLantern(
            x,
            baseY - 142,
            0.55,
            false,
        );

        /*
         * Entrance.
         */

        drawRect(
            vec2(
                x,
                baseY - 45,
            ),
            vec2(
                48,
                65,
            ),
            rgb(
                0.008,
                0.006,
                0.015,
            ),
            0,
            false,
            true,
        );

        /*
         * Counter.
         */

        drawRect(
            vec2(
                x,
                baseY - 13,
            ),
            vec2(
                72,
                12,
            ),
            rgb(
                0.58,
                0.19,
                0.07,
            ),
            0,
            false,
            true,
        );

        /*
         * Little glowing windows.
         */

        this.renderTinyLight(
            x - 56,
            baseY - 63,
        );

        this.renderTinyLight(
            x + 56,
            baseY - 63,
        );
    }

    /*
     * ============================================================
     * HAUNTED HOUSE
     * ============================================================
     */

    private renderHauntedHouse(
        x: number,
        baseY: number,
    ): void {
        this.addLight(x - 38, baseY - 68, 16, 'window');
        this.addLight(x + 38, baseY - 68, 16, 'window');

        /*
         * Asset covers the house, both lit windows, door and signboard.
         * Extent runs 171 above baseY to 16 below it.
         */
        if (
            drawAsset(
                AssetId.SCENERY_HAUNTED_HOUSE,
                x,
                baseY - 77.5,
                180,
                187,
            )
        ) {
            return;
        }

        /*
         * Shadow.
         */

        drawRect(
            vec2(
                x,
                baseY + 5,
            ),
            vec2(
                180,
                22,
            ),
            rgb(
                0.008,
                0.015,
                0.010,
            ),
            0,
            false,
            true,
        );

        /*
         * Building body.
         */

        drawRect(
            vec2(
                x,
                baseY - 65,
            ),
            vec2(
                150,
                130,
            ),
            rgb(
                0.075,
                0.030,
                0.095,
            ),
            0,
            false,
            true,
        );

        /*
         * Side boards.
         */

        drawRect(
            vec2(
                x - 62,
                baseY - 65,
            ),
            vec2(
                10,
                125,
            ),
            rgb(
                0.14,
                0.055,
                0.12,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 62,
                baseY - 65,
            ),
            vec2(
                10,
                125,
            ),
            rgb(
                0.14,
                0.055,
                0.12,
            ),
            0,
            false,
            true,
        );

        /*
         * Roof silhouette.
         */

        drawRect(
            vec2(
                x,
                baseY - 138,
            ),
            vec2(
                178,
                30,
            ),
            rgb(
                0.035,
                0.018,
                0.045,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                baseY - 157,
            ),
            vec2(
                95,
                28,
            ),
            rgb(
                0.045,
                0.020,
                0.055,
            ),
            0,
            false,
            true,
        );

        /*
         * Windows.
         */

        this.renderHauntedWindow(
            x - 38,
            baseY - 68,
        );

        this.renderHauntedWindow(
            x + 38,
            baseY - 68,
        );

        /*
         * Door.
         */

        drawRect(
            vec2(
                x,
                baseY - 44,
            ),
            vec2(
                42,
                72,
            ),
            rgb(
                0.015,
                0.008,
                0.020,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 13,
                baseY - 44,
            ),
            vec2(
                5,
                5,
            ),
            rgb(
                0.75,
                0.48,
                0.15,
            ),
            0,
            false,
            true,
        );

        /*
         * Haunted sign.
         */

        drawRect(
            vec2(
                x,
                baseY - 124,
            ),
            vec2(
                62,
                28,
            ),
            rgb(
                0.20,
                0.035,
                0.18,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                baseY - 124,
            ),
            vec2(
                42,
                4,
            ),
            rgb(
                0.85,
                0.24,
                0.07,
            ),
            0,
            false,
            true,
        );
    }

    private renderHauntedWindow(
        x: number,
        y: number,
    ): void {
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                34,
                46,
            ),
            rgb(
                0.012,
                0.008,
                0.018,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                23,
                33,
            ),
            rgb(
                0.90,
                0.30,
                0.06,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                4,
                36,
            ),
            rgb(
                0.035,
                0.015,
                0.025,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                28,
                4,
            ),
            rgb(
                0.035,
                0.015,
                0.025,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * FENCE
     * ============================================================
     */

    private renderFence(
        x: number,
        y: number,
        scale: number,
    ): void {
        this.addLight(x - 25 * scale, y - 52 * scale, 8 * scale, 'string');
        this.addLight(x + 25 * scale, y - 52 * scale, 8 * scale, 'string');

        /*
         * Asset covers all three posts, both rails and the two small lights.
         * Extent runs 71 above the anchor, with the post feet on the anchor.
         */
        if (
            drawAsset(
                AssetId.SCENERY_FENCE,
                x,
                y - 35.5 * scale,
                124 * scale,
                71 * scale,
            )
        ) {
            return;
        }

        const postWidth =
            10 * scale;

        const postHeight =
            60 * scale;

        /*
         * Three posts.
         */

        for (const offset of [-52, 0, 52]) {
            drawRect(
                vec2(
                    x + offset * scale,
                    y - postHeight / 2,
                ),
                vec2(
                    postWidth,
                    postHeight,
                ),
                rgb(
                    0.075,
                    0.030,
                    0.025,
                ),
                0,
                false,
                true,
            );

            drawRect(
                vec2(
                    x + offset * scale,
                    y - postHeight - 5 * scale,
                ),
                vec2(
                    20 * scale,
                    12 * scale,
                ),
                rgb(
                    0.11,
                    0.040,
                    0.025,
                ),
                0,
                false,
                true,
            );
        }

        /*
         * Rails.
         */

        drawRect(
            vec2(
                x,
                y - 22 * scale,
            ),
            vec2(
                110 * scale,
                8 * scale,
            ),
            rgb(
                0.10,
                0.038,
                0.030,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y - 47 * scale,
            ),
            vec2(
                110 * scale,
                7 * scale,
            ),
            rgb(
                0.08,
                0.030,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Small festival flags.
         */

        this.renderTinyLight(
            x - 25 * scale,
            y - 52 * scale,
        );

        this.renderTinyLight(
            x + 25 * scale,
            y - 52 * scale,
        );
    }

    /*
     * ============================================================
     * PUMPKINS
     * ============================================================
     */

    private renderPumpkinPatch(
        x: number,
        baseY: number,
        scale: number,
    ): void {
        const pumpkins = [
            [-42, 0, 1.0],
            [-15, -8, 0.82],
            [16, 2, 1.10],
            [43, 4, 0.72],
            [-25, 25, 0.68],
            [22, 26, 0.76],
        ];

        for (const [
            offsetX,
            offsetY,
            pumpkinScale,
        ] of pumpkins) {
            this.renderPumpkin(
                x +
                    offsetX * scale,
                baseY +
                    offsetY * scale,
                scale *
                    pumpkinScale,
            );
        }
    }

    private renderPumpkin(
        x: number,
        y: number,
        scale: number,
    ): void {
        /*
         * Most-drawn asset in the game: 48 instances per frame across the four
         * ground sections. Extent runs 22.5 above the anchor to 17.5 below.
         */
        if (
            drawAsset(
                AssetId.SCENERY_PUMPKIN_GROUND,
                x,
                y - 2.5 * scale,
                36 * scale,
                40 * scale,
            )
        ) {
            return;
        }

        /*
         * Ground shadow.
         */

        drawRect(
            vec2(
                x,
                y + 13 * scale,
            ),
            vec2(
                36 * scale,
                9 * scale,
            ),
            rgb(
                0.008,
                0.018,
                0.008,
            ),
            0,
            false,
            true,
        );

        /*
         * Dark pumpkin silhouette.
         */

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                34 * scale,
                29 * scale,
            ),
            rgb(
                0.32,
                0.075,
                0.025,
            ),
            0,
            false,
            true,
        );

        /*
         * Pumpkin lobes.
         */

        drawRect(
            vec2(
                x - 10 * scale,
                y,
            ),
            vec2(
                13 * scale,
                24 * scale,
            ),
            rgb(
                0.82,
                0.24,
                0.045,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 10 * scale,
                y,
            ),
            vec2(
                13 * scale,
                24 * scale,
            ),
            rgb(
                0.72,
                0.17,
                0.035,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                12 * scale,
                27 * scale,
            ),
            rgb(
                0.92,
                0.31,
                0.055,
            ),
            0,
            false,
            true,
        );

        /*
         * Pumpkin stem.
         */

        drawRect(
            vec2(
                x,
                y - 18 * scale,
            ),
            vec2(
                7 * scale,
                9 * scale,
            ),
            rgb(
                0.12,
                0.24,
                0.055,
            ),
            0,
            false,
            true,
        );

        /*
         * Jack-o-lantern face.
         */

        drawRect(
            vec2(
                x - 6 * scale,
                y - 2 * scale,
            ),
            vec2(
                6 * scale,
                5 * scale,
            ),
            rgb(
                1,
                0.78,
                0.16,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x + 6 * scale,
                y - 2 * scale,
            ),
            vec2(
                6 * scale,
                5 * scale,
            ),
            rgb(
                1,
                0.78,
                0.16,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y + 7 * scale,
            ),
            vec2(
                13 * scale,
                4 * scale,
            ),
            rgb(
                1,
                0.62,
                0.10,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * LANTERN
     * ============================================================
     */

    /**
     * @param withLight false for the tent's roof lantern, whose glow the
     *                  tent adds itself so it shows in every render mode.
     */
    private renderLantern(
        x: number,
        y: number,
        scale: number,
        withLight = true,
    ): void {
        if (withLight) {
            this.addLight(x, y - 83 * scale, 26 * scale, 'lantern');
        }

        /*
         * Asset covers pole, housing, flame and the soft glow. Extent runs 107
         * above the anchor, with the pole foot on the anchor.
         *
         * Also used by the festival tent at 0.55 scale for its roof light.
         */
        if (
            drawAsset(
                AssetId.SCENERY_LANTERN,
                x,
                y - 53.5 * scale,
                48 * scale,
                107 * scale,
            )
        ) {
            return;
        }

        /*
         * Pole.
         */

        drawRect(
            vec2(
                x,
                y - 32 * scale,
            ),
            vec2(
                7 * scale,
                64 * scale,
            ),
            rgb(
                0.035,
                0.025,
                0.030,
            ),
            0,
            false,
            true,
        );

        /*
         * Lantern top.
         */

        drawRect(
            vec2(
                x,
                y - 67 * scale,
            ),
            vec2(
                25 * scale,
                8 * scale,
            ),
            rgb(
                0.065,
                0.040,
                0.045,
            ),
            0,
            false,
            true,
        );

        /*
         * Glow.
         */

        drawRect(
            vec2(
                x,
                y - 83 * scale,
            ),
            vec2(
                48 * scale,
                48 * scale,
            ),
            rgb(
                0.24,
                0.11,
                0.025,
                0.28,
            ),
            0,
            false,
            true,
        );

        /*
         * Lantern body.
         */

        drawRect(
            vec2(
                x,
                y - 83 * scale,
            ),
            vec2(
                29 * scale,
                32 * scale,
            ),
            rgb(
                0.075,
                0.040,
                0.035,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y - 83 * scale,
            ),
            vec2(
                17 * scale,
                23 * scale,
            ),
            rgb(
                1.0,
                0.48,
                0.10,
            ),
            0,
            false,
            true,
        );

        /*
         * Cross bars.
         */

        drawRect(
            vec2(
                x,
                y - 83 * scale,
            ),
            vec2(
                4 * scale,
                28 * scale,
            ),
            rgb(
                0.035,
                0.020,
                0.020,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y - 83 * scale,
            ),
            vec2(
                24 * scale,
                4 * scale,
            ),
            rgb(
                0.035,
                0.020,
                0.020,
            ),
            0,
            false,
            true,
        );
    }

    /*
     * ============================================================
     * SMALL LIGHT
     * ============================================================
     */

    private renderTinyLight(
        x: number,
        y: number,
    ): void {
        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                15,
                15,
            ),
            rgb(
                0.25,
                0.10,
                0.025,
                0.30,
            ),
            0,
            false,
            true,
        );

        drawRect(
            vec2(
                x,
                y,
            ),
            vec2(
                7,
                7,
            ),
            rgb(
                1,
                0.60,
                0.12,
            ),
            0,
            false,
            true,
        );
    }
}
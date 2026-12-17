// RENDERING LAYER
// A small, reusable effects system: pooled particles, floating text, screen
// flashes and screen shake. It knows nothing about gameplay - GameVfx decides
// what to spawn and when, from presets in VfxPresets.

import {
    drawCircle,
    drawEllipse,
    drawLine,
    drawRect,
    drawTextScreen,
    mainCanvasSize,
    mainContext,
    vec2,
} from 'littlejsengine';

import { VFX_TONES, tone, type Tone } from './VfxPalette';

/**
 * Where a particle is drawn:
 *
 * - ambient  behind obstacles, pickups and the player
 * - world    in front of the player, still inside the shaken world
 * - screen   over the world and under the HUD, never shaken
 * - hud      over the HUD: small, brief effects aimed at a HUD element
 */
export type VfxLayer = 'ambient' | 'world' | 'screen' | 'hud';

export type ParticleShape =
    | 'square'
    | 'circle'
    | 'streak'
    | 'ring'
    | 'sparkle'
    | 'ghost'
    /** A tiny jack-o'-lantern. */
    | 'pumpkin'
    /** A forked bolt of lightning from the particle down `length` pixels. */
    | 'bolt';

type Range = readonly [number, number];

/**
 * Data describing one kind of burst. Every effect in the game is one of these
 * plus a position - there is no per-event particle code.
 *
 * Distances and speeds are at gameplay scale 1.0 and are multiplied by the
 * scale passed to emit(), so effects shrink with the lanes on a phone.
 */
export interface BurstPreset {
    shape: ParticleShape;
    layer: VfxLayer;
    count: Range;

    /** Pixels per second. */
    speed: Range;

    /** Centre of the emission cone, radians; 0 is right, PI/2 is down. */
    angle: number;

    /** Full width of the cone, radians. */
    spread: number;

    /** Seconds. */
    life: Range;

    /** Pixels; diameter for round shapes, length for sparkles. */
    size: Range;

    /** Size at the end of the life, as a multiple of the start size. */
    sizeEnd: number;

    tones: readonly Tone[];

    alpha: number;

    /** Pixels per second squared, added to the vertical velocity. */
    gravity?: number;

    /** Fraction of velocity lost per second. */
    drag?: number;

    /**
     * Share of the world's scroll speed the particle moves with: 1 for
     * effects left on the ground, 0 for effects that float in the air.
     */
    scroll?: number;

    /** Random offset from the emit point, pixels. */
    spawnRadius?: number;

    /** Share of the life spent fading in. */
    fadeIn?: number;

    /** Twinkle. */
    flicker?: boolean;

    /** Streaks: trail length in pixels. Rings: stroke width. */
    length?: number;

    /** Rings: vertical squash, so a ground ring lies flat. */
    squash?: number;
}

export interface EmitOptions {
    /** Gameplay scale for sizes, speeds and offsets. */
    scale?: number;

    /** Multiplies the preset's count. */
    countScale?: number;

    /** Replaces the preset's cone direction. */
    angle?: number;

    /** Multiplies the preset's speed. */
    speedScale?: number;
}

export interface TextStyle {
    size: number;
    tone: Tone;
    life: number;

    /** Pixels the text drifts upwards over its life. */
    rise: number;

    layer?: 'screen';
}

class Particle {
    active = false;
    layer: VfxLayer = 'world';
    shape: ParticleShape = 'square';
    x = 0;
    y = 0;
    vx = 0;
    vy = 0;
    dirX = 0;
    dirY = 1;
    gravity = 0;
    drag = 0;
    scroll = 0;
    age = 0;
    life = 1;
    size = 1;
    sizeEnd = 1;
    tone: Tone = VFX_TONES.white;
    alpha = 1;
    fadeIn = 0;
    flicker = false;
    seed = 0;
    length = 0;
    squash = 1;
}

export class FloatingText {
    active = false;

    /**
     * Changes every time the slot is reused, so a caller holding on to a
     * text can tell whether it is still theirs.
     */
    id = 0;

    text = '';
    x = 0;
    y = 0;
    age = 0;
    life = 1;
    size = 16;
    tone: Tone = VFX_TONES.white;
    rise = 0;

    /** Restarts the pop, for text that is updated in place. */
    refresh(text: string): void {
        this.text = text;
        this.age = Math.min(this.age, 0.05);
    }
}

class Flash {
    active = false;
    tone: Tone = VFX_TONES.white;
    alpha = 0;
    age = 0;
    life = 1;
}

/*
 * Pool sizes. Effects past the cap are simply skipped - a dropped spark is
 * invisible, a frame-rate dip on a phone is not.
 */
const MAX_PARTICLES = 260;
const MAX_TEXTS = 8;
const MAX_FLASHES = 3;

/** Particles this far outside the canvas are retired. */
const CULL_MARGIN = 80;

function random(range: Range): number {
    return range[0] + Math.random() * (range[1] - range[0]);
}

function pick<T>(items: readonly T[]): T {
    return items[Math.floor(Math.random() * items.length)];
}

function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

export class VfxSystem {
    private readonly particles: Particle[] = Array.from(
        { length: MAX_PARTICLES },
        () => new Particle(),
    );

    private readonly texts: FloatingText[] = Array.from(
        { length: MAX_TEXTS },
        () => new FloatingText(),
    );

    private readonly flashes: Flash[] = Array.from(
        { length: MAX_FLASHES },
        () => new Flash(),
    );

    /** Where the next free-slot search starts. */
    private cursor = 0;

    private textIds = 0;

    private readonly layerCounts: Record<VfxLayer, number> = {
        ambient: 0,
        world: 0,
        screen: 0,
        hud: 0,
    };

    private clock = 0;

    private shakeStrength = 0;
    private shakeTime = 0;
    private shakeDuration = 1;
    private shakeX = 0;
    private shakeY = 0;

    /* =================================================================
     * SPAWNING
     * ================================================================= */

    emit(
        preset: BurstPreset,
        x: number,
        y: number,
        options: EmitOptions = {},
    ): void {
        const scale = options.scale ?? 1;

        const count = Math.round(
            random(preset.count) * (options.countScale ?? 1),
        );

        const centre = options.angle ?? preset.angle;

        for (let index = 0; index < count; index++) {
            const particle = this.acquire();

            if (!particle) {
                return;
            }

            const angle =
                centre + (Math.random() - 0.5) * preset.spread;

            const speed =
                random(preset.speed) *
                scale *
                (options.speedScale ?? 1);

            const offset =
                Math.sqrt(Math.random()) *
                (preset.spawnRadius ?? 0) *
                scale;

            const offsetAngle = Math.random() * Math.PI * 2;

            particle.active = true;
            particle.layer = preset.layer;
            particle.shape = preset.shape;
            particle.x = x + Math.cos(offsetAngle) * offset;
            particle.y = y + Math.sin(offsetAngle) * offset;
            particle.dirX = Math.cos(angle);
            particle.dirY = Math.sin(angle);
            particle.vx = particle.dirX * speed;
            particle.vy = particle.dirY * speed;
            particle.gravity = (preset.gravity ?? 0) * scale;
            particle.drag = preset.drag ?? 0;
            particle.scroll = preset.scroll ?? 0;
            particle.age = 0;
            particle.life = random(preset.life);
            particle.size = random(preset.size) * scale;
            particle.sizeEnd = preset.sizeEnd;
            particle.tone = pick(preset.tones);
            particle.alpha = preset.alpha;
            particle.fadeIn = preset.fadeIn ?? 0;
            particle.flicker = preset.flicker ?? false;
            particle.seed = Math.random() * 100;
            particle.length = (preset.length ?? 0) * scale;
            particle.squash = preset.squash ?? 1;

            this.layerCounts[particle.layer]++;
        }
    }

    /** Next free particle, or null when the pool is full. */
    private acquire(): Particle | null {
        for (let step = 0; step < MAX_PARTICLES; step++) {
            const index = (this.cursor + step) % MAX_PARTICLES;

            if (!this.particles[index].active) {
                this.cursor = (index + 1) % MAX_PARTICLES;

                return this.particles[index];
            }
        }

        return null;
    }

    /** Floating text. Returns it so a caller can update it in place. */
    text(
        text: string,
        x: number,
        y: number,
        style: TextStyle,
    ): FloatingText | null {
        const slot =
            this.texts.find((candidate) => !candidate.active) ??
            null;

        if (!slot) {
            return null;
        }

        slot.active = true;
        slot.id = ++this.textIds;
        slot.text = text;
        slot.x = x;
        slot.y = y;
        slot.age = 0;
        slot.life = style.life;
        slot.size = style.size;
        slot.tone = style.tone;
        slot.rise = style.rise;

        return slot;
    }

    /** A full-screen tint that fades out over `life` seconds. */
    flash(
        color: Tone,
        alpha: number,
        life: number,
    ): void {
        const slot =
            this.flashes.find((candidate) => !candidate.active) ??
            this.flashes[0];

        slot.active = true;
        slot.tone = color;
        slot.alpha = alpha;
        slot.age = 0;
        slot.life = life;
    }

    /**
     * Shakes the world layer. A new shake never weakens one already running.
     *
     * @param strength peak offset in pixels
     */
    shake(
        strength: number,
        duration: number,
    ): void {
        if (strength < this.currentShakeAmplitude()) {
            return;
        }

        this.shakeStrength = strength;
        this.shakeTime = duration;
        this.shakeDuration = duration;
    }

    /** Active particles on a layer, for emitters that keep a steady count. */
    countOn(layer: VfxLayer): number {
        return this.layerCounts[layer];
    }

    /** Retires every effect, for a new run. */
    clear(): void {
        for (const particle of this.particles) {
            particle.active = false;
        }

        for (const text of this.texts) {
            text.active = false;
        }

        for (const flash of this.flashes) {
            flash.active = false;
        }

        this.layerCounts.ambient = 0;
        this.layerCounts.world = 0;
        this.layerCounts.screen = 0;
        this.layerCounts.hud = 0;

        this.shakeTime = 0;
        this.shakeX = 0;
        this.shakeY = 0;
    }

    /* =================================================================
     * UPDATE
     * ================================================================= */

    /**
     * Advances every effect. Not called while paused, which is what freezes
     * effects with the rest of the game.
     *
     * @param worldSpeed scroll speed in pixels per second, 0 when stopped
     */
    update(dt: number, worldSpeed: number): void {
        this.clock += dt;

        const right = mainCanvasSize.x + CULL_MARGIN;
        const bottom = mainCanvasSize.y + CULL_MARGIN;

        for (const particle of this.particles) {
            if (!particle.active) {
                continue;
            }

            particle.age += dt;

            if (particle.drag > 0) {
                const keep = Math.max(0, 1 - particle.drag * dt);

                particle.vx *= keep;
                particle.vy *= keep;
            }

            particle.vy += particle.gravity * dt;
            particle.x += particle.vx * dt;
            particle.y +=
                (particle.vy + worldSpeed * particle.scroll) * dt;

            if (
                particle.age >= particle.life ||
                particle.x < -CULL_MARGIN ||
                particle.x > right ||
                particle.y < -CULL_MARGIN ||
                particle.y > bottom
            ) {
                particle.active = false;

                this.layerCounts[particle.layer]--;
            }
        }

        for (const text of this.texts) {
            if (text.active) {
                text.age += dt;
                text.active = text.age < text.life;
            }
        }

        for (const flash of this.flashes) {
            if (flash.active) {
                flash.age += dt;
                flash.active = flash.age < flash.life;
            }
        }

        this.updateShake(dt);
    }

    private updateShake(dt: number): void {
        if (this.shakeTime <= 0) {
            this.shakeX = 0;
            this.shakeY = 0;

            return;
        }

        this.shakeTime = Math.max(0, this.shakeTime - dt);

        const amplitude = this.currentShakeAmplitude();

        /* Two incommensurate frequencies read as a jolt, not a wobble. */
        this.shakeX = amplitude * Math.sin(this.clock * 91);
        this.shakeY = amplitude * Math.cos(this.clock * 73 + 1.3);
    }

    /** Eases out quadratically, so a shake hits hard and settles fast. */
    private currentShakeAmplitude(): number {
        if (this.shakeTime <= 0) {
            return 0;
        }

        const remaining = this.shakeTime / this.shakeDuration;

        return this.shakeStrength * remaining * remaining;
    }

    /* =================================================================
     * RENDER
     * ================================================================= */

    /**
     * Runs `draw` offset by the current shake.
     *
     * Zooms in just enough that the canvas edge never shows, so the shake
     * reads as an impact rather than the picture slipping.
     */
    withShake(draw: () => void): void {
        const context = mainContext;

        if (
            !context ||
            (this.shakeX === 0 && this.shakeY === 0)
        ) {
            draw();

            return;
        }

        const centreX = mainCanvasSize.x / 2;
        const centreY = mainCanvasSize.y / 2;

        const zoom =
            1 +
            (2 *
                Math.max(
                    Math.abs(this.shakeX),
                    Math.abs(this.shakeY),
                )) /
                Math.min(mainCanvasSize.x, mainCanvasSize.y);

        context.save();

        context.translate(centreX, centreY);
        context.scale(zoom, zoom);
        context.translate(
            -centreX + this.shakeX,
            -centreY + this.shakeY,
        );

        try {
            draw();
        } finally {
            context.restore();
        }
    }

    render(layer: VfxLayer): void {
        if (this.layerCounts[layer] > 0) {
            for (const particle of this.particles) {
                if (particle.active && particle.layer === layer) {
                    this.renderParticle(particle);
                }
            }
        }

        if (layer !== 'screen') {
            return;
        }

        for (const flash of this.flashes) {
            if (flash.active) {
                this.renderFlash(flash);
            }
        }

        for (const text of this.texts) {
            if (text.active) {
                this.renderText(text);
            }
        }
    }

    private renderParticle(particle: Particle): void {
        const progress = particle.age / particle.life;

        let alpha =
            particle.alpha *
            Math.min(1, (1 - progress) / 0.4);

        if (particle.fadeIn > 0) {
            alpha *= Math.min(1, progress / particle.fadeIn);
        }

        if (particle.flicker) {
            alpha *=
                0.55 +
                0.45 *
                    Math.sin(particle.age * 18 + particle.seed);
        }

        if (alpha <= 0.01) {
            return;
        }

        const size =
            particle.size *
            (1 + (particle.sizeEnd - 1) * progress);

        const color = tone(particle.tone, alpha);
        const pos = vec2(particle.x, particle.y);

        switch (particle.shape) {
            case 'square':
                drawRect(pos, vec2(size, size), color, 0, false, true);

                return;

            case 'circle':
                drawCircle(pos, size, color, 0, undefined, false, true);

                return;

            case 'ring':
                drawEllipse(
                    pos,
                    vec2(size, size * particle.squash),
                    tone(particle.tone, 0),
                    0,
                    Math.max(1, particle.length * (1 - progress * 0.6)),
                    color,
                    false,
                    true,
                );

                return;

            case 'streak':
                drawLine(
                    pos,
                    vec2(
                        particle.x - particle.dirX * particle.length,
                        particle.y - particle.dirY * particle.length,
                    ),
                    size,
                    color,
                    vec2(),
                    0,
                    false,
                    true,
                );

                return;

            case 'sparkle':
                drawRect(pos, vec2(size, size * 0.28), color, 0, false, true);
                drawRect(pos, vec2(size * 0.28, size), color, 0, false, true);

                return;

            case 'ghost':
                drawGhost(particle.x, particle.y, size, alpha, particle.tone);

                return;

            case 'pumpkin':
                drawMiniPumpkin(particle.x, particle.y, size, alpha, particle.tone);

                return;

            case 'bolt':
                drawBolt(
                    particle.x,
                    particle.y,
                    size,
                    particle.length,
                    alpha,
                    particle.seed,
                );
        }
    }

    private renderFlash(flash: Flash): void {
        drawRect(
            vec2(mainCanvasSize.x / 2, mainCanvasSize.y / 2),
            vec2(mainCanvasSize.x, mainCanvasSize.y),
            tone(flash.tone, flash.alpha * (1 - flash.age / flash.life)),
            0,
            false,
            true,
        );
    }

    /** Pops in with a small overshoot, drifts up, fades over the last third. */
    private renderText(text: FloatingText): void {
        const progress = text.age / text.life;

        const pop =
            progress < 0.12
                ? 0.6 + 0.55 * (progress / 0.12)
                : progress < 0.22
                  ? 1.15 - 0.15 * ((progress - 0.12) / 0.1)
                  : 1;

        const alpha = Math.min(1, (1 - progress) / 0.35);
        const size = text.size * pop;

        drawTextScreen(
            text.text,
            vec2(text.x, text.y - text.rise * easeOutCubic(progress)),
            size,
            tone(text.tone, alpha),
            Math.max(2, size * 0.14),
            tone(VFX_TONES.outline, alpha),
            'center',
            undefined,
            undefined,
            mainCanvasSize.x * 0.92,
        );
    }
}

/** A tiny jack-o'-lantern: an orange body, a green stem, a triangle-eyed face that glows. */
function drawMiniPumpkin(
    x: number,
    y: number,
    size: number,
    alpha: number,
    body: Tone,
): void {
    drawCircle(vec2(x, y), size * 0.5, tone(body, alpha), 0, undefined, false, true);

    drawRect(
        vec2(x, y - size * 0.55),
        vec2(size * 0.16, size * 0.24),
        tone(VFX_TONES.lime, alpha),
        0,
        false,
        true,
    );

    const face = tone(VFX_TONES.plum, alpha);

    for (const side of [-1, 1]) {
        drawRect(
            vec2(x + side * size * 0.19, y - size * 0.08),
            vec2(size * 0.15, size * 0.15),
            face,
            Math.PI / 4,
            false,
            true,
        );
    }

    drawRect(vec2(x, y + size * 0.22), vec2(size * 0.42, size * 0.1), face, 0, false, true);
}

/**
 * A forked bolt from (x, y) straight down for `length` pixels: a zigzag of thick, glowing lime segments with a
 * white-hot core. The jitter comes from `seed`, so the same bolt looks the same on every frame of its life.
 */
function drawBolt(
    x: number,
    y: number,
    width: number,
    length: number,
    alpha: number,
    seed: number,
): void {
    const segments = 8;
    let previous = vec2(x, y);

    for (let index = 1; index <= segments; index++) {
        const along = index / segments;

        const next = vec2(
            x + Math.sin(seed * 12.9 + index * 2.3) * width * 5 * Math.min(1, along * 1.6),
            y + length * along,
        );

        drawLine(previous, next, width * 3.4, tone(VFX_TONES.lime, alpha * 0.5), vec2(), 0, false, true);
        drawLine(previous, next, width, tone(VFX_TONES.white, alpha), vec2(), 0, false, true);

        previous = next;
    }
}

/**
 * A small sheet-ghost silhouette: round head, body, scalloped hem and two
 * eyes - the player's ghost in miniature, from the same flat shapes.
 */
function drawGhost(
    x: number,
    y: number,
    size: number,
    alpha: number,
    body: Tone,
): void {
    const color = tone(body, alpha);

    drawCircle(vec2(x, y - size * 0.12), size * 0.8, color, 0, undefined, false, true);

    drawRect(
        vec2(x, y + size * 0.14),
        vec2(size * 0.8, size * 0.52),
        color,
        0,
        false,
        true,
    );

    for (const offset of [-0.27, 0, 0.27]) {
        drawCircle(
            vec2(x + size * offset, y + size * 0.4),
            size * 0.27,
            color,
            0,
            undefined,
            false,
            true,
        );
    }

    const eye = tone(VFX_TONES.outline, alpha * 0.85);

    for (const side of [-1, 1]) {
        drawRect(
            vec2(x + side * size * 0.14, y - size * 0.1),
            vec2(size * 0.11, size * 0.17),
            eye,
            0,
            false,
            true,
        );
    }
}

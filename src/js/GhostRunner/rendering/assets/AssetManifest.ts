// RENDERING LAYER
// Registry mapping logical asset ids to file metadata (category, filename,
// reference size). Gameplay, collision, scoring, and game-state logic belong
// elsewhere.

import { AssetId } from './AssetId';

export type AssetCategory =
    | 'player'
    | 'obstacles'
    | 'track'
    | 'environment'
    | 'pickups'
    | 'hud';

export interface AssetDefinition {
    /** Folder the file lives in, inside png/ and inside svg/. */
    category: AssetCategory;

    /**
     * Filename WITHOUT extension.
     *
     * The same stem is used for both formats, so PNG mode loads
     * `png/<category>/<file>.png` and SVG mode loads `svg/<category>/<file>.svg`.
     */
    file: string;

    /**
     * Reference drawing size in CSS pixels at scale 1.0, measured from the
     * procedural renderer's actual drawn extent (not its collision box).
     *
     * This is documentation for the artist and a sanity reference for review.
     * It is NOT used to position anything - each renderer passes the destination
     * rectangle explicitly, so artwork delivered at another resolution still
     * lands in the right place.
     */
    referenceWidth: number;
    referenceHeight: number;

    /** Artwork needs an alpha channel. */
    transparent: boolean;

    /** Artwork must repeat seamlessly along Y. */
    tileableY: boolean;

    /** Short human note surfaced in the debug report. */
    note: string;
}

/**
 * The single authoritative registry of logical assets.
 *
 * Reference sizes were computed from the procedural geometry in
 * PlayerRenderer / ObstacleRenderer / TrackRenderer / BackgroundRenderer / HUD.
 * Sizes marked "viewport" are stretched at runtime and have no fixed extent.
 */
export const ASSET_MANIFEST: Record<AssetId, AssetDefinition> = {
    /* Player ------------------------------------------------------------- */
    [AssetId.PLAYER_GHOST_RUN]: {
        category: 'player',
        file: 'player-ghost-run',
        referenceWidth: 122,
        referenceHeight: 106,
        transparent: true,
        tileableY: false,
        note: 'Covers running AND jumping; jumping only rescales it to ~0.89x.',
    },
    [AssetId.PLAYER_GHOST_SLIDE]: {
        category: 'player',
        file: 'player-ghost-slide',
        referenceWidth: 122,
        referenceHeight: 72,
        transparent: true,
        tileableY: false,
        note: 'Separate flattened pose. Face forward, arms trailing back.',
    },

    /* Obstacles ---------------------------------------------------------- */
    [AssetId.OBSTACLE_BLOCK_CRATE]: {
        category: 'obstacles',
        file: 'obstacle-block-crate',
        referenceWidth: 92,
        referenceHeight: 96,
        transparent: true,
        tileableY: false,
        note: 'DODGE: SOLID and IMPASSABLE. Fitted into 92x96, never stretched. Collision stays 82x82.',
    },
    [AssetId.OBSTACLE_BLOCK_BARRELS]: {
        category: 'obstacles',
        file: 'obstacle-block-barrels',
        referenceWidth: 92,
        referenceHeight: 96,
        transparent: true,
        tileableY: false,
        note: 'DODGE: SOLID and IMPASSABLE. Fitted into 92x96, never stretched. Collision stays 82x82.',
    },
    [AssetId.OBSTACLE_BLOCK_TOMBSTONE]: {
        category: 'obstacles',
        file: 'obstacle-block-tombstone',
        referenceWidth: 92,
        referenceHeight: 96,
        transparent: true,
        tileableY: false,
        note: 'DODGE: SOLID and IMPASSABLE. Fitted into 92x96, never stretched. Collision stays 82x82.',
    },
    [AssetId.OBSTACLE_BLOCK_COFFIN]: {
        category: 'obstacles',
        file: 'obstacle-block-coffin',
        referenceWidth: 92,
        referenceHeight: 96,
        transparent: true,
        tileableY: false,
        note: 'DODGE: SOLID and IMPASSABLE. Fitted into 92x96, never stretched. Collision stays 82x82.',
    },
    [AssetId.OBSTACLE_JUMP_HURDLE]: {
        category: 'obstacles',
        file: 'obstacle-jump-hurdle',
        referenceWidth: 150,
        referenceHeight: 64,
        transparent: true,
        tileableY: false,
        note: 'JUMP: LOW and HOP-OVER-ABLE, nothing above. Fitted into 150x64, never stretched. Collision stays 110x42.',
    },
    [AssetId.OBSTACLE_JUMP_BONES]: {
        category: 'obstacles',
        file: 'obstacle-jump-bones',
        referenceWidth: 150,
        referenceHeight: 64,
        transparent: true,
        tileableY: false,
        note: 'JUMP: LOW and HOP-OVER-ABLE, nothing above. Fitted into 150x64, never stretched. Collision stays 110x42.',
    },
    [AssetId.OBSTACLE_JUMP_PUMPKINS]: {
        category: 'obstacles',
        file: 'obstacle-jump-pumpkins',
        referenceWidth: 150,
        referenceHeight: 64,
        transparent: true,
        tileableY: false,
        note: 'JUMP: LOW and HOP-OVER-ABLE, nothing above. Fitted into 150x64, never stretched. Collision stays 110x42.',
    },
    [AssetId.OBSTACLE_JUMP_GRAVES]: {
        category: 'obstacles',
        file: 'obstacle-jump-graves',
        referenceWidth: 150,
        referenceHeight: 64,
        transparent: true,
        tileableY: false,
        note: 'JUMP: LOW and HOP-OVER-ABLE, nothing above. Fitted into 150x64, never stretched. Collision stays 110x42.',
    },
    [AssetId.OBSTACLE_SLIDE_GATE]: {
        category: 'obstacles',
        file: 'obstacle-slide-gate',
        referenceWidth: 134,
        referenceHeight: 104,
        transparent: true,
        tileableY: false,
        note: 'SLIDE: bar overhead, clear gap beneath, posts to the ground. Fitted into 134x104, never stretched. Collision is the bar, 110x38.',
    },
    [AssetId.OBSTACLE_SLIDE_STALL]: {
        category: 'obstacles',
        file: 'obstacle-slide-stall',
        referenceWidth: 134,
        referenceHeight: 104,
        transparent: true,
        tileableY: false,
        note: 'SLIDE: bar overhead, clear gap beneath, posts to the ground. Fitted into 134x104, never stretched. Collision is the bar, 110x38.',
    },
    [AssetId.OBSTACLE_SLIDE_BATS]: {
        category: 'obstacles',
        file: 'obstacle-slide-bats',
        referenceWidth: 134,
        referenceHeight: 104,
        transparent: true,
        tileableY: false,
        note: 'SLIDE: bar overhead, clear gap beneath, posts to the ground. Fitted into 134x104, never stretched. Collision is the bar, 110x38.',
    },

    /* Track -------------------------------------------------------------- */
    [AssetId.TRACK_ROAD_SURFACE]: {
        category: 'track',
        file: 'track-road-surface',
        referenceWidth: 760,
        referenceHeight: 460,
        transparent: false,
        tileableY: true,
        note: 'Stretched to road width (max 760) and full canvas height.',
    },
    [AssetId.TRACK_LANE_DIVIDER]: {
        category: 'track',
        file: 'track-lane-divider',
        referenceWidth: 4,
        referenceHeight: 460,
        transparent: true,
        tileableY: true,
        note: 'Drawn twice, at both interior lane boundaries.',
    },
    [AssetId.TRACK_ROAD_DASH]: {
        category: 'track',
        file: 'track-road-dash',
        referenceWidth: 744,
        referenceHeight: 8,
        transparent: true,
        tileableY: false,
        note: 'Stretched to (roadWidth - 16). Repeats every 110px, scrolling.',
    },
    [AssetId.TRACK_ROAD_EDGE]: {
        category: 'track',
        file: 'track-road-edge',
        referenceWidth: 6,
        referenceHeight: 460,
        transparent: true,
        tileableY: true,
        note: 'Drawn at both road edges, mirrored use of one asset.',
    },
    [AssetId.TRACK_ROADSIDE_STRIP]: {
        category: 'track',
        file: 'track-roadside-strip',
        referenceWidth: 18,
        referenceHeight: 460,
        transparent: false,
        tileableY: true,
        note: 'Dark strip just outside each road edge.',
    },

    /* Environment -------------------------------------------------------- */
    [AssetId.GROUND_GRASS_TILE]: {
        category: 'environment',
        file: 'ground-grass-tile',
        referenceWidth: 1920,
        referenceHeight: 460,
        transparent: false,
        tileableY: true,
        note: 'Full-screen base layer. MUST tile seamlessly at exactly 460px. '
            + 'Absorbs the tonal bands, streaks, tufts and blades.',
    },
    [AssetId.SCENERY_TREE]: {
        category: 'environment',
        file: 'scenery-tree',
        referenceWidth: 145,
        referenceHeight: 217,
        transparent: true,
        tileableY: false,
        note: 'Bottom-centre anchor sits 14px above the bottom edge. '
            + 'Includes its 2 hanging lights. Used at 1.00x and 1.05x.',
    },
    [AssetId.SCENERY_FESTIVAL_TENT]: {
        category: 'environment',
        file: 'scenery-festival-tent',
        referenceWidth: 180,
        referenceHeight: 215,
        transparent: true,
        tileableY: false,
        note: 'Includes its roof lantern and 2 glowing windows. Left side only.',
    },
    [AssetId.SCENERY_HAUNTED_HOUSE]: {
        category: 'environment',
        file: 'scenery-haunted-house',
        referenceWidth: 180,
        referenceHeight: 187,
        transparent: true,
        tileableY: false,
        note: 'Includes its 2 lit windows. Signboard is blank. Right side only.',
    },
    [AssetId.SCENERY_FENCE]: {
        category: 'environment',
        file: 'scenery-fence',
        referenceWidth: 124,
        referenceHeight: 71,
        transparent: true,
        tileableY: false,
        note: 'All 3 posts, both rails and its 2 lights in one asset.',
    },
    [AssetId.SCENERY_PUMPKIN_GROUND]: {
        category: 'environment',
        file: 'scenery-pumpkin-ground',
        referenceWidth: 36,
        referenceHeight: 40,
        transparent: true,
        tileableY: false,
        note: 'MOST DRAWN OBJECT: 48 instances/frame at 6 scales. Keep it cheap. '
            + 'Glowing face, no teeth.',
    },
    [AssetId.SCENERY_LANTERN]: {
        category: 'environment',
        file: 'scenery-lantern',
        referenceWidth: 48,
        referenceHeight: 107,
        transparent: true,
        tileableY: false,
        note: 'Includes the soft glow. Bottom anchor at the pole foot. '
            + 'Static - does not flicker. Used at 0.85x and 0.55x.',
    },

    /* Pickups ------------------------------------------------------------ */
    [AssetId.PICKUP_COIN]: {
        category: 'pickups',
        file: 'pickup-coin',
        referenceWidth: 40,
        referenceHeight: 52,
        transparent: true,
        tileableY: false,
        note: 'Collectable coin - the score. Drawn facing the camera; the '
            + 'renderer fakes a spin by squeezing its width, so no frames.',
    },
    [AssetId.PICKUP_SOUL_FLAME]: {
        category: 'pickups',
        file: 'pickup-soul-flame',
        referenceWidth: 52,
        referenceHeight: 64,
        transparent: true,
        tileableY: false,
        note: 'Rare bonus pickup. Grants a multiplier level only - never '
            + 'coins. Should read as clearly more valuable than a coin.',
    },

    /* HUD ---------------------------------------------------------------- */
    [AssetId.HUD_COIN_ICON]: {
        category: 'hud',
        file: 'hud-coin-icon',
        referenceWidth: 16,
        referenceHeight: 16,
        transparent: true,
        tileableY: false,
        note: 'Small coin glyph shown beside the coin total on the sign.',
    },
    [AssetId.HUD_SCORE_SIGN]: {
        category: 'hud',
        file: 'hud-score-sign',
        referenceWidth: 295,
        referenceHeight: 109,
        transparent: true,
        tileableY: false,
        note: 'Includes its offset drop shadow, grain and 4 nails. Must leave '
            + 'room for SCORE / value / BEST text and a 3-skull row.',
    },
    [AssetId.HUD_LIFE_SKULL_ACTIVE]: {
        category: 'hud',
        file: 'hud-life-skull-active',
        referenceWidth: 12,
        referenceHeight: 12,
        transparent: true,
        tileableY: false,
        note: 'Life remaining. Light palette.',
    },
    [AssetId.HUD_LIFE_SKULL_SPENT]: {
        category: 'hud',
        file: 'hud-life-skull-spent',
        referenceWidth: 12,
        referenceHeight: 12,
        transparent: true,
        tileableY: false,
        note: 'Life used. Identical geometry to active, darker palette.',
    },
};

/** Relative path of an asset inside the asset root, for a given format. */
export function assetRelativePath(
    id: AssetId,
    extension: 'png' | 'svg',
): string {
    const definition = ASSET_MANIFEST[id];

    return `${extension}/${definition.category}/${definition.file}.${extension}`;
}

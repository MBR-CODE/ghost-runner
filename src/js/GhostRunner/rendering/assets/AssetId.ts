// RENDERING LAYER
// Logical asset identifiers, consumed by the asset system and renderers only.
// Gameplay, collision, scoring, and game-state logic belong elsewhere.

/**
 * Logical asset identifiers.
 *
 * These IDs are format-agnostic on purpose: PNG mode and SVG mode resolve the
 * SAME id to their own file. Nothing outside this folder should ever mention a
 * file path or a file extension.
 *
 * The list is derived from docs/rendering/ARTIST_ASSET_INVENTORY.md, using the
 * inventory's "artist-facing asset" grouping rather than one id per rectangle.
 * Small decals (bolts, wheels, skull emblems, nails, tiny lights, windows) are
 * deliberately NOT ids - they are baked into their parent asset. See
 * docs/rendering/ASSET_SYSTEM.md for that decision.
 */
export const AssetId = {
    /* Player ------------------------------------------------------------- */
    PLAYER_GHOST_RUN: 'PLAYER_GHOST_RUN',
    PLAYER_GHOST_SLIDE: 'PLAYER_GHOST_SLIDE',

    /* Obstacles ---------------------------------------------------------- */
    /* Dodge: solid, lane-filling. Change lane to avoid. */
    OBSTACLE_BLOCK_CRATE: 'OBSTACLE_BLOCK_CRATE',
    OBSTACLE_BLOCK_BARRELS: 'OBSTACLE_BLOCK_BARRELS',
    OBSTACLE_BLOCK_TOMBSTONE: 'OBSTACLE_BLOCK_TOMBSTONE',
    OBSTACLE_BLOCK_COFFIN: 'OBSTACLE_BLOCK_COFFIN',

    /* Jump: low and wide, on the ground. Jump over. */
    OBSTACLE_JUMP_HURDLE: 'OBSTACLE_JUMP_HURDLE',
    OBSTACLE_JUMP_BONES: 'OBSTACLE_JUMP_BONES',
    OBSTACLE_JUMP_PUMPKINS: 'OBSTACLE_JUMP_PUMPKINS',
    OBSTACLE_JUMP_GRAVES: 'OBSTACLE_JUMP_GRAVES',

    /* Slide: a bar overhead with a gap beneath. Slide under. */
    OBSTACLE_SLIDE_GATE: 'OBSTACLE_SLIDE_GATE',
    OBSTACLE_SLIDE_STALL: 'OBSTACLE_SLIDE_STALL',
    OBSTACLE_SLIDE_BATS: 'OBSTACLE_SLIDE_BATS',

    /* Track -------------------------------------------------------------- */
    TRACK_ROAD_SURFACE: 'TRACK_ROAD_SURFACE',
    TRACK_LANE_DIVIDER: 'TRACK_LANE_DIVIDER',
    TRACK_ROAD_DASH: 'TRACK_ROAD_DASH',
    TRACK_ROAD_EDGE: 'TRACK_ROAD_EDGE',
    TRACK_ROADSIDE_STRIP: 'TRACK_ROADSIDE_STRIP',

    /* Environment -------------------------------------------------------- */
    GROUND_GRASS_TILE: 'GROUND_GRASS_TILE',
    SCENERY_TREE: 'SCENERY_TREE',
    SCENERY_FESTIVAL_TENT: 'SCENERY_FESTIVAL_TENT',
    SCENERY_HAUNTED_HOUSE: 'SCENERY_HAUNTED_HOUSE',
    SCENERY_FENCE: 'SCENERY_FENCE',
    SCENERY_PUMPKIN_GROUND: 'SCENERY_PUMPKIN_GROUND',
    SCENERY_LANTERN: 'SCENERY_LANTERN',

    /* Pickups ------------------------------------------------------------ */
    PICKUP_COIN: 'PICKUP_COIN',
    PICKUP_SOUL_FLAME: 'PICKUP_SOUL_FLAME',

    /* HUD ---------------------------------------------------------------- */
    HUD_SCORE_SIGN: 'HUD_SCORE_SIGN',
    HUD_COIN_ICON: 'HUD_COIN_ICON',
    HUD_LIFE_SKULL_ACTIVE: 'HUD_LIFE_SKULL_ACTIVE',
    HUD_LIFE_SKULL_SPENT: 'HUD_LIFE_SKULL_SPENT',
} as const;

export type AssetId = (typeof AssetId)[keyof typeof AssetId];

export const ALL_ASSET_IDS: AssetId[] = Object.values(AssetId);

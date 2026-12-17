export interface Hitbox {
    x: number;
    y: number;
    width: number;
    height: number;
}

/**
 * Returns true when two rectangular hitboxes overlap.
 */
export function hitboxesOverlap(
    a: Hitbox,
    b: Hitbox,
): boolean {
    return (
        a.x - a.width / 2 <
            b.x + b.width / 2 &&
        a.x + a.width / 2 >
            b.x - b.width / 2 &&
        a.y - a.height / 2 <
            b.y + b.height / 2 &&
        a.y + a.height / 2 >
            b.y - b.height / 2
    );
}
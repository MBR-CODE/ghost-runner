// RENDERING LAYER
// Draws the road, lane dividers, markers, and edges. Gameplay, collision,
// scoring, and game-state logic belong elsewhere.

import {
    drawRect,
    mainCanvasSize,
    rgb,
    vec2,
} from 'littlejsengine';

import { AssetId } from '../assets/AssetId';
import { drawAsset } from '../assets/AssetRenderer';

import {
    getRoadWidth,
    LANE_COUNT,
    ROAD_MARKER_SPACING,
} from '../../core/Constants';

export class TrackRenderer {
    private scroll = 0;

    update(
        dt: number,
        speed: number,
    ): void {
        this.scroll += speed * dt;

        if (
            this.scroll >=
            ROAD_MARKER_SPACING
        ) {
            this.scroll -=
                ROAD_MARKER_SPACING;
        }
    }

    render(): void {
        const width = mainCanvasSize.x;
        const height = mainCanvasSize.y;

        const roadWidth = getRoadWidth(width);

        const roadLeft =
            (width - roadWidth) / 2;

        const roadRight =
            roadLeft + roadWidth;

        const laneWidth =
            roadWidth / LANE_COUNT;

        this.renderRoad(
            width,
            height,
            roadWidth,
        );

        this.renderLaneDividers(
            height,
            roadLeft,
            laneWidth,
        );

        this.renderRoadMarkers(
            width,
            height,
            roadWidth,
        );

        this.renderTrackEdges(
            height,
            roadLeft,
            roadRight,
        );
    }

    private renderRoad(
        width: number,
        height: number,
        roadWidth: number,
    ): void {
        /*
         * The road now covers the FULL height
         * of the actual canvas.
         */
        if (
            drawAsset(
                AssetId.TRACK_ROAD_SURFACE,
                width / 2,
                height / 2,
                roadWidth,
                height,
            )
        ) {
            return;
        }

        drawRect(
            vec2(
                width / 2,
                height / 2,
            ),
            vec2(
                roadWidth,
                height,
            ),
            rgb(
                0.055,
                0.045,
                0.075,
            ),
            0,
            false,
            true,
        );
    }

    private renderLaneDividers(
        height: number,
        roadLeft: number,
        laneWidth: number,
    ): void {
        /*
         * Three equal lanes.
         */

        const leftDivider =
            roadLeft + laneWidth;

        const rightDivider =
            roadLeft + laneWidth * 2;

        for (
            const dividerX of
            [leftDivider, rightDivider]
        ) {
            if (
                drawAsset(
                    AssetId.TRACK_LANE_DIVIDER,
                    dividerX,
                    height / 2,
                    4,
                    height,
                )
            ) {
                continue;
            }

            drawRect(
                vec2(
                    dividerX,
                    height / 2,
                ),
                vec2(
                    4,
                    height,
                ),
                rgb(
                    0.14,
                    0.12,
                    0.19,
                ),
                0,
                false,
                true,
            );
        }
    }

    private renderRoadMarkers(
        width: number,
        height: number,
        roadWidth: number,
    ): void {
        const markerHeight = 8;

        /*
         * The markings continue through the
         * entire vertical canvas.
         */

        for (
            let y =
                -ROAD_MARKER_SPACING +
                this.scroll;

            y < height;

            y += ROAD_MARKER_SPACING
        ) {
            if (
                drawAsset(
                    AssetId.TRACK_ROAD_DASH,
                    width / 2,
                    y,
                    roadWidth - 16,
                    markerHeight,
                )
            ) {
                continue;
            }

            drawRect(
                vec2(
                    width / 2,
                    y,
                ),
                vec2(
                    roadWidth - 16,
                    markerHeight,
                ),
                rgb(
                    0.065,
                    0.055,
                    0.09,
                ),
                0,
                false,
                true,
            );
        }
    }

    private renderTrackEdges(
        height: number,
        roadLeft: number,
        roadRight: number,
    ): void {
        /*
         * Road borders.
         *
         * One asset is used for both sides. The right edge is mirrored so a
         * non-symmetric border reads correctly on both sides.
         */

        for (
            const edge of
            [
                { x: roadLeft, mirrorX: false },
                { x: roadRight, mirrorX: true },
            ]
        ) {
            if (
                drawAsset(
                    AssetId.TRACK_ROAD_EDGE,
                    edge.x,
                    height / 2,
                    6,
                    height,
                    { mirrorX: edge.mirrorX },
                )
            ) {
                continue;
            }

            drawRect(
                vec2(
                    edge.x,
                    height / 2,
                ),
                vec2(
                    6,
                    height,
                ),
                rgb(
                    0.20,
                    0.14,
                    0.24,
                ),
                0,
                false,
                true,
            );
        }

        /*
         * Small dark strips outside the road.
         */

        for (
            const strip of
            [
                { x: roadLeft - 12, mirrorX: false },
                { x: roadRight + 12, mirrorX: true },
            ]
        ) {
            if (
                drawAsset(
                    AssetId.TRACK_ROADSIDE_STRIP,
                    strip.x,
                    height / 2,
                    18,
                    height,
                    { mirrorX: strip.mirrorX },
                )
            ) {
                continue;
            }

            drawRect(
                vec2(
                    strip.x,
                    height / 2,
                ),
                vec2(
                    18,
                    height,
                ),
                rgb(
                    0.035,
                    0.025,
                    0.045,
                ),
                0,
                false,
                true,
            );
        }
    }
}
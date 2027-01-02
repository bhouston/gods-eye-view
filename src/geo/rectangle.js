/**
 * @module geo/rectangle
 * @description Geodetic rectangles `{west, south, east, north}` in radians,
 * as the default renderer measures them: a rectangle whose east is less
 * than its west crosses the antimeridian.
 */
import { TWO_PI, negativePiToPi } from './vector.js';

/**
 * East-west extent, radians, across the antimeridian too.
 * @param {{ readonly west: number, readonly east: number }} rectangle
 * @returns {number}
 * @requires -Math.PI <= west && west <= Math.PI && -Math.PI <= east && east <= Math.PI
 * @ensures -0.001 <= result && result <= 6.3
 */
export function rectangleWidth({ west, east }) {
  return (east < west ? east + TWO_PI : east) - west;
}

/** North-south extent, radians. */
export const rectangleHeight = ({ south, north }) => north - south;

/**
 * The middle `{lon, lat}`, radians, across the antimeridian too.
 * @param {{ readonly west: number, readonly south: number, readonly east: number, readonly north: number }} rectangle
 * @returns {{ lon: number, lat: number }}
 * @requires -Math.PI <= west && west <= Math.PI && -Math.PI <= east && east <= Math.PI && -Math.PI / 2 <= south && south <= north && north <= Math.PI / 2
 * @ensures Math.abs(result.lat) <= 1.6
 * @ensures -Math.PI <= result.lon && result.lon <= Math.PI
 */
export function rectangleCenter({ west, south, east, north }) {
  return {
    lon: negativePiToPi((west + (east < west ? east + TWO_PI : east)) / 2),
    lat: (south + north) / 2,
  };
}

/**
 * @module geo/vector
 * @description Three-vectors as plain `{x, y, z}` objects, shapes of their
 * own for per-frame scratch (`Vec3`, `Rect`), `Math.hypot` without its
 * allocation (`hypot2`, `hypot3`), and the angle helpers the rest of `geo`
 * uses. No engine.
 */

export const TWO_PI = Math.PI * 2;
export const PI_OVER_TWO = Math.PI / 2;
export const EPSILON14 = 1e-14;

/**
 * @param {number} [x]
 * @param {number} [y]
 * @param {number} [z]
 * @returns {{ x: number, y: number, z: number }}
 * @ensures Object.is(result.x, x) && Object.is(result.y, y) && Object.is(result.z, z)
 */
export function vec(x = 0, y = 0, z = 0) {
  return { x, y, z };
}
/** Whether `v` is an object with finite x, y and z. */
export const finiteVector = (v) =>
  Boolean(v) &&
  Number.isFinite(v.x) &&
  Number.isFinite(v.y) &&
  Number.isFinite(v.z);
/**
 * A three-vector of a shape its own, for a position rewritten every frame.
 * Every `{x, y, z}` literal in the page shares one hidden shape, and once
 * any code stores a non-number in one (libraries the page loads do) each
 * number written to any of them is allocated. An instance of this class
 * shares its shape with no other code, so writing a new position into it
 * allocates nothing. Read as a plain `{x, y, z}` everywhere.
 */
export class Vec3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}
/**
 * An `{x, y, w, h}` rectangle of a shape its own, for the reason given on
 * `Vec3`: a pooled rectangle rewritten for every item of every frame.
 */
export class Rect {
  constructor(x = 0, y = 0, w = 0, h = 0) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
  }
}
/**
 * `Math.hypot(x, y)` as V8 computes it for two arguments (each magnitude
 * scaled by the larger, `Math.sqrt(a * a + b * b) * max`), allocating
 * nothing. V8 does not optimize a `Math.hypot` call: it boxes the arguments
 * and the result, about 48 B a call, which per-frame code pays on every
 * item. Every return is a computed double (NaN as `ax + ay`, zero as `max`),
 * so optimized numeric code keeps the result unboxed; a NaN input's payload
 * comes back as it was instead of canonical, which no caller can tell apart.
 * @param {number} x
 * @param {number} y
 * @returns {number}
 * @ensures Number.isNaN(x) || Number.isNaN(y) || result >= 0
 * @ensures (Math.abs(x) !== Infinity && Math.abs(y) !== Infinity) || result === Infinity
 * @ensures y !== 0 || !Number.isFinite(x) || result === Math.abs(x)
 * @ensures x !== 0 || !Number.isFinite(y) || result === Math.abs(y)
 */
export function hypot2(x, y) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === Infinity || ay === Infinity) return Infinity;
  if (ax !== ax || ay !== ay) return ax + ay;
  const max = ax > ay ? ax : ay;
  if (max === 0) return max;
  const a = ax / max;
  const b = ay / max;
  return Math.sqrt(a * a + b * b) * max;
}

/**
 * `Math.hypot(x, y, z)` as V8 computes it for three arguments (the third
 * square added with the first two's rounding compensated), allocating
 * nothing: see `hypot2`.
 */
export function hypot3(x, y, z) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax === Infinity || ay === Infinity || az === Infinity) return Infinity;
  if (ax !== ax || ay !== ay || az !== az) return ax + ay + az;
  let max = ax > ay ? ax : ay;
  if (az > max) max = az;
  if (max === 0) return max;
  let sum = 0;
  let compensation = 0;
  let n = ax / max;
  let summand = n * n - compensation;
  let preliminary = sum + summand;
  compensation = preliminary - sum - summand;
  sum = preliminary;
  n = ay / max;
  summand = n * n - compensation;
  preliminary = sum + summand;
  compensation = preliminary - sum - summand;
  sum = preliminary;
  n = az / max;
  summand = n * n - compensation;
  preliminary = sum + summand;
  sum = preliminary;
  return Math.sqrt(sum) * max;
}
export const clone = (a) => ({ x: a.x, y: a.y, z: a.z });
/**
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} b
 * @returns {{ x: number, y: number, z: number }}
 * @ensures Object.is(result.x, a.x + b.x) && Object.is(result.y, a.y + b.y) && Object.is(result.z, a.z + b.z)
 */
export function add(a, b) {
  return vec(a.x + b.x, a.y + b.y, a.z + b.z);
}
/**
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} b
 * @returns {{ x: number, y: number, z: number }}
 * @ensures Object.is(result.x, a.x - b.x) && Object.is(result.y, a.y - b.y) && Object.is(result.z, a.z - b.z)
 */
export function sub(a, b) {
  return vec(a.x - b.x, a.y - b.y, a.z - b.z);
}
/**
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @param {number} s
 * @returns {{ x: number, y: number, z: number }}
 * @ensures Object.is(result.x, a.x * s) && Object.is(result.y, a.y * s) && Object.is(result.z, a.z * s)
 */
export function scale(a, s) {
  return vec(a.x * s, a.y * s, a.z * s);
}
export const negate = (a) => vec(-a.x, -a.y, -a.z);
/**
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} b
 * @returns {number}
 * @ensures Object.is(result, a.x * b.x + a.y * b.y + a.z * b.z)
 */
export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
export const cross = (a, b) =>
  vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
/**
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @returns {number}
 * @requires Math.abs(a.x) <= 1e100 && Math.abs(a.y) <= 1e100 && Math.abs(a.z) <= 1e100
 * @ensures result >= 0
 * @ensures !(a.x === 0 && a.y === 0 && a.z === 0) || result === 0
 */
export function magnitude(a) {
  return Math.sqrt(dot(a, a));
}
/**
 * Straight-line (chord) distance, not along the surface.
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} b
 * @returns {number}
 * @requires Math.abs(a.x) <= 1e12 && Math.abs(a.y) <= 1e12 && Math.abs(a.z) <= 1e12 && Math.abs(b.x) <= 1e12 && Math.abs(b.y) <= 1e12 && Math.abs(b.z) <= 1e12
 * @ensures result >= 0
 * @ensures !(a.x === b.x && a.y === b.y && a.z === b.z) || result === 0
 */
export function distance(a, b) {
  return Math.sqrt(distanceSquared(a, b));
}
/**
 * The squared chord distance, allocating nothing: what per-frame code
 * compares and, through `Math.sqrt`, measures with (bit for bit `distance`).
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} b
 * @returns {number}
 * @requires Math.abs(a.x) <= 1e12 && Math.abs(a.y) <= 1e12 && Math.abs(a.z) <= 1e12 && Math.abs(b.x) <= 1e12 && Math.abs(b.y) <= 1e12 && Math.abs(b.z) <= 1e12
 * @ensures result >= 0
 * @ensures !(a.x === b.x && a.y === b.y && a.z === b.z) || result === 0
 */
export function distanceSquared(a, b) {
  const x = a.x - b.x,
    y = a.y - b.y,
    z = a.z - b.z;
  return x * x + y * y + z * z;
}

/**
 * Whether the eye moved more than `fraction` of its height, or turned to a
 * direction whose cosine with the previous one is under `minCos`.
 * @param {{ readonly height: number, readonly position: { readonly x: number, readonly y: number, readonly z: number }, readonly direction: { readonly x: number, readonly y: number, readonly z: number } } | null} previous
 * @param {{ readonly height: number, readonly position: { readonly x: number, readonly y: number, readonly z: number }, readonly direction: { readonly x: number, readonly y: number, readonly z: number } } | null} now
 * @param {number} fraction
 * @param {number} minCos
 * @returns {boolean}
 * @requires previous === null || (Math.abs(previous.position.x) <= 1e12 && Math.abs(previous.position.y) <= 1e12 && Math.abs(previous.position.z) <= 1e12)
 * @requires now === null || (Math.abs(now.position.x) <= 1e12 && Math.abs(now.position.y) <= 1e12 && Math.abs(now.position.z) <= 1e12)
 * @ensures (previous !== null && now !== null) || result
 */
export function poseMoved(previous, now, fraction, minCos) {
  if (!previous || !now) return true;
  // An eye at the earth's centre has no geographic height.
  const height = Math.max(1, Number.isFinite(now.height) ? now.height : 0);
  if (distance(now.position, previous.position) > height * fraction)
    return true;
  return dot(now.direction, previous.direction) < minCos;
}
/** Write `from` into `out` and return it. */
export function copyInto(from, out) {
  out.x = from.x;
  out.y = from.y;
  out.z = from.z;
  return out;
}
/** Linear interpolation from `a` (t = 0) to `b` (t = 1), written into `out`. */
export function lerpInto(a, b, t, out) {
  out.x = (1 - t) * a.x + t * b.x;
  out.y = (1 - t) * a.y + t * b.y;
  out.z = (1 - t) * a.z + t * b.z;
  return out;
}
/**
 * @param {{ readonly x: number, readonly y: number, readonly z: number }} a
 * @returns {{ x: number, y: number, z: number }}
 * @requires Math.abs(a.x) <= 1e100 && Math.abs(a.y) <= 1e100 && Math.abs(a.z) <= 1e100
 * @ensures a.x !== 0 || a.y !== 0 || a.z !== 0 || Number.isNaN(result.x)
 */
export function normalize(a) {
  const m = magnitude(a);
  return vec(a.x / m, a.y / m, a.z / m);
}

// As the default renderer converts: by a precomputed factor, so results are
// bit for bit its own.
export const RADIANS_PER_DEGREE = Math.PI / 180;
const DEGREES_PER_RADIAN = 180 / Math.PI;
/**
 * @param {number} degrees
 * @returns {number}
 * @ensures degrees !== 180 || result === Math.PI
 * @ensures !(-360 <= degrees && degrees <= 360) || (-2 * Math.PI <= result && result <= 2 * Math.PI)
 */
export function toRadians(degrees) {
  return degrees * RADIANS_PER_DEGREE;
}
/**
 * @param {number} radians
 * @returns {number}
 * @ensures radians !== Math.PI || result === 180
 * @ensures !(-Math.PI <= radians && radians <= Math.PI) || (-180 <= result && result <= 180)
 */
export function toDegrees(radians) {
  return radians * DEGREES_PER_RADIAN;
}
/** A point on the unit sphere, for comparing distances with one dot product. */
export function unitVector(lat, lon, out = { x: 0, y: 0, z: 0 }) {
  const phi = (lat * Math.PI) / 180;
  const lambda = (lon * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  out.x = cosPhi * Math.cos(lambda);
  out.y = cosPhi * Math.sin(lambda);
  out.z = Math.sin(phi);
  return out;
}
/**
 * @param {number} v
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 * @requires lo <= hi
 * @ensures Number.isNaN(v) || (lo <= result && result <= hi)
 * @ensures !(lo <= v && v <= hi) || result === v
 * @ensures !(v < lo) || result === lo
 * @ensures !(v > hi) || result === hi
 */
export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
/**
 * `a` to `b` by `t`, written as the default renderer writes it.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 * @requires Number.isFinite(a) && Number.isFinite(b)
 * @ensures t !== 0 || result === a
 * @ensures t !== 1 || result === b
 */
export const lerp = (a, b, t) => (1 - t) * a + t * b;
/**
 * Hermite ease of `x` between two edges, clamped to [0, 1].
 * @param {number} edge0
 * @param {number} edge1
 * @param {number} x
 * @returns {number}
 * @requires Number.isFinite(edge0) && Number.isFinite(edge1) && Number.isFinite(x)
 * @ensures !(x <= edge0 && edge0 < edge1) || result === 0
 */
export function smoothstep(edge0, edge1, x) {
  if (!(edge1 > edge0)) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
/**
 * Degrees in [0, 360).
 * @param {number} deg
 * @returns {number}
 * @requires Number.isFinite(deg)
 * @ensures 0 <= result && result < 360
 */
export function norm360(deg) {
  return ((deg % 360) + 360) % 360;
}
/**
 * Degrees in (-180, 180].
 * @param {number} deg
 * @returns {number}
 * @requires Number.isFinite(deg)
 * @ensures -180 < result && result <= 180
 */
export function norm180(deg) {
  const n = norm360(deg);
  return n > 180 ? n - 360 : n;
}
/**
 * Longitude in [-180, 180).
 * @param {number} lon
 * @returns {number}
 * @requires Number.isFinite(lon)
 * @ensures -180 <= result && result < 180
 */
export const wrapLongitude = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
/**
 * @param {number} v
 * @returns {number}
 * @requires !Number.isNaN(v)
 * @ensures 0 <= result
 * @ensures !(v >= 1) || result === 0
 */
export function acosClamped(v) {
  return Math.acos(clamp(v, -1, 1));
}
/**
 * @param {number} a
 * @param {number} b
 * @param {number} eps
 * @returns {boolean}
 * @ensures !(Number.isFinite(a) && a === b && eps >= 0) || result
 * @ensures !result || Math.abs(a - b) <= eps
 */
export const equalsEpsilon = (a, b, eps) => Math.abs(a - b) <= eps;

/**
 * An angle in [0, 2π).
 * @param {number} angle
 * @returns {number}
 * @requires Number.isFinite(angle)
 * @ensures 0 <= result && result <= 2 * Math.PI
 * @ensures !(0 <= angle && angle <= 2 * Math.PI) || result === angle
 */
export function zeroToTwoPi(angle) {
  if (angle >= 0 && angle <= TWO_PI) return angle;
  const mod = ((angle % TWO_PI) + TWO_PI) % TWO_PI;
  if (Math.abs(mod) < EPSILON14 && Math.abs(angle) > EPSILON14) return TWO_PI;
  return mod;
}

/**
 * An angle in [-π, π].
 * @param {number} angle
 * @returns {number}
 * @requires Number.isFinite(angle)
 * @ensures -Math.PI <= result && result <= Math.PI
 * @ensures !(-Math.PI <= angle && angle <= Math.PI) || result === angle
 */
export function negativePiToPi(angle) {
  if (angle >= -Math.PI && angle <= Math.PI) return angle;
  return zeroToTwoPi(angle + Math.PI) - Math.PI;
}

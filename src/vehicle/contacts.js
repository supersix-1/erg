// Where the skiff touches the sand, and the geometry of one spring contact.
// Pure functions of the vehicle's entry in tuning.js, so they can be unit tested.
//
// A "contact" is one hidden spring: it hangs from a mount point on the hull and
// reaches down toward the sand. The skiff has 6 per tread and 2 per ski. The sand
// is felt only through them (there is no terrain collider in the physics engine).
import { lerp } from '../core/math.js';

/**
 * Where one contact is mounted on the hull.
 * @typedef {object} ContactSpec
 * @property {'tread'|'ski'} kind
 * @property {'L'|'R'} side
 * @property {number} index  Position along the tread/ski, 0 = front.
 * @property {number} x      Hull-local position of the mount (+X right, +Y up, -Z forward).
 * @property {number} y
 * @property {number} z
 */

/**
 * Where a row of contacts sits: `x` metres each side of the centre line, from `frontZ`
 * to `rearZ` along the hull, `count` contacts spread evenly.
 * @typedef {{x: number, frontZ: number, rearZ: number, count: number}} LayoutRow
 */

/**
 * The full list of contacts: left tread, right tread, left ski, right ski, each from
 * front to back. Every mount sits on the underside of the hull; the spring reaches
 * down from there by its travel, so at full squeeze the foot is level with the hull's belly.
 *
 * @param {{size: {height: number}, tread: LayoutRow, ski: LayoutRow}} def  tuning.vehicles.skiff
 * @returns {ContactSpec[]}
 */
export function buildContactLayout(def) {
  const y = -def.size.height / 2;
  /** @type {ContactSpec[]} */
  const list = [];
  for (const kind of /** @type {const} */ (['tread', 'ski'])) {
    const row = def[kind];
    const count = Math.max(1, Math.round(row.count));
    for (const side of /** @type {const} */ (['L', 'R'])) {
      const x = side === 'L' ? -row.x : row.x; // +X is the vehicle's right
      for (let index = 0; index < count; index++) {
        const t = count === 1 ? 0.5 : index / (count - 1);
        list.push({ kind, side, index, x, y, z: lerp(row.frontZ, row.rearZ, t) });
      }
    }
  }
  return list;
}

/**
 * The 8 corners of the hull box (hull-local), used by the push-out springs.
 * @param {{size: {width: number, height: number, length: number}}} def
 * @returns {{x: number, y: number, z: number}[]}
 */
export function buildHullCorners(def) {
  const { width, height, length } = def.size;
  const corners = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) corners.push({ x: (sx * width) / 2, y: (sy * height) / 2, z: (sz * length) / 2 });
    }
  }
  return corners;
}

/** If the hull leans so far that its spring axis is nearly flat to the sand, stop trusting the geometry. */
export const MIN_AXIS_ALIGNMENT = 0.25;

/**
 * How far the sand is below a spring's mount, measured along the spring (the hull's
 * "down" direction) rather than straight down.
 *
 * Picture a ray from the mount along the spring, hitting the sand's surface. With the hull
 * lying flat on level sand this is just the height above the sand. If the hull is tilted
 * (or the sand slopes) the ray is longer or shorter than the straight-down distance.
 *
 * @param {number} heightAboveSand  Mount height minus sand height straight below it (metres).
 * @param {number} sandNormalY      Vertical part of the sand's unit normal (1 on level sand).
 * @param {number} axisAlignment    Dot product of the sand normal and the hull's up direction (1 = hull parallel to the sand).
 * @returns {number} Metres along the spring from the mount to the sand.
 */
export function springLength(heightAboveSand, sandNormalY, axisAlignment) {
  return (heightAboveSand * sandNormalY) / Math.max(axisAlignment, MIN_AXIS_ALIGNMENT);
}

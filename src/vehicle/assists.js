// Driving helpers: invisible nudges that keep the skiff fun to drive (air control,
// anti-flip, sand drag, downhill boost). Task V4 fills this in. For now it does
// nothing, but the vehicle already calls it once per physics tick, after the
// spring and grip forces for that tick have been added to the body.

/**
 * Everything a helper may need. The vehicle builds this object once and reuses it
 * every tick (so no new objects are made while driving).
 * @typedef {object} AssistContext
 * @property {import('../types.js').Game} game
 * @property {import('@dimforge/rapier3d-compat').RigidBody} body  Add forces or torques to this. The vehicle has already reset them for this tick.
 * @property {import('../types.js').VehicleState} state  Fresh this tick (speed, grounded, airTime, contacts).
 * @property {import('../types.js').InputState} input
 * @property {object} def  The vehicle's entry in tuning.vehicles (read live).
 * @property {import('three').Vector3} forward  Hull forward direction in the world (unit length).
 * @property {import('three').Vector3} up       Hull up direction in the world.
 * @property {import('three').Vector3} right    Hull right direction in the world.
 * @property {number} h  Length of this tick in seconds.
 */

/** @param {AssistContext} _ctx */
export function applyAssists(_ctx) {
  // Nothing yet (task V4).
}

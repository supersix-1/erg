// Advances the Rapier physics world by one tick. It runs BEFORE the vehicle in
// src/systems.js: each tick the world moves first (using the forces the vehicle
// asked for last tick), then the vehicle reads the result and asks for new forces.

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createPhysicsStep(game) {
  return {
    name: 'physics',
    fixedUpdate(h) {
      game.physics.world.timestep = h;
      game.physics.world.step();
    },
  };
}

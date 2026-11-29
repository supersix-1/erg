// Test hooks. Puts a small object on the page as window.__erg so automated tests
// (scripts/smoke.mjs) can look inside the running game and fast-forward time.
// It has no effect on normal play.
import { Vector3 } from 'three/webgpu';

const RAD2DEG = 180 / Math.PI;
const scratchUp = new Vector3();
const scratchForward = new Vector3();

/** @param {import('../types.js').Game} game */
export function installTestHooks(game) {
  window.__erg = {
    ready: true,
    game,
    /** Run the game forward by `seconds` of game time without waiting for real time. */
    advance(seconds) {
      const steps = Math.round(seconds * 60);
      for (let i = 0; i < steps; i++) game.tick(1 / 60, { render: false });
    },
    /**
     * Test helper (task V3): drop the vehicle from `height` metres above where it would rest, level, facing the
     * way it already faces and moving forward at 15 m/s. The landing then plays out as the game runs.
     * It is the "vehicle:place" request with a lift, so it also forgets any earlier motion or spin.
     */
    drop(height) {
      game.events.emit('vehicle:place', { lift: height, speed: 15 });
    },
    /**
     * Look at the vehicle from a fixed offset in metres, e.g. view(8, 2, 0) is from its
     * right side and view(0, 30, 0.01) is from above. view() with no numbers goes back to normal.
     */
    view(dx, dy, dz) {
      game.debugView = dx === undefined ? null : new Vector3(dx, dy, dz);
    },
    /** A plain summary of the game's state that tests can read. */
    snapshot() {
      const v = game.vehicle;
      return {
        backend: game.backend,
        quality: game.quality.name,
        paused: game.paused,
        elapsed: game.time.elapsed,
        fps: game.stats?.fps ?? 0,
        vehicle: v && {
          position: v.position.toArray(),
          speed: v.speed,
          grounded: v.grounded,
          groundHeight: game.terrain.heightAt(v.position.x, v.position.z),
          up: scratchUp.set(0, 1, 0).applyQuaternion(v.quaternion).toArray(), // the hull's up direction
          // Compass heading of the nose in degrees: 0 = facing -Z, 90 = facing +X (turning right makes it grow).
          headingDeg: (Math.atan2(scratchForward.set(0, 0, -1).applyQuaternion(v.quaternion).x, -scratchForward.z) * RAD2DEG + 360) % 360,
          groundedContacts: v.contacts.filter((c) => c.grounded).length,
          angularSpeed: v.angularVelocity.length(), // radians per second
        },
        camera: game.camera.position.toArray(),
        terrain: game.terrainStats && {
          cells: game.terrainStats.cells,
          vertices: game.terrainStats.vertices,
          maxBuildMs: game.terrainStats.maxBuildMs,
          pending: game.terrainStats.pending,
        },
      };
    },
  };
}

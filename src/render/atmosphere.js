// Distance haze: far dunes fade into a warm dusty colour, in layers, toward the horizon.
// This is the simple built-in fog. Task T3 owns making it look right.
import * as THREE from 'three/webgpu';

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createAtmosphere(game) {
  const t = game.tuning.atmosphere;
  const fog = new THREE.Fog(t.hazeColor, t.hazeStart, t.hazeEnd);
  game.scene.fog = fog;

  game.events.on('tuning:changed', () => {
    fog.color.set(t.hazeColor);
    fog.near = t.hazeStart;
    fog.far = t.hazeEnd;
  });

  return { name: 'atmosphere' };
}

// The look of the sand surface. A "material" tells the renderer how a surface
// responds to light. This is the plain starting version; task T3 adds colour
// variation, and task R1 adds ripples and sparkle.
import * as THREE from 'three/webgpu';

/** @param {import('../types.js').Game} game */
export function createSandMaterial(game) {
  const material = new THREE.MeshStandardNodeMaterial({
    color: game.tuning.sand.color,
    roughness: 0.95,
    metalness: 0,
  });
  game.events.on('tuning:changed', () => material.color.set(game.tuning.sand.color));
  return material;
}

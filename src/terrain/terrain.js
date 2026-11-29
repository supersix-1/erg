// Builds the sand you see, and publishes game.terrain (the height queries).
//
// PLACEHOLDER MESH: one big square of sand that re-centres on the vehicle every
// 64 m. Task T2 replaces it with endless chunks that get less detailed with distance.
import * as THREE from 'three/webgpu';
import { createHeightfield } from './heightfield.js';
import { createSandMaterial } from './sandMaterial.js';

const SIZE = 1920; // metres across
const SEGMENTS = 320; // grid squares per side (6 m each)
const SNAP = 64; // re-centre when the vehicle has moved this far

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createTerrain(game) {
  const seed = Number(game.params.get('seed') ?? game.tuning.world.seed);
  const terrain = createHeightfield(seed, game.tuning.terrain, { flat: game.params.get('flat') === '1' });
  game.terrain = terrain;

  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2); // lay the plane flat: Y is up
  const mesh = new THREE.Mesh(geometry, createSandMaterial(game));
  mesh.name = 'terrain-placeholder';
  mesh.frustumCulled = false;
  game.scene.add(mesh);

  const flat = geometry.attributes.position.array.slice(); // untouched grid, to rebuild from
  const normal = new THREE.Vector3();
  let centreX = NaN;
  let centreZ = NaN;

  function rebuild(cx, cz) {
    centreX = cx;
    centreZ = cz;
    const pos = geometry.attributes.position;
    const nor = geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = flat[i * 3] + cx;
      const z = flat[i * 3 + 2] + cz;
      pos.setXYZ(i, x, terrain.heightAt(x, z), z);
      terrain.normalAt(x, z, normal);
      nor.setXYZ(i, normal.x, normal.y, normal.z);
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }
  rebuild(0, 0);
  game.events.on('tuning:changed', ({ path }) => {
    if (path.startsWith('terrain.')) rebuild(centreX, centreZ);
  });

  return {
    name: 'terrain',
    update() {
      const p = game.vehicle ? game.vehicle.position : game.camera.position;
      const cx = Math.round(p.x / SNAP) * SNAP;
      const cz = Math.round(p.z / SNAP) * SNAP;
      if (cx !== centreX || cz !== centreZ) rebuild(cx, cz);
    },
    dispose() {
      geometry.dispose();
    },
  };
}

// Builds the sand you see, and publishes game.terrain (the height queries).
//
// The sand is endless. It is made of square pieces ("cells") laid out on a fixed grid around the
// vehicle: small, detailed squares close by and big, coarse ones far away. Every cell is a mesh
// (a 3D shape made of triangles) with the same number of corner points, so a big square is
// automatically less detailed. As the vehicle drives, this file builds the new squares that come
// into range and recycles the ones left behind, spending only a few milliseconds per frame on it.
// Which squares to show and the hole-free swapping rules live in chunks.js (pure, unit tested).
import * as THREE from 'three/webgpu';
import { createHeightfield } from './heightfield.js';
import { createSandMaterial } from './sandMaterial.js';
import {
  buildCellData,
  buildCellIndex,
  cellVertexCount,
  createCellTracker,
  selectCellsInto,
} from './chunks.js';

const RESELECT_DISTANCE = 0.5; // metres the vehicle must move before the squares are re-chosen
const MAX_SPARE_SLOTS = 48; // recycled meshes kept ready; more than this are freed from graphics memory
const PREPARED_SLOTS = 32; // meshes made at loading time so the first few squares of driving need no new ones
const BACKLOG = 24; // this many squares waiting counts as "many": build at the full budget
const MAX_VERTS = 128; // keeps every square's vertex numbers inside what a 16-bit index can name

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createTerrain(game) {
  const seed = Number(game.params.get('seed') ?? game.tuning.world.seed);
  const terrain = createHeightfield(seed, game.tuning.terrain, { flat: game.params.get('flat') === '1' });
  game.terrain = terrain;

  const material = createSandMaterial(game);
  const root = new THREE.Group();
  root.name = 'terrain';
  game.scene.add(root);

  /** What the test hooks and the FPS-style debug tools read. Updated in place. */
  const stats = { cells: 0, vertices: 0, maxBuildMs: 0, buildMs: 0, built: 0, pending: 0 };
  game.terrainStats = stats;

  const tracker = createCellTracker();
  const selected = []; // the chosen cells; reused every time so choosing creates no garbage
  /** @type {Slot[]} */
  const spare = []; // meshes nobody is using right now, ready to be filled with a new square
  let verts = 0; // points per side of every square right now
  let sharedIndex = new Uint16Array(0); // the triangle list is identical for every square
  let heights = new Float32Array(0); // scratch space for buildCellData
  let lastX = NaN;
  let lastZ = NaN;
  let reselect = true; // the squares must be chosen again (the vehicle moved, or a slider changed)
  let busy = true; // there is still building or swapping to do
  let costEstimate = 0.5; // how long one square tends to take to build, in ms

  /**
   * One recycled mesh: its geometry's buffers are refilled for each new square it shows.
   * @typedef {object} Slot
   * @property {THREE.Mesh} mesh
   * @property {THREE.BufferGeometry} geometry
   * @property {THREE.BufferAttribute} position
   * @property {THREE.BufferAttribute} normal
   * @property {import('./chunks.js').CellData} data  The arrays the attributes wrap.
   * @property {number} vertexCount
   */

  function currentVerts() {
    return Math.min(Math.max(Math.round(game.tuning.terrain.cellVerts), 2), MAX_VERTS);
  }

  /** @returns {Slot} */
  function createSlot() {
    const count = cellVertexCount(verts);
    const data = {
      position: new Float32Array(count * 3),
      normal: new Float32Array(count * 3),
      index: sharedIndex, // buildCellData sees the right length and leaves it alone
      heights,
      minY: 0,
      maxY: 0,
      skirtDepth: 0,
    };
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(data.position, 3);
    const normal = new THREE.BufferAttribute(data.normal, 3);
    position.setUsage(THREE.DynamicDrawUsage); // these buffers are rewritten whenever the mesh is recycled
    normal.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    // Each geometry gets its own index attribute (sharing the numbers, not the buffer), so freeing
    // one geometry from graphics memory can never pull the triangle list out from under another.
    geometry.setIndex(new THREE.BufferAttribute(sharedIndex, 1));
    geometry.boundingSphere = new THREE.Sphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'terrain-cell';
    mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false; // it only moves when recycled, and we update the matrix then
    mesh.userData = { x: 0, z: 0, size: 0, level: 0 }; // so tests can see which square this is
    root.add(mesh);
    return { mesh, geometry, position, normal, data, vertexCount: count };
  }

  function freeSlot(slot) {
    root.remove(slot.mesh);
    slot.geometry.dispose();
  }

  /** Fill a recycled mesh with the sand of one square. */
  function fillSlot(slot, cell) {
    const t = game.tuning.terrain;
    const data = buildCellData(terrain.heightAt, cell, verts, { skirtDepth: cell.size * t.skirtDepth, out: slot.data });
    slot.position.needsUpdate = true; // tells the renderer to send the new numbers to the graphics card
    slot.normal.needsUpdate = true;
    // The mesh sits at the square's corner and its points are measured from there, which keeps the
    // numbers small and precise however far from the origin the square is.
    slot.mesh.position.set(cell.x, 0, cell.z);
    slot.mesh.updateMatrix();
    // A ball that holds the whole square, skirt included, so squares outside the view are skipped.
    const half = cell.size / 2;
    const lowest = data.minY - data.skirtDepth;
    const halfHeight = (data.maxY - lowest) / 2;
    slot.geometry.boundingSphere.center.set(half, (data.maxY + lowest) / 2, half);
    slot.geometry.boundingSphere.radius = Math.sqrt(2 * half * half + halfHeight * halfHeight);
    const u = slot.mesh.userData;
    u.x = cell.x;
    u.z = cell.z;
    u.size = cell.size;
    u.level = cell.level;
  }

  function show(entry) {
    const slot = entry.payload;
    slot.mesh.visible = true;
    stats.cells++;
    stats.vertices += slot.vertexCount;
  }

  function release(entry) {
    const slot = entry.payload;
    if (entry.shown) {
      stats.cells--;
      stats.vertices -= slot.vertexCount;
    }
    slot.mesh.visible = false;
    if (slot.vertexCount === cellVertexCount(verts) && spare.length < MAX_SPARE_SLOTS) spare.push(slot);
    else freeSlot(slot);
  }

  /** Choose the squares for the vehicle's position and hand them to the tracker. */
  function choose(x, z) {
    const t = game.tuning.terrain;
    const count = selectCellsInto(x, z, t, selected);
    tracker.setDesired(selected, count);
    lastX = x;
    lastZ = z;
    reselect = false;
  }

  /** Build the next wanted square. */
  function buildNext(work) {
    const slot = work.entry ? work.entry.payload : (spare.pop() ?? createSlot());
    fillSlot(slot, work.cell);
    tracker.markBuilt(work.cell, slot);
  }

  /** Throw everything away and build the whole view at once (start of the game, or the grid shape changed). */
  function rebuildAll(x, z) {
    tracker.clear(release);
    for (const slot of spare) freeSlot(slot);
    spare.length = 0;
    stats.cells = 0;
    stats.vertices = 0;
    verts = currentVerts();
    sharedIndex = buildCellIndex(verts);
    heights = new Float32Array((verts + 2) * (verts + 2));
    choose(x, z);
    for (let work = tracker.nextToBuild(x, z); work; work = tracker.nextToBuild(x, z)) buildNext(work);
    tracker.resolve(show, release);
    for (let i = 0; i < PREPARED_SLOTS; i++) spare.push(createSlot());
    busy = false;
  }

  function focus() {
    return game.vehicle ? game.vehicle.position : game.camera.position;
  }

  // The loading screen is the one moment where building everything at once is fine.
  rebuildAll(focus().x, focus().z);

  game.events.on('tuning:changed', ({ path }) => {
    if (!path.startsWith('terrain.')) return;
    const name = path.slice('terrain.'.length);
    if (name === 'splitFactor' || name === 'minCell' || name === 'viewDistance') {
      reselect = true; // a different set of squares is wanted
    } else if (name !== 'buildBudgetMs' && name !== 'cellVerts') {
      // The dune shape (or skirt depth) changed, so every square's heights are out of date.
      // They are rebuilt in place, nearest first, a few per frame.
      tracker.invalidate();
    }
    busy = true;
  });

  return {
    name: 'terrain',
    update() {
      const p = focus();
      if (currentVerts() !== verts) {
        rebuildAll(p.x, p.z);
        return;
      }
      const dx = p.x - lastX;
      const dz = p.z - lastZ;
      if (reselect || dx * dx + dz * dz >= RESELECT_DISTANCE * RESELECT_DISTANCE) {
        choose(p.x, p.z);
        busy = true;
      }
      if (!busy) {
        stats.buildMs = 0;
        stats.built = 0;
        return;
      }

      // Build the nearest wanted squares until the time budget for this frame is used up. A few
      // squares waiting (the normal case while driving) get the small "calm" budget, so the work
      // is spread over several frames; a big backlog (after a jump, say) gets the full budget.
      const tune = game.tuning.terrain;
      let budget = tune.buildBudgetMs;
      const start = performance.now();
      let now = start;
      let builtThisFrame = 0;
      let stoppedEarly = false;
      for (let work = tracker.nextToBuild(p.x, p.z); work; work = tracker.nextToBuild(p.x, p.z)) {
        if (builtThisFrame === 0) budget = work.waiting > BACKLOG ? tune.buildBudgetMs : Math.min(tune.calmBuildMs, tune.buildBudgetMs);
        // Do not start a square that would probably push the frame past the budget. One square
        // per frame is always allowed, so building cannot get stuck.
        if (builtThisFrame > 0 && now - start + costEstimate * 1.5 > budget) {
          stoppedEarly = true;
          break;
        }
        const before = now;
        buildNext(work);
        now = performance.now();
        const took = now - before;
        costEstimate += (took - costEstimate) * 0.2; // a running average, so one slow build does not throttle building for long
        builtThisFrame++;
      }
      stats.buildMs = now - start;
      stats.built = builtThisFrame;
      if (stats.buildMs > stats.maxBuildMs) stats.maxBuildMs = stats.buildMs;

      tracker.resolve(show, release);
      stats.pending = tracker.pending;
      busy = stoppedEarly || tracker.pending > 0;
    },
    dispose() {
      tracker.clear(release);
      for (const slot of spare) freeSlot(slot);
      spare.length = 0;
      game.scene.remove(root);
      material.dispose();
    },
  };
}

// What the skiff looks like, and how its moving parts follow the suspension.
// PLACEHOLDER SHAPES: plain boxes and cylinders (a hull slab, a cab, a cargo box, a flat
// block over each tread, four road wheels per tread, two skis on arms) so there is
// something to look at and the suspension can be seen working. Milestone M10 (tasks V5
// to V7) swaps in the detailed model.
//
// What moves (task V2):
//  - Road wheels. The physics keeps 6 hidden spring "contacts" per tread, more than the
//    4 wheels you see. Each wheel hangs between the nearest two contacts, so it rides up
//    and down with the sand under it, independently of its neighbours.
//  - Ski arms and skis. The arm stretches and shortens with the ski's two springs, the ski
//    tilts to lie flat on the sand between them, and it turns with the steering.
// The hull itself is moved by the vehicle system (it follows the physics body); nothing
// here ever pushes back on the physics. This file only READS the vehicle's state.
//
// Local axes: -Z is forward, +X is right, +Y is up. The origin is the hull centre.
//
// Every size is read from the vehicle's entry in src/tuning.js at the moment of use (each
// frame), so the sliders in the debug panel change the model live. To make that cheap the
// shapes are all built once as size-1 boxes and cylinders and then scaled each frame.
import * as THREE from 'three/webgpu';
import { clamp, damp, DEG2RAD, lerp } from '../core/math.js';

/** Visible road wheels per tread (the physics has more contacts than this, on purpose). */
export const WHEELS_PER_SIDE = 4;

const SIDES = [-1, 1]; // left (-X), then right (+X): the same order as the contacts' 'L' and 'R'
const MIN_TRAVEL = 0.01; // metres: the same floor the physics uses, so a slider at zero cannot divide by zero
const Z_AXIS = new THREE.Vector3(0, 0, 1);

/**
 * Where a point partway along a row of contacts is squeezed to: the compression of the two
 * contacts either side of it, blended. Row index 0 is the front.
 * @param {{compression: number}[]} row  One tread's (or one ski's) contacts, front to back.
 * @param {number} t  0 = the front contact, 1 = the back contact.
 * @returns {number} 0 = fully extended .. 1 = fully compressed (0 if the row is empty).
 */
export function rowCompression(row, t) {
  const n = row.length;
  if (n === 0) return 0;
  if (n === 1) return row[0].compression;
  const p = clamp(t, 0, 1) * (n - 1);
  const i = Math.min(Math.floor(p), n - 2);
  return lerp(row[i].compression, row[i + 1].compression, p - i);
}

/**
 * How far the sand is below the hull's belly, along the spring, for a given squeeze.
 * A spring that is not touching the sand reports 0 squeeze and so hangs at full travel.
 * @param {number} compression  0..1
 * @param {number} travel       Metres of spring travel.
 * @returns {number} Metres below the belly (0 = squeezed flat, `travel` = fully stretched out).
 */
export function dropBelowBelly(compression, travel) {
  return Math.max(travel, MIN_TRAVEL) * (1 - clamp(compression, 0, 1));
}

/**
 * Pitch of a ski so it lies on the sand between its two springs.
 * @param {number} frontDrop  Metres the front foot is below the belly.
 * @param {number} rearDrop   Metres the rear foot is below the belly.
 * @param {number} spacing    Metres between the two contacts along the hull.
 * @param {number} maxPitch   Radians: never tilt further than this (a ski hanging by one spring must not stand on end).
 * @returns {number} Radians, positive = nose up.
 */
export function skiPitchFor(frontDrop, rearDrop, spacing, maxPitch) {
  if (!(spacing > 0.01)) return 0;
  return clamp(Math.atan2(rearDrop - frontDrop, spacing), -maxPitch, maxPitch);
}

/**
 * @param {typeof import('../tuning.js').tuning.vehicles.skiff} def  One entry of tuning.vehicles (read live, every frame)
 * @returns {{object: THREE.Group, update: (state: import('../types.js').VehicleState, dt: number) => void}}
 *   `object` is the model's root (the vehicle system positions it). `update` is called
 *   once per drawn frame to animate the moving parts from the vehicle's state. If the state
 *   carries `skiAngle` (radians the skis are turned, positive = to the right) the skis turn by it.
 */
export function createSkiffVisual(def) {
  const group = new THREE.Group();
  group.name = 'skiff';

  const paint = new THREE.MeshStandardNodeMaterial({ color: '#cbb89a', roughness: 0.8 }); // bone
  const ochre = new THREE.MeshStandardNodeMaterial({ color: '#a9794a', roughness: 0.85 });
  const dark = new THREE.MeshStandardNodeMaterial({ color: '#3a3532', roughness: 0.9 }); // dusty charcoal
  const rubber = new THREE.MeshStandardNodeMaterial({ color: '#23201e', roughness: 0.95 });
  const steel = new THREE.MeshStandardNodeMaterial({ color: '#9a9085', roughness: 0.6, metalness: 0.3 });
  const housing = new THREE.MeshStandardNodeMaterial({ color: '#6b6258', roughness: 0.85 }); // the tread blocks: lighter than the wheels so both can be told apart

  // One box and one cylinder of size 1, shared by every part and scaled each frame.
  const boxShape = new THREE.BoxGeometry(1, 1, 1);
  // A wheel lies on its side: its axle runs along X (the default cylinder stands up along Y).
  const wheelShape = new THREE.CylinderGeometry(1, 1, 1, 24);
  wheelShape.rotateZ(Math.PI / 2);

  /** Every part casts a shadow (the sun shadows arrive with task R2). */
  const add = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };

  const hull = add('hull', boxShape, paint);
  const cab = add('cab', boxShape, ochre);
  const cargo = add('cargo', boxShape, dark);

  /** All the parts that belong to one side of the skiff. */
  const sides = SIDES.map((sign) => {
    const key = sign < 0 ? 'L' : 'R';
    return {
      sign,
      key,
      block: add(`tread-${key}`, boxShape, housing),
      wheels: Array.from({ length: WHEELS_PER_SIDE }, (_, j) => add(`wheel-${key}${j}`, wheelShape, rubber)),
      hubs: Array.from({ length: WHEELS_PER_SIDE }, (_, j) => add(`hub-${key}${j}`, wheelShape, steel)),
      posts: Array.from({ length: WHEELS_PER_SIDE }, (_, j) => add(`post-${key}${j}`, boxShape, steel)),
      arm: add(`skiarm-${key}`, boxShape, steel),
      ski: add(`ski-${key}`, boxShape, dark),
      // Smoothed values (see "Smoothing" in update): where each wheel is, and the ski's two feet and turn.
      wheelDrop: new Array(WHEELS_PER_SIDE).fill(0),
      skiFrontDrop: 0,
      skiRearDrop: 0,
      skiYaw: 0,
    };
  });
  // The ski needs Y (turning with the steering) applied after X (tilting along the sand).
  for (const side of sides) side.ski.rotation.order = 'YXZ';

  // ---- Reused every frame, so animating allocates nothing ----------------------------
  /** The contacts sorted into rows, front to back: rows[kind][side][index]. */
  const rows = { tread: { L: [], R: [] }, ski: { L: [], R: [] } };
  const armStart = new THREE.Vector3(); // where the arm joins the hull
  const armDir = new THREE.Vector3(); // from there to the ski
  let primed = false; // false until the first update, which jumps straight to where things are

  /** Sort the state's flat contact list into rows (no allocation). */
  function sortContacts(contacts) {
    rows.tread.L.length = rows.tread.R.length = rows.ski.L.length = rows.ski.R.length = 0;
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i];
      rows[c.kind][c.side][c.index] = c;
    }
  }

  /** Smoothing: the physics runs at 60 ticks a second but drawing may be faster or slower, so
   *  visual-only motion eases toward the physics value (frame-rate independent, see damp()). */
  const ease = (current, target, rate, dt) => (primed ? damp(current, target, rate, dt) : target);

  /** The parts that do not move: hull slab, cab and cargo box. Sized from the hull box in the definition. */
  function layoutBody(v, hullWidth) {
    const { height, length } = def.size;
    const slabHeight = height * v.hullShare;
    const slabTop = -height / 2 + slabHeight;
    // The cab and cargo box rise from the slab's top up to the top of the hull box, so the
    // visible roof is where the physics thinks the roof is (it matters when it lies upside down).
    const roof = Math.max(height / 2 - slabTop, 0.01);
    hull.position.set(0, -height / 2 + slabHeight / 2, 0);
    hull.scale.set(hullWidth, slabHeight, length);
    cab.position.set(0, slabTop + roof / 2, length * v.cabZ);
    cab.scale.set(hullWidth * 0.8, roof, length * v.cabLength);
    cargo.position.set(0, slabTop + (roof * 0.85) / 2, length * v.cargoZ);
    cargo.scale.set(hullWidth * 0.6, roof * 0.85, length * v.cargoLength);
  }

  /** One side's tread block, road wheels and wheel posts. */
  function layoutTread(side, v, dt) {
    const { height } = def.size;
    const tread = def.tread;
    const row = rows.tread[side.key];
    const x = side.sign * tread.x;
    const radius = v.wheelRadius;
    const belly = -height / 2;

    // The flat block the wheels hang from and rise into, a little longer than the wheels.
    const blockBottom = v.treadBlockY - v.treadBlockHeight / 2;
    const frontZ = tread.frontZ;
    const rearZ = tread.rearZ;
    side.block.position.set(x, v.treadBlockY, (frontZ + rearZ) / 2);
    side.block.scale.set(v.treadBlockWidth, v.treadBlockHeight, Math.abs(rearZ - frontZ) + 2 * (radius + v.treadBlockMargin));

    for (let j = 0; j < WHEELS_PER_SIDE; j++) {
      const t = j / (WHEELS_PER_SIDE - 1);
      // Where the wheel's lowest point is: on the sand, between the two nearest contacts.
      const target = dropBelowBelly(rowCompression(row, t), tread.travel);
      const drop = (side.wheelDrop[j] = ease(side.wheelDrop[j], target, v.wheelSmoothing, dt));
      const wheelY = belly - drop + radius; // the wheel's centre is one radius above its lowest point
      const wheel = side.wheels[j];
      wheel.position.set(x, wheelY, lerp(frontZ, rearZ, t));
      wheel.scale.set(v.wheelWidth, radius, radius);
      // A lighter hub on the wheel, so you can see where each wheel is.
      const hub = side.hubs[j];
      hub.position.copy(wheel.position);
      hub.scale.set(v.wheelWidth + 0.04, radius * 0.45, radius * 0.45);

      // A post from the block down to the axle, so a wheel that has dropped away is still joined to the skiff.
      const post = side.posts[j];
      const postLength = blockBottom - wheelY;
      post.visible = postLength > 0.01;
      if (post.visible) {
        post.position.set(x, wheelY + postLength / 2, wheel.position.z);
        post.scale.set(v.postWidth, postLength, v.postWidth);
      }
    }
  }

  /** One side's ski and its arm. `steer` is the ski's turn in radians (positive = to the right). */
  function layoutSki(side, v, steer, dt) {
    const { height, length } = def.size;
    const ski = def.ski;
    const row = rows.ski[side.key];
    const belly = -height / 2;
    const front = row.length > 0 ? row[0] : null;
    const rear = row.length > 0 ? row[row.length - 1] : null;
    side.skiFrontDrop = ease(side.skiFrontDrop, dropBelowBelly(front ? front.compression : 0, ski.travel), v.skiSmoothing, dt);
    side.skiRearDrop = ease(side.skiRearDrop, dropBelowBelly(rear ? rear.compression : 0, ski.travel), v.skiSmoothing, dt);
    // Steering turns the skis to the right for positive input, which is a negative turn about +Y (up).
    side.skiYaw = ease(side.skiYaw, -steer, v.skiSmoothing, dt);

    const pitch = skiPitchFor(side.skiFrontDrop, side.skiRearDrop, Math.abs(ski.rearZ - ski.frontZ), v.skiMaxPitchDeg * DEG2RAD);
    // The ski's underside runs through the two feet; its middle sits half a thickness along the ski's own "up".
    const half = v.skiThickness / 2;
    const drop = (side.skiFrontDrop + side.skiRearDrop) / 2;
    const x = side.sign * ski.x;
    const y = belly - drop + Math.cos(pitch) * half;
    const z = (ski.frontZ + ski.rearZ) / 2 + Math.sin(pitch) * half;
    side.ski.position.set(x, y, z);
    side.ski.rotation.set(pitch, side.skiYaw, 0);
    side.ski.scale.set(v.skiWidth, v.skiThickness, v.skiLength);

    // The arm runs from the hull, further back and further in, down to the middle of the ski: it
    // slants forward and out like an insect's foreleg, and gets longer or shorter as the ski drops or rises.
    armStart.set(side.sign * ski.x * v.skiArmInset, belly + v.skiArmHeight, -length / 2 + v.skiArmBack);
    armDir.set(x, y, z).sub(armStart);
    const armLength = armDir.length();
    side.arm.position.copy(armStart).addScaledVector(armDir, 0.5);
    side.arm.quaternion.setFromUnitVectors(Z_AXIS, armDir.divideScalar(armLength > 1e-6 ? armLength : 1));
    side.arm.scale.set(v.skiArmThickness, v.skiArmThickness, armLength);
  }

  return {
    object: group,
    update(state, dt) {
      const v = def.visual;
      sortContacts(state.contacts);
      const steer = Number.isFinite(/** @type {any} */ (state).skiAngle) ? /** @type {any} */ (state).skiAngle : 0;
      // The hull slab is as wide as the gap between the two tread blocks.
      const hullWidth = Math.max(2 * (def.tread.x - v.treadBlockWidth / 2), 0.1);
      layoutBody(v, hullWidth);
      for (let i = 0; i < sides.length; i++) {
        layoutTread(sides[i], v, dt);
        layoutSki(sides[i], v, steer, dt);
      }
      primed = true;
    },
  };
}

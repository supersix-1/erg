// The vehicle. Publishes game.vehicle (see VehicleState in src/types.js), which the
// camera, spray and track systems read.
//
// How it works: the skiff is ONE heavy rigid body in Rapier (the physics engine).
// There is no terrain collider. Instead, every physics tick we look at each hidden
// contact (6 along each tread, 2 on each ski), ask the terrain how high the sand is
// under it, and from that work out how far its spring is squeezed. The spring pushes
// the hull up, and the sand grips sideways and lengthwise. All those forces are added
// to the body, and Rapier moves it. The model of the skiff just follows the body.
//
// Order inside one tick (see src/systems.js): Rapier steps first, using the forces we
// asked for last tick, then this file reads the new position and asks for the next
// forces. Rapier keeps forces until told otherwise, so we clear them first every tick.
import * as THREE from 'three/webgpu';
import { DEG2RAD } from '../core/math.js';
import { applyAssists } from './assists.js';
import { buildContactLayout, buildHullCorners, springLength } from './contacts.js';
import { createSkiffVisual } from './skiffVisual.js';
import { springForce } from './suspension.js';
import {
  engineForce,
  gripForce,
  gripGain,
  groundSlip,
  idleBrake,
  pedals,
  rollingDrag,
  skiAngle,
  stepTrack,
  treadCommand,
} from './traction.js';

/** A hard landing is only announced if the vehicle was in the air at least this long (seconds). */
const MIN_AIR_TIME_FOR_LANDING = 0.15;
/** When placing the vehicle, springs start squeezed by this fraction of their travel, so it settles quickly. */
const PLACE_PRELOAD = 0.2;

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createVehicle(game) {
  const id = 'skiff';
  const def = game.tuning.vehicles[id]; // live: the debug-panel sliders edit this object
  const { RAPIER, world } = game.physics;
  const terrain = game.terrain;

  const visual = createSkiffVisual(def);
  const object = visual.object;
  game.scene.add(object);

  // A "dynamic" body is moved by forces. We give it no colliders, so the only things
  // that push on it are gravity and the forces we add. Mass, centre of mass and
  // rotational inertia are all set by hand from tuning.js.
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false));
  const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
  const comLocal = { x: 0, y: 0, z: 0 };
  const inertia = { x: 0, y: 0, z: 0 };
  function applyMassProperties() {
    comLocal.y = def.comY;
    comLocal.z = def.comZ;
    inertia.x = def.inertiaPitch; // turning about the sideways axis = nose up/down
    inertia.y = def.inertiaYaw;
    inertia.z = def.inertiaRoll; // turning about the forward axis = leaning
    // (Kept above zero: a slider dragged all the way down must not make a weightless body.)
    inertia.x = Math.max(inertia.x, 1);
    inertia.y = Math.max(inertia.y, 1);
    inertia.z = Math.max(inertia.z, 1);
    body.setAdditionalMassProperties(Math.max(def.mass, 1), comLocal, inertia, NO_ROTATION, true);
  }
  applyMassProperties();

  // ---- Contacts -------------------------------------------------------------------
  let layout = buildContactLayout(def);
  let corners = buildHullCorners(def);
  let wheelbase = 1; // metres from the skis to the middle of the treads (steering geometry)
  /** @type {import('../types.js').VehicleContact[]} */
  const contacts = [];
  function rebuildLayout() {
    layout = buildContactLayout(def);
    corners = buildHullCorners(def);
    wheelbase = Math.abs((def.tread.frontZ + def.tread.rearZ) / 2 - (def.ski.frontZ + def.ski.rearZ) / 2);
    contacts.length = 0;
    for (const spec of layout) {
      contacts.push({
        kind: spec.kind,
        side: spec.side,
        index: spec.index,
        point: new THREE.Vector3(),
        grounded: false,
        compression: 0,
        load: 0,
        slipSide: 0,
        slipLong: 0,
      });
    }
  }
  rebuildLayout();
  const stopListening = [];
  stopListening.push(
    game.events.on('tuning:changed', ({ path }) => {
      if (!path.startsWith(`vehicles.${id}.`)) return;
      applyMassProperties();
      rebuildLayout();
    }),
  );

  /** @type {import('../types.js').VehicleState} */
  const state = {
    id,
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    speed: 0,
    grounded: false,
    airTime: 0,
    contacts,
    object,
  };
  game.vehicle = state;

  // ---- Scratch values, reused every tick so driving allocates nothing ---------------
  // Two snapshots (previous tick and current tick) so drawing can blend between them.
  const prevPos = new THREE.Vector3();
  const currPos = new THREE.Vector3();
  const prevQuat = new THREE.Quaternion();
  const currQuat = new THREE.Quaternion();
  const rawVec = { x: 0, y: 0, z: 0 };
  const rawRot = { x: 0, y: 0, z: 0, w: 1 };
  const linvel = new THREE.Vector3();
  const angvel = new THREE.Vector3();
  const forward = new THREE.Vector3(); // hull directions in the world
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const com = new THREE.Vector3(); // centre of mass in the world
  const mount = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const arm = new THREE.Vector3();
  const pointVel = new THREE.Vector3();
  const rolling = new THREE.Vector3();
  const across = new THREE.Vector3();
  const force = new THREE.Vector3();
  const slip = { long: 0, side: 0 };
  const grip = { long: 0, side: 0 };
  const pedal = { drive: 0, brake: 0 };
  const hullSpring = { stiffness: 0, compressionDamping: 0, reboundDamping: 0, maxForce: 0 };
  const hullGrip = { muLong: 0, muSide: 0, gripStiffness: 0, speedSoftening: 0 };
  // Each tread's belt: how fast its surface moves (m/s, forward positive). Index 0 = left, 1 = right.
  const track = [0, 0];
  const sideLoad = [0, 0]; // newtons pressing down through each tread (this tick's total, filled while looping)
  const prevSideLoad = [0, 0]; // ...and last tick's, which is what rolling resistance uses
  const sideGround = [0, 0]; // lengthwise force the sand puts on the vehicle through each tread
  const sideTouching = [0, 0]; // how many contacts of each tread touch the sand (this tick, then last tick)
  const prevSideTouching = [0, 0];
  const engine = [0, 0]; // newtons the engine pushes each belt with
  const beltLift = [0, 0]; // m/s the belt would gain this tick from its engine, see 'Belt and sand' below
  const beltGamma = [1, 1];
  let lastHeading = 0; // radians, kept so a straight-up nose still has a known heading

  /** Read the body's new position and speed after Rapier's step, and work out the hull's own directions. */
  function readBody() {
    body.translation(rawVec);
    currPos.set(rawVec.x, rawVec.y, rawVec.z);
    body.rotation(rawRot);
    currQuat.set(rawRot.x, rawRot.y, rawRot.z, rawRot.w);
    body.linvel(rawVec);
    linvel.set(rawVec.x, rawVec.y, rawVec.z);
    body.angvel(rawVec);
    angvel.set(rawVec.x, rawVec.y, rawVec.z);
    forward.set(0, 0, -1).applyQuaternion(currQuat);
    up.set(0, 1, 0).applyQuaternion(currQuat);
    right.set(1, 0, 0).applyQuaternion(currQuat);
    com.set(0, def.comY, def.comZ).applyQuaternion(currQuat).add(currPos);
    if (forward.x * forward.x + forward.z * forward.z > 0.04) lastHeading = Math.atan2(forward.x, -forward.z);
  }

  /** Velocity of a point rigidly attached to the hull: the body's own speed plus its spin at that point. */
  function velocityAt(point, out) {
    arm.subVectors(point, com);
    return out.crossVectors(angvel, arm).add(linvel);
  }

  /**
   * Put the vehicle upright, level, at rest (or at `speed`) just above the sand.
   * Used at start-up, by the flip-reset key, and by tests.
   * @param {{x?: number, z?: number, yawDeg?: number, lift?: number, speed?: number}} [opts]
   */
  function place({ x, z, yawDeg, lift = 0, speed = 0 } = {}) {
    readBody();
    const px = x ?? currPos.x;
    const pz = z ?? currPos.z;
    const yaw = yawDeg === undefined ? lastHeading : yawDeg * DEG2RAD;
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    // The lowest hull height at which every spring is still stretched down to the sand
    // (with a little squeeze so it settles quickly), looking at the sand under each mount.
    let height = -Infinity;
    for (const spec of layout) {
      const travel = def[spec.kind].travel;
      const mx = px + spec.x * cosYaw - spec.z * sinYaw;
      const mz = pz + spec.x * sinYaw + spec.z * cosYaw;
      height = Math.max(height, terrain.heightAt(mx, mz) + travel * (1 - PLACE_PRELOAD) - spec.y);
    }
    currQuat.setFromAxisAngle(up.set(0, 1, 0), -yaw); // heading 0 faces -Z, 90 faces +X
    body.setTranslation({ x: px, y: height + lift, z: pz }, true);
    body.setRotation({ x: currQuat.x, y: currQuat.y, z: currQuat.z, w: currQuat.w }, true);
    body.setLinvel({ x: sinYaw * speed, y: 0, z: -cosYaw * speed }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.resetForces(true);
    body.resetTorques(true);
    // Forget anything left over from before, so the same placement always starts the same way.
    track[0] = speed;
    track[1] = speed;
    prevSideLoad[0] = prevSideLoad[1] = 0;
    prevSideTouching[0] = prevSideTouching[1] = 0;
    state.airTime = 0;
    readBody();
    prevPos.copy(currPos);
    prevQuat.copy(currQuat);
    state.speed = linvel.dot(forward);
    state.velocity.copy(linvel);
    state.angularVelocity.copy(angvel);
    state.position.copy(currPos);
    state.quaternion.copy(currQuat);
    object.position.copy(currPos);
    object.quaternion.copy(currQuat);
  }
  place({ x: 0, z: 0, yawDeg: 0 });
  stopListening.push(game.events.on('action:reset', () => place()));
  // Test helper: put the vehicle somewhere on purpose (see tests/scenarios/driving.mjs).
  stopListening.push(game.events.on('vehicle:place', (opts) => place(opts ?? {})));

  // Handed to the driving helpers once per tick (task V4). One object, reused, so nothing is allocated while driving.
  /** @type {import('./assists.js').AssistContext} */
  const assistContext = { game, body, state, input: game.input, def, forward, up, right, h: 0 };

  /** Add one force to the body at a point in the world. */
  function push(f, point) {
    body.addForceAtPoint(f, point, true);
  }

  return {
    name: 'vehicle',

    fixedUpdate(h) {
      prevPos.copy(currPos);
      prevQuat.copy(currQuat);
      readBody();
      state.speed = linvel.dot(forward);
      state.velocity.copy(linvel);
      state.angularVelocity.copy(angvel);

      // Rapier keeps forces until told otherwise, so start every tick from zero.
      body.resetForces(true);
      body.resetTorques(true);

      const input = game.input;
      const tread = def.tread;
      const ski = def.ski;
      pedals(input, state.speed, pedal);
      const steerAngle = skiAngle(input.steer, state.speed, wheelbase, ski);
      // The handbrake locks the belts. So does being parked: no pedals pressed and (almost) stopped,
      // which holds the skiff on a slope instead of letting it creep away.
      const locked = input.handbrake || (pedal.drive === 0 && pedal.brake === 0 && Math.abs(state.speed) < tread.parkSpeed);
      const skiCos = Math.cos(steerAngle);
      const skiSin = Math.sin(steerAngle);
      // What each tread's engine pushes with this tick (left tread, then right).
      //
      // Belt and sand: a tread is a belt (it has its own speed) rubbing on the sand. The sand
      // grips in proportion to the difference between belt speed and ground speed, and a
      // stiff grip on a light belt can overshoot if we step it naively. So we take the belt's
      // own movement this tick (its engine push, minus rolling resistance) into account when
      // working out the grip. 'beltLift' is that movement and 'beltGamma' is how much the
      // stiff grip holds it back. The result is stable however stiff the grip is.
      for (let s = 0; s < 2; s++) {
        const command = pedal.brake > 0 ? 0 : treadCommand(pedal.drive, input.steer, s === 0 ? 1 : -1, state.speed, tread);
        engine[s] = locked ? 0 : engineForce(command, track[s], tread);
        const drag = rollingDrag(prevSideLoad[s], track[s], tread.rollingResistance);
        const beltMass = Math.max(tread.trackMass, 1);
        beltLift[s] = ((engine[s] - drag) * h) / beltMass;
        beltGamma[s] = 1 + (gripGain(tread.muLong, state.speed, tread) * prevSideTouching[s] * h) / beltMass;
        sideLoad[s] = 0;
        sideGround[s] = 0;
        sideTouching[s] = 0;
      }

      // ---- Spring contacts: tread and ski ---------------------------------------------
      let treadsOnSand = 0;
      for (let i = 0; i < layout.length; i++) {
        const spec = layout[i];
        const c = contacts[i];
        const isTread = spec.kind === 'tread';
        const params = isTread ? tread : ski;

        mount.set(spec.x, spec.y, spec.z).applyQuaternion(currQuat).add(currPos);
        const groundY = terrain.heightAt(mount.x, mount.z);
        terrain.normalAt(mount.x, mount.z, normal);
        c.point.set(mount.x, groundY, mount.z);

        // Spring reach = its travel. Squeeze = how much of that reach the sand eats up.
        const length = springLength(mount.y - groundY, normal.y, normal.dot(up));
        const travel = Math.max(params.travel, 0.01);
        const compression = travel - length;
        if (!(compression > 0)) {
          c.grounded = false;
          c.compression = 0;
          c.load = 0;
          c.slipSide = 0;
          c.slipLong = 0;
          continue;
        }
        if (isTread) treadsOnSand++;

        foot.copy(mount).addScaledVector(up, -length); // where the spring meets the sand
        velocityAt(foot, pointVel);
        const compressionSpeed = -pointVel.dot(normal) / Math.max(normal.dot(up), 0.25);
        const load = springForce(compression, compressionSpeed, params);

        // The contact's own directions on the sand: the way it rolls, and across that.
        // Treads roll along the hull. Skis roll where they point: the hull's forward turned by the steering.
        if (isTread) rolling.copy(forward);
        else rolling.copy(forward).multiplyScalar(skiCos).addScaledVector(right, skiSin);
        rolling.addScaledVector(normal, -rolling.dot(normal));
        const flatness = rolling.length();
        force.copy(normal).multiplyScalar(load);
        c.slipSide = 0;
        c.slipLong = 0;
        if (flatness > 1e-3) {
          rolling.divideScalar(flatness);
          across.crossVectors(rolling, normal);
          groundSlip(pointVel, rolling, normal, slip);
          // A tread's belt may be spinning faster or slower than the ground moves under it.
          // A ski has no belt: it just drags along the sand.
          let slipLong = -slip.long;
          let gripSlip = slipLong;
          const s = spec.side === 'L' ? 0 : 1;
          if (isTread && !locked) {
            slipLong = track[s] - slip.long;
            gripSlip = (slipLong + beltLift[s]) / beltGamma[s];
          }
          gripForce(load, gripSlip, slip.side, slip.long, params, grip);
          force.addScaledVector(rolling, grip.long).addScaledVector(across, grip.side);
          if (isTread) {
            sideLoad[s] += load;
            sideGround[s] += grip.long;
            sideTouching[s]++;
            c.slipLong = slipLong;
          }
          c.slipSide = slip.side;
        }
        push(force, foot);

        c.grounded = true;
        c.compression = Math.min(compression / travel, 1);
        c.load = load;
      }

      // ---- Treads: engine, brakes, handbrake and rolling resistance move the belts -----
      const brakeN = pedal.brake * tread.brakeForce + idleBrake(pedal.drive, pedal.brake, state.speed, tread);
      for (let s = 0; s < 2; s++) {
        const drag = rollingDrag(sideLoad[s], track[s], tread.rollingResistance);
        track[s] = stepTrack(track[s], engine[s], sideGround[s], drag, brakeN, locked, tread.trackMass, h);
        prevSideLoad[s] = sideLoad[s];
        prevSideTouching[s] = sideTouching[s];
      }

      // ---- Hull corners: stiff springs so the hull never sinks into the sand ------------
      const hull = def.hull;
      hullSpring.stiffness = hull.stiffness;
      hullSpring.compressionDamping = hull.damping;
      hullSpring.reboundDamping = hull.damping;
      hullSpring.maxForce = hull.maxForce;
      hullGrip.muLong = hullGrip.muSide = hull.grip;
      hullGrip.gripStiffness = hull.gripStiffness;
      for (let i = 0; i < corners.length; i++) {
        const corner = corners[i];
        mount.set(corner.x, corner.y, corner.z).applyQuaternion(currQuat).add(currPos);
        const sinking = terrain.heightAt(mount.x, mount.z) - mount.y;
        if (!(sinking > 0)) continue;
        terrain.normalAt(mount.x, mount.z, normal);
        velocityAt(mount, pointVel);
        const load = springForce(sinking, -pointVel.dot(normal), hullSpring);
        force.copy(normal).multiplyScalar(load);
        // Friction on the hull's belly (or roof) as it slides over the sand.
        rolling.copy(forward).addScaledVector(normal, -forward.dot(normal));
        const flatness = rolling.length();
        if (flatness > 1e-3) {
          rolling.divideScalar(flatness);
          across.crossVectors(rolling, normal);
          groundSlip(pointVel, rolling, normal, slip);
          gripForce(load, -slip.long, slip.side, slip.long, hullGrip, grip);
          force.addScaledVector(rolling, grip.long).addScaledVector(across, grip.side);
        }
        push(force, mount);
      }

      // ---- Publish what happened ---------------------------------------------------------
      const grounded = treadsOnSand > 0;
      if (grounded) {
        // linvel was read before this tick's forces, so it is the speed at touchdown.
        if (state.airTime > MIN_AIR_TIME_FOR_LANDING) {
          game.events.emit('vehicle:landing', { impactSpeed: Math.max(0, -linvel.y), position: currPos.clone() });
        }
        state.airTime = 0;
      } else {
        state.airTime += h;
      }
      state.grounded = grounded;

      assistContext.input = input;
      assistContext.h = h;
      applyAssists(assistContext);
    },

    update(dt, alpha) {
      state.position.lerpVectors(prevPos, currPos, alpha);
      state.quaternion.slerpQuaternions(prevQuat, currQuat, alpha);
      object.position.copy(state.position);
      object.quaternion.copy(state.quaternion);
      visual.update(state, dt);
    },

    dispose() {
      for (const stop of stopListening) stop();
      game.scene.remove(object);
      world.removeRigidBody(body);
    },
  };
}

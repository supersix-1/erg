// The vehicle. Publishes game.vehicle (see VehicleState in src/types.js), which the
// camera, spray and track systems read.
//
// STAND-IN: for now this is not real physics. The skiff simply glides over the sand
// like a toy car so the camera, controls and terrain can be built and tested.
// Task V1 replaces the inside of this file with the real thing: a Rapier rigid body
// held up by spring ray-casts along the treads and skis.
import * as THREE from 'three/webgpu';
import { clamp, DEG2RAD } from '../core/math.js';
import { createSkiffVisual } from './skiffVisual.js';

/**
 * One tick of the stand-in driving model. Pure, so it can be tested.
 * @param {{x: number, z: number, yaw: number, speed: number}} s  Changed in place. yaw 0 faces -Z.
 * @param {import('../types.js').InputState} input
 * @param {typeof import('../tuning.js').tuning.vehicles.skiff.standIn} t
 * @param {number} h Seconds.
 */
export function stepStandIn(s, input, t, h) {
  s.speed += (input.throttle * t.acceleration - t.drag * s.speed) * h;
  if (input.brake > 0) {
    // Brake while rolling forward, then reverse gently once stopped.
    s.speed -= input.brake * (s.speed > 0.5 ? t.braking : t.acceleration * 0.5) * h;
  }
  s.speed = clamp(s.speed, -t.topSpeed * 0.3, t.topSpeed);
  // No steering while standing still, like a real vehicle. Steering right (+1) turns toward +X.
  const grip = clamp(s.speed / 4, -1, 1);
  s.yaw -= input.steer * t.turnRateDeg * DEG2RAD * grip * h;
  s.x += -Math.sin(s.yaw) * s.speed * h;
  s.z += -Math.cos(s.yaw) * s.speed * h;
  return s;
}

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createVehicle(game) {
  const id = 'skiff';
  const def = game.tuning.vehicles[id];
  const { RAPIER, world } = game.physics;

  const visual = createSkiffVisual(def);
  const object = visual.object;
  game.scene.add(object);

  // A "kinematic" body is one we move by hand; Rapier just tracks where it is.
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(def.size.width / 2, def.size.height / 2, def.size.length / 2),
    body,
  );

  const sim = { x: 0, z: 0, yaw: 0, speed: 0 };
  // Two snapshots (previous tick and current tick) so drawing can blend between them.
  const prevPos = new THREE.Vector3();
  const currPos = new THREE.Vector3();
  const prevQuat = new THREE.Quaternion();
  const currQuat = new THREE.Quaternion();
  const normal = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const basis = new THREE.Matrix4();

  /** @type {import('../types.js').VehicleState} */
  const state = {
    id,
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
    speed: 0,
    grounded: true,
    airTime: 0,
    contacts: [],
    object,
  };
  game.vehicle = state;

  function place() {
    const y = game.terrain.heightAt(sim.x, sim.z) + def.standIn.rideHeight;
    currPos.set(sim.x, y, sim.z);
    // Tilt the hull to lie along the slope it is sitting on.
    game.terrain.normalAt(sim.x, sim.z, normal);
    forward.set(-Math.sin(sim.yaw), 0, -Math.cos(sim.yaw));
    right.crossVectors(forward, normal).normalize();
    forward.crossVectors(normal, right).normalize();
    basis.makeBasis(right, normal, forward.clone().negate());
    currQuat.setFromRotationMatrix(basis);
  }

  function reset() {
    sim.speed = 0;
    place();
    prevPos.copy(currPos);
    prevQuat.copy(currQuat);
  }
  reset();
  game.events.on('action:reset', reset);

  return {
    name: 'vehicle',
    fixedUpdate(h) {
      prevPos.copy(currPos);
      prevQuat.copy(currQuat);
      stepStandIn(sim, game.input, def.standIn, h);
      place();
      state.velocity.copy(currPos).sub(prevPos).divideScalar(h);
      state.speed = sim.speed;
      body.setNextKinematicTranslation(currPos);
      body.setNextKinematicRotation(currQuat);
    },
    update(dt, alpha) {
      state.position.lerpVectors(prevPos, currPos, alpha);
      state.quaternion.slerpQuaternions(prevQuat, currQuat, alpha);
      object.position.copy(state.position);
      object.quaternion.copy(state.quaternion);
      visual.update(state, dt);
    },
  };
}

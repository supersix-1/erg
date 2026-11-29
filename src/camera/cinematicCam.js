// The cinematic camera: a low view just outside the right-hand tread, looking forward along the
// vehicle. The sand streams past close to the lens, so speed feels much bigger than from the
// chase camera.
//
// What it does, in plain words:
//   - It sits beside the vehicle, behind its centre and below it, so the tread and the side of the
//     hull fill one side of the picture and the dunes ahead fill the rest.
//   - It turns with the vehicle but a little late (lag), so a sharp turn swings the view round
//     instead of snapping it.
//   - It widens the picture at speed.
//   - It follows the vehicle up and down (so jumps stay in frame) and never goes into the sand.
//
// The maths is in `stepCinematicCam`, which works on plain objects (no Three.js) so it can be unit
// tested. `createCinematicCamMode` wraps it as a camera-rig view, the same way `chaseCam.js` does
// for the chase view. It is not a system of its own: `createCameraExtras` in `shake.js` is the one
// system that registers it (so `src/systems.js` needs only one line for all of task C3).
import { clamp, damp, lerp, smoothstep } from '../core/math.js';
import { wrapAngle, yawOf } from './chaseCam.js';

const SNAP_DISTANCE = 30; // if the vehicle jumps further than this in one frame (a reset), jump with it

/** What the camera remembers from one frame to the next. `position`, `lookAt` and `fov` are the answer. */
export function createCinematicCamState() {
  return {
    ready: false, // false until the first step, which puts the camera in place without any swinging
    position: { x: 0, y: 0, z: 0 },
    lookAt: { x: 0, y: 0, z: 0 },
    fov: 68, // degrees
    heading: 0, // the direction the camera faces, as a yaw angle (radians), smoothed
    pull: 0, // 0..1, how much the picture has widened for speed (smoothed)
    focusY: 0, // the height the camera follows; it trails the vehicle's height a little
    lastX: 0, // where the vehicle was last frame, to notice a reset
    lastZ: 0,
  };
}

/**
 * Move the cinematic camera one frame. Every smoothing step uses `damp`, so it behaves the same at
 * any frame rate.
 *
 * @param {ReturnType<typeof createCinematicCamState>} cam  Changed in place.
 * @param {{position: {x: number, y: number, z: number}, heading: number,
 *   velocity: {x: number, y: number, z: number}, speed: number}} target
 *   The vehicle: `heading` is the way its nose points (yaw, like a compass bearing: 0 faces -Z).
 * @param {typeof import('../tuning.js').tuning.camera} tuning  The camera section of the tuning file.
 * @param {number} dt Seconds since the last frame.
 * @param {(x: number, z: number) => number} heightAt Height of the sand.
 */
export function stepCinematicCam(cam, target, tuning, dt, heightAt) {
  const t = tuning;
  const p = target.position;
  const wantedPull = smoothstep(0, t.speedFull, Math.max(Math.hypot(target.velocity.x, target.velocity.z), Math.abs(target.speed)));

  // First frame, or the vehicle was teleported (flip reset): jump straight into place.
  if (!cam.ready || Math.hypot(p.x - cam.lastX, p.z - cam.lastZ) > SNAP_DISTANCE) {
    cam.ready = true;
    cam.heading = target.heading;
    cam.pull = wantedPull;
    cam.focusY = p.y;
  }
  cam.lastX = p.x;
  cam.lastZ = p.z;

  // Smooth: the view turns after the vehicle, widens with speed, and follows its height.
  cam.heading = wrapAngle(cam.heading + damp(0, wrapAngle(target.heading - cam.heading), t.cineHeadingRate, dt));
  cam.pull = damp(cam.pull, wantedPull, t.speedRate, dt);
  cam.focusY = damp(cam.focusY, p.y, t.cineVerticalRate, dt);
  // Never let the vehicle drift far enough from the view's height to leave the picture (in a big jump).
  cam.focusY = clamp(cam.focusY, p.y - t.airMaxLag, p.y + t.airMaxLag);

  // Directions along and across the (smoothed) heading, flattened onto the ground.
  const fx = -Math.sin(cam.heading); // forward
  const fz = -Math.cos(cam.heading);
  const rx = Math.cos(cam.heading); // right
  const rz = -Math.sin(cam.heading);

  const camX = p.x + rx * t.cineSide - fx * t.cineBack;
  const camZ = p.z + rz * t.cineSide - fz * t.cineBack;
  // Above the sand under the lens, always.
  const y = Math.max(cam.focusY - t.cineDrop, heightAt(camX, camZ) + t.cineMinClearance);

  cam.position.x = camX;
  cam.position.y = y;
  cam.position.z = camZ;
  // The aim point is ahead of the vehicle and a little across from the camera, toward the vehicle.
  const aimSide = t.cineSide - t.cineLookIn;
  cam.lookAt.x = p.x + fx * t.cineLookAhead + rx * aimSide;
  cam.lookAt.y = cam.focusY + t.cineLookHeight;
  cam.lookAt.z = p.z + fz * t.cineLookAhead + rz * aimSide;
  cam.fov = lerp(t.cineFov, t.cineFarFov, cam.pull);
}

/**
 * The cinematic camera as a camera-rig view. `createCameraExtras` registers it with the rig as
 * "cinematic", right after "chase", so C cycles chase, cinematic, orbit.
 * @param {import('../types.js').Game} game
 * @returns {{update: (dt: number) => void, dispose: () => void}}
 */
export function createCinematicCamMode(game) {
  const cam = createCinematicCamState();
  const target = { position: null, velocity: null, heading: 0, speed: 0 };
  const heightAt = (x, z) => game.terrain.heightAt(x, z);

  // Each time this view is chosen, start fresh at the vehicle instead of swinging in from wherever
  // it was when it was last used.
  const stopListening = game.events.on('camera:mode', (e) => {
    if (e.name === 'cinematic') cam.ready = false;
  });

  return {
    update(dt) {
      const v = game.vehicle;
      // Which way is the nose pointing? (Same hand-written rotation of (0, 0, -1) as the chase view.)
      const q = v.quaternion;
      const fx = -2 * (q.x * q.z + q.w * q.y);
      const fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
      if (fx * fx + fz * fz > 0.01) target.heading = yawOf(fx, fz); // straight up or down has no flat direction: keep the last
      target.position = v.position;
      target.velocity = v.velocity;
      target.speed = v.speed;

      stepCinematicCam(cam, target, game.tuning.camera, dt, heightAt);

      const camera = game.camera;
      camera.position.set(cam.position.x, cam.position.y, cam.position.z);
      camera.lookAt(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
      if (camera.fov !== cam.fov) {
        camera.fov = cam.fov;
        camera.updateProjectionMatrix();
      }
    },
    dispose: stopListening,
  };
}

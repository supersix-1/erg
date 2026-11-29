// The chase camera: the default view, behind and above the vehicle.
//
// What it does, in plain words:
//   - It trails the vehicle, and swings round behind it with a little lag, so in a turn or a
//     slide you see the side of the skiff before the camera catches up.
//   - It backs off and widens the picture as you speed up.
//   - In the air it keeps its height for a moment, so the skiff rises out of the frame and
//     jumps look big.
//   - It never goes into the sand, and it lifts itself when a dune crest would hide the vehicle.
//
// The maths lives in `stepChaseCam`, which works on plain objects (no Three.js), so it can be
// unit tested without a browser. `createChaseCamMode` is the thin wrapper that feeds it the
// real vehicle and writes the answer onto the real camera.
import { clamp, damp, lerp, smoothstep } from '../core/math.js';

const TWO_PI = Math.PI * 2;
const SIGHT_SAMPLES = 8; // points checked along the line from camera to vehicle
const SNAP_DISTANCE = 60; // if the vehicle jumps further than this in one frame (a reset), jump with it

/**
 * Wrap an angle to the range -PI..PI, so "the short way round" is always the sign of the answer.
 * @param {number} a Radians.
 */
export function wrapAngle(a) {
  return a - TWO_PI * Math.round(a / TWO_PI);
}

/**
 * The heading (also called yaw) of a horizontal direction: which way it points, as an angle in
 * radians, like a compass bearing. Heading 0 faces -Z and turning right (toward +X) makes the
 * heading smaller, the same convention the vehicle uses.
 * @param {number} dx
 * @param {number} dz
 */
export function yawOf(dx, dz) {
  return Math.atan2(-dx, -dz);
}

/**
 * What the camera remembers from one frame to the next. Plain numbers, nothing from Three.js.
 * `position`, `lookAt` and `fov` are the answer; the rest is memory.
 */
export function createChaseCamState() {
  return {
    ready: false, // false until the first step, which places the camera straight behind the vehicle
    position: { x: 0, y: 0, z: 0 }, // where the camera is
    lookAt: { x: 0, y: 0, z: 0 }, // the point it looks at
    fov: 60, // field of view in degrees
    heading: 0, // the direction the camera looks along, as a yaw angle (radians)
    pull: 0, // 0..1, how far pulled back for speed (smoothed)
    air: 0, // 0..1, how much the camera is in "holding my height" mode for a jump (smoothed)
    focusY: 0, // the height the camera aims at; it follows the vehicle's height with a lag
    lift: 0, // extra metres the camera was raised to clear a crest; sinks back slowly
    lastX: 0, // where the vehicle was last frame, to notice a reset
    lastZ: 0,
  };
}

/**
 * Move the chase camera one frame. Works the same at any frame rate because every smoothing
 * step uses `damp`. (While the vehicle is steadily moving the camera lags it by about half a
 * frame less at a higher frame rate, a few centimetres at most: nobody can see it.)
 *
 * @param {ReturnType<typeof createChaseCamState>} cam  Changed in place.
 * @param {{position: {x: number, y: number, z: number}, heading: number,
 *   velocity: {x: number, y: number, z: number}, speed: number, airTime: number}} target
 *   The vehicle. `heading` is the way its nose points (yaw), `speed` its forward speed
 *   (negative when reversing), `airTime` seconds since it left the ground (0 on the ground).
 * @param {typeof import('../tuning.js').tuning.camera} tuning  The camera section of the tuning file.
 * @param {number} dt Seconds since the last frame.
 * @param {(x: number, z: number) => number} heightAt Height of the sand.
 */
export function stepChaseCam(cam, target, tuning, dt, heightAt) {
  const t = tuning;
  const p = target.position;
  const vel = target.velocity;

  // --- Which way should the camera look? --------------------------------------------------
  // Blend "where the nose points" with "where the vehicle is actually going". They differ in a
  // slide, and the camera sitting between the two is what shows you the side of the skiff.
  const horizSpeed = Math.hypot(vel.x, vel.z);
  const travelWeight =
    clamp(t.movementBlend, 0, 1) * smoothstep(t.movementMinSpeed, t.movementFullSpeed, horizSpeed);
  let wantedHeading = target.heading;
  if (travelWeight > 0) {
    let travel = yawOf(vel.x, vel.z);
    // Backing up: the vehicle travels tail-first. Use the direction the nose WOULD point if it
    // were driving that way, otherwise the camera would swing right round to the front.
    if (target.speed < -t.reverseSpeed) travel += Math.PI;
    wantedHeading += wrapAngle(travel - target.heading) * travelWeight;
  }

  // How far pulled back for speed (0 at rest, 1 at speedFull).
  const wantedPull = smoothstep(0, t.speedFull, Math.max(horizSpeed, Math.abs(target.speed)));

  // --- First frame, or the vehicle was teleported (flip reset): jump straight into place. -----
  if (!cam.ready || Math.hypot(p.x - cam.lastX, p.z - cam.lastZ) > SNAP_DISTANCE) {
    cam.ready = true;
    cam.heading = wantedHeading;
    cam.pull = wantedPull;
    cam.air = 0;
    cam.focusY = p.y;
    cam.lift = 0;
  }
  cam.lastX = p.x;
  cam.lastZ = p.z;

  // --- Smooth everything ------------------------------------------------------------------
  cam.heading = wrapAngle(cam.heading + damp(0, wrapAngle(wantedHeading - cam.heading), t.headingRate, dt));
  cam.pull = damp(cam.pull, wantedPull, t.speedRate, dt);

  // Height: follow the vehicle quickly on the ground, slowly in the air. `air` fades between the
  // two so the camera does not lurch when the wheels leave or touch the sand.
  cam.air = damp(cam.air, target.airTime > t.airDelay ? 1 : 0, t.airBlendRate, dt);
  cam.focusY = damp(cam.focusY, p.y, lerp(t.verticalRate, t.airVerticalRate, cam.air), dt);
  // Never let the vehicle drift far enough from the aim point to leave the picture.
  cam.focusY = clamp(cam.focusY, p.y - t.airMaxLag, p.y + t.airMaxLag);

  // --- Where the camera sits --------------------------------------------------------------
  const distance = lerp(t.distance, t.farDistance, cam.pull);
  const height = lerp(t.height, t.farHeight, cam.pull);
  const lookAhead = lerp(t.lookAhead, t.farLookAhead, cam.pull);
  // The camera sits on the line through the vehicle along its own heading, so the vehicle is
  // always in the middle of the picture sideways. Only the heading lags, not the position.
  const dirX = -Math.sin(cam.heading);
  const dirZ = -Math.cos(cam.heading);
  const camX = p.x - dirX * distance;
  const camZ = p.z - dirZ * distance;
  const baseY = cam.focusY + height;

  // --- Keep the camera out of the dunes ---------------------------------------------------
  // The lowest the camera may be: above the sand under it, and high enough that a straight line
  // to the top of the vehicle passes above the sand at a few points on the way.
  let neededY = heightAt(camX, camZ) + t.minClearance;
  const topY = p.y + t.sightHeight;
  for (let i = 1; i <= SIGHT_SAMPLES; i++) {
    const s = i / (SIGHT_SAMPLES + 1); // how far along the line from camera (0) to vehicle (1)
    const ground = heightAt(lerp(camX, p.x, s), lerp(camZ, p.z, s)) + t.lineClearance;
    // The line's height at s is baseY*(1-s) + topY*s. Solve for the camera height that puts it at `ground`.
    const y = (ground - topY * s) / (1 - s);
    if (y > neededY) neededY = y;
  }
  // Being raised is instant (so the camera can never be inside the sand), but sinking back is
  // gentle, so crossing a crest does not make the camera bob down and up again.
  cam.lift = Math.max(neededY - baseY, damp(cam.lift, 0, t.liftRelease, dt), 0);
  const y = Math.max(baseY + cam.lift, neededY); // second max only guards against rounding error

  cam.position.x = camX;
  cam.position.y = y;
  cam.position.z = camZ;
  cam.lookAt.x = p.x + dirX * lookAhead;
  cam.lookAt.y = cam.focusY;
  cam.lookAt.z = p.z + dirZ * lookAhead;
  cam.fov = lerp(t.fov, t.farFov, cam.pull);
}

/**
 * The chase camera as a camera-rig mode: reads `game.vehicle`, steps the camera, and writes
 * the result onto `game.camera`.
 * @param {import('../types.js').Game} game
 * @returns {{update: (dt: number) => void}}
 */
export function createChaseCamMode(game) {
  const cam = createChaseCamState();
  const target = { position: null, velocity: null, heading: 0, speed: 0, airTime: 0 };
  // Ask the terrain each time rather than keeping its function, so a later terrain system is used.
  const heightAt = (x, z) => game.terrain.heightAt(x, z);

  return {
    update(dt) {
      const v = game.vehicle;
      // Which way is the nose pointing? Rotate the vector (0, 0, -1) by the vehicle's rotation
      // and keep the flat part. (Written out by hand so nothing is allocated every frame.)
      const q = v.quaternion;
      const fx = -2 * (q.x * q.z + q.w * q.y);
      const fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
      // Pointing almost straight up or down (or flipped over) has no flat direction: keep the last one.
      if (fx * fx + fz * fz > 0.01) target.heading = yawOf(fx, fz);
      target.position = v.position;
      target.velocity = v.velocity;
      target.speed = v.speed;
      target.airTime = v.airTime;

      stepChaseCam(cam, target, game.tuning.camera, dt, heightAt);

      const camera = game.camera;
      camera.position.set(cam.position.x, cam.position.y, cam.position.z);
      camera.lookAt(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
      if (camera.fov !== cam.fov) {
        camera.fov = cam.fov;
        camera.updateProjectionMatrix();
      }
    },
  };
}

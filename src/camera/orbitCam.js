// The orbit camera: a free view that circles the vehicle, for taking screenshots.
//
// How to use it (press C until you are in it):
//   - Drag with the mouse (or one finger) to circle round the vehicle and to look from higher or lower.
//   - Turn the mouse wheel (or pinch with two fingers) to zoom in and out.
//   - Until your first drag or zoom it circles slowly by itself, so you can see it is a free view.
//   - It never goes into the sand: if you drag it low, it rides along just above the dunes.
//
// The maths is in `stepOrbitCam` and two small helpers, which work on plain objects (no Three.js, no
// browser) so they can be unit tested. `createOrbitCamMode` wraps it as a camera-rig view and
// listens to the mouse, the wheel and fingers, the same way `chaseCam.js` wraps the chase view. It
// is not a system of its own: `createCameraExtras` in `shake.js` is the one system that registers
// it (so `src/systems.js` needs only one line for all of task C3).
import { clamp, damp, DEG2RAD } from '../core/math.js';
import { wrapAngle, yawOf } from './chaseCam.js';

/**
 * What the orbit camera remembers. `azimuth`, `pitch` and `distance` are what the player asks
 * for; the `shown...` copies chase them smoothly, so a drag glides instead of jumping.
 * `position`, `lookAt` and `fov` are the answer.
 */
export function createOrbitCamState() {
  return {
    ready: false, // false until it has been given a starting view
    azimuth: 0, // which side of the vehicle the camera is on, as a compass-style angle (radians). Matches the vehicle's heading when the camera is straight behind it.
    pitch: 0.35, // how high the camera is, as an angle above the level of the vehicle (radians)
    distance: 10, // metres from the vehicle
    shownAzimuth: 0,
    shownPitch: 0.35,
    shownDistance: 10,
    spinning: true, // circling by itself, until the player first drags or zooms
    position: { x: 0, y: 0, z: 0 },
    lookAt: { x: 0, y: 0, z: 0 },
    fov: 50,
  };
}

/**
 * Put the camera at its starting view: a three-quarter view from behind and to the right of the
 * vehicle (good for a first screenshot), and begin the slow automatic circling.
 * @param {ReturnType<typeof createOrbitCamState>} cam  Changed in place.
 * @param {number} heading  The way the vehicle's nose points (yaw, like a compass bearing: 0 faces -Z).
 * @param {typeof import('../tuning.js').tuning.camera} t
 */
export function orbitStart(cam, heading, t) {
  // With azimuth equal to the heading the camera is straight behind; adding to it moves it round to the right.
  cam.azimuth = wrapAngle(heading + t.orbitStartAzimuthDeg * DEG2RAD);
  cam.pitch = clampPitch(t.orbitStartPitchDeg * DEG2RAD, t);
  cam.distance = clamp(t.orbitStartDistance, t.orbitMinDistance, t.orbitMaxDistance);
  cam.shownAzimuth = cam.azimuth;
  cam.shownPitch = cam.pitch;
  cam.shownDistance = cam.distance;
  cam.spinning = true;
  cam.ready = true;
}

function clampPitch(pitch, t) {
  return clamp(pitch, t.orbitMinPitchDeg * DEG2RAD, t.orbitMaxPitchDeg * DEG2RAD);
}

/**
 * The player dragged. Dragging right swings the camera left round the vehicle (as if you grabbed
 * the world and turned it), dragging down raises the camera.
 * @param {ReturnType<typeof createOrbitCamState>} cam  Changed in place.
 * @param {number} dx  Pixels dragged to the right since the last call.
 * @param {number} dy  Pixels dragged down.
 * @param {typeof import('../tuning.js').tuning.camera} t
 */
export function orbitDrag(cam, dx, dy, t) {
  cam.spinning = false;
  const perPixel = t.orbitDragDegPerPixel * DEG2RAD;
  cam.azimuth = wrapAngle(cam.azimuth - dx * perPixel);
  cam.pitch = clampPitch(cam.pitch + dy * perPixel, t);
}

/**
 * The player zoomed.
 * @param {ReturnType<typeof createOrbitCamState>} cam  Changed in place.
 * @param {number} factor  Multiply the distance by this: below 1 zooms in, above 1 zooms out.
 * @param {typeof import('../tuning.js').tuning.camera} t
 */
export function orbitZoom(cam, factor, t) {
  cam.spinning = false;
  if (!(factor > 0) || !Number.isFinite(factor)) return;
  cam.distance = clamp(cam.distance * factor, t.orbitMinDistance, t.orbitMaxDistance);
}

/**
 * Move the orbit camera one frame. Every smoothing step uses `damp`, so it behaves the same at any
 * frame rate.
 *
 * @param {ReturnType<typeof createOrbitCamState>} cam  Changed in place.
 * @param {{position: {x: number, y: number, z: number}, heading?: number}} target
 *   The vehicle. `heading` (the way its nose points) is only used to place the camera the very
 *   first time, if it was never given a starting view.
 * @param {typeof import('../tuning.js').tuning.camera} tuning  The camera section of the tuning file.
 * @param {number} dt Seconds since the last frame.
 * @param {(x: number, z: number) => number} heightAt Height of the sand.
 */
export function stepOrbitCam(cam, target, tuning, dt, heightAt) {
  const t = tuning;
  const p = target.position;

  if (!cam.ready) orbitStart(cam, target.heading ?? 0, t);

  if (cam.spinning) cam.azimuth = wrapAngle(cam.azimuth + t.orbitSpinDeg * DEG2RAD * dt);
  // Tuning can change while the game runs, so keep what was asked for inside the current limits.
  cam.pitch = clampPitch(cam.pitch, t);
  cam.distance = clamp(cam.distance, t.orbitMinDistance, t.orbitMaxDistance);

  // Glide toward what was asked for. The angle takes the short way round; the distance is smoothed
  // as a ratio, so zooming feels the same close up and far away.
  cam.shownAzimuth = wrapAngle(cam.shownAzimuth + damp(0, wrapAngle(cam.azimuth - cam.shownAzimuth), t.orbitRate, dt));
  cam.shownPitch = damp(cam.shownPitch, cam.pitch, t.orbitRate, dt);
  cam.shownDistance = Math.exp(damp(Math.log(cam.shownDistance), Math.log(cam.distance), t.orbitRate, dt));

  // The point it circles: a little above the vehicle's centre.
  const focusX = p.x;
  const focusY = p.y + t.orbitFocusHeight;
  const focusZ = p.z;
  const flat = Math.cos(cam.shownPitch) * cam.shownDistance; // distance along the ground
  const camX = focusX + Math.sin(cam.shownAzimuth) * flat;
  const camZ = focusZ + Math.cos(cam.shownAzimuth) * flat;
  const camY = focusY + Math.sin(cam.shownPitch) * cam.shownDistance;

  cam.position.x = camX;
  cam.position.y = Math.max(camY, heightAt(camX, camZ) + t.orbitMinClearance); // never in the sand
  cam.position.z = camZ;
  cam.lookAt.x = focusX;
  cam.lookAt.y = focusY;
  cam.lookAt.z = focusZ;
  cam.fov = t.orbitFov;
}

/**
 * The orbit camera as a camera-rig view, which also listens for drags, the wheel and pinches on the
 * game's canvas while it is in use. `createCameraExtras` registers it with the rig as "orbit", right
 * after "cinematic".
 *
 * On a phone, fingers on the touch controls steer the vehicle instead, so orbit with a finger on
 * the part of the screen they do not cover.
 * @param {import('../types.js').Game} game
 * @returns {{update: (dt: number) => void, dispose: () => void}}
 */
export function createOrbitCamMode(game) {
  const cam = createOrbitCamState();
  const target = { position: null, heading: 0 };
  const heightAt = (x, z) => game.terrain.heightAt(x, z);
  const canvas = game.canvas;
  const isActive = () => game.cameraRig.mode === 'orbit';

  /** The way the vehicle's nose points. (The same hand-written rotation of (0, 0, -1) as the chase view.) */
  const noseHeading = () => {
    const q = game.vehicle.quaternion;
    const fx = -2 * (q.x * q.z + q.w * q.y);
    const fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
    if (fx * fx + fz * fz > 0.01) target.heading = yawOf(fx, fz); // straight up or down has no flat direction: keep the last
    return target.heading;
  };

  const update = (dt) => {
    target.position = game.vehicle.position;
    target.heading = noseHeading();
    stepOrbitCam(cam, target, game.tuning.camera, dt, heightAt);

    const camera = game.camera;
    camera.position.set(cam.position.x, cam.position.y, cam.position.z);
    camera.lookAt(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
    if (camera.fov !== cam.fov) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }
  };

  // --- Mouse and fingers ---------------------------------------------------------------------
  // Every finger or mouse button that is down on the canvas, by its pointer id.
  /** @type {Map<number, {x: number, y: number}>} */
  const down = new Map();
  let pinchSpan = 0; // distance between the two fingers last time, when pinching
  const span = () => {
    // Distance between the first two fingers (written without making a list, to keep pinching light).
    let ax = 0;
    let ay = 0;
    let bx = 0;
    let by = 0;
    let n = 0;
    for (const f of down.values()) {
      if (n === 0) {
        ax = f.x;
        ay = f.y;
      } else if (n === 1) {
        bx = f.x;
        by = f.y;
      }
      n++;
    }
    return Math.hypot(ax - bx, ay - by);
  };

  const onDown = (e) => {
    if (!isActive()) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.size === 2) pinchSpan = span();
    canvas.style.cursor = 'grabbing';
    try {
      canvas.setPointerCapture(e.pointerId); // keep following it even if it leaves the canvas
    } catch {
      // Not a real pointer (an automated test): nothing to capture.
    }
  };
  const onMove = (e) => {
    const last = down.get(e.pointerId);
    if (!last || !isActive()) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last.x = e.clientX;
    last.y = e.clientY;
    const t = game.tuning.camera;
    if (down.size === 1) {
      orbitDrag(cam, dx, dy, t);
    } else if (down.size === 2) {
      // Fingers moving apart zoom in (the distance shrinks); together, out.
      const now = span();
      if (pinchSpan > 0 && now > 0) orbitZoom(cam, pinchSpan / now, t);
      pinchSpan = now;
    }
  };
  const onUp = (e) => {
    down.delete(e.pointerId);
    pinchSpan = down.size === 2 ? span() : 0;
    if (down.size === 0 && isActive()) canvas.style.cursor = 'grab';
  };
  const onWheel = (e) => {
    if (!isActive()) return;
    e.preventDefault(); // do not scroll or zoom the page
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1; // lines and pages count for more than pixels
    orbitZoom(cam, Math.exp(e.deltaY * unit * game.tuning.camera.orbitZoomRate), game.tuning.camera);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // Each time this view is chosen, start again from the starting view.
  const stopListening = game.events.on('camera:mode', (e) => {
    down.clear();
    pinchSpan = 0;
    if (e.name === 'orbit') {
      orbitStart(cam, noseHeading(), game.tuning.camera);
      canvas.style.cursor = 'grab';
    } else {
      canvas.style.cursor = '';
    }
  });

  return {
    update,
    dispose() {
      stopListening();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}

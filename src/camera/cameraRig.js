// Decides where the camera is and what it looks at.
//
// STAND-IN: a simple follow camera that sits behind and above the vehicle. Task C2
// replaces it with the real chase camera (lag in turns, pulls back at speed, holds
// its height over jumps) and task C3 adds the other views and landing shake.
import * as THREE from 'three/webgpu';
import { damp } from '../core/math.js';

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createCameraRig(game) {
  const t = game.tuning.camera;
  const camera = game.camera;
  const forward = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  let first = true;

  return {
    name: 'camera',
    update(dt) {
      const v = game.vehicle;
      // Flatten the vehicle's forward direction so the camera does not tilt with the hull.
      forward.set(0, 0, -1).applyQuaternion(v.quaternion);
      forward.y = 0;
      forward.normalize();

      wanted.copy(v.position).addScaledVector(forward, -t.distance);
      wanted.y += t.height;
      if (first) {
        camera.position.copy(wanted);
        first = false;
      } else {
        camera.position.x = damp(camera.position.x, wanted.x, 6, dt);
        camera.position.y = damp(camera.position.y, wanted.y, 4, dt);
        camera.position.z = damp(camera.position.z, wanted.z, 6, dt);
      }
      // Never let the camera sink into a dune.
      const floor = game.terrain.heightAt(camera.position.x, camera.position.z) + t.minClearance;
      if (camera.position.y < floor) camera.position.y = floor;

      lookAt.copy(v.position).addScaledVector(forward, t.lookAhead);
      camera.lookAt(lookAt);
      if (camera.fov !== t.fov) {
        camera.fov = t.fov;
        camera.updateProjectionMatrix();
      }
    },
  };
}
